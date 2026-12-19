package com.ticketman.e2e.support;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.microsoft.playwright.APIRequest;
import com.microsoft.playwright.APIRequestContext;
import com.microsoft.playwright.APIResponse;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.options.RequestOptions;
import com.ticketman.e2e.support.Config.Account;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Prepares test data through the API, signed in as the admin. */
public final class Api {
  public record Ticket(int id, String subject, String studentEmail) {}

  public static final String STUDENT = "Riya Sharma";
  public static final String EMAIL_TEXT =
      "Hi, when I click on my course I only see a blank page. Can I speak to a person, please?";

  // The only category auto-resolve never answers: it goes to an agent without asking the AI.
  private static final String NEVER_AUTO_RESOLVED = "RefundRequest";

  // Longer than one ticket may wait for auto-resolve on the server.
  private static final Duration AUTO_RESOLVE_WAIT = Duration.ofMinutes(3);

  private final APIRequestContext request;
  private final List<Integer> createdTickets = new ArrayList<>();
  private final List<String> createdAgents = new ArrayList<>();
  private Account demoAgent;

  public Api(Playwright playwright) {
    request =
        playwright
            .request()
            .newContext(
                new APIRequest.NewContextOptions()
                    .setBaseURL(Config.clientUrl())
                    // The server refuses changes from an origin it doesn't trust.
                    .setExtraHTTPHeaders(Map.of("Origin", Config.clientUrl())));
  }

  public void signInAsAdmin() {
    post(
        "/api/auth/sign-in/email",
        Map.of("email", Config.ADMIN.email(), "password", Config.ADMIN.password()));
  }

  /** A local reset removes the demo agent; a deployed site keeps it from the previous run. */
  public void createDemoAgent() {
    JsonObject existing = findUser(Config.AGENT.email());
    if (existing != null) {
      if (!existing.get("role").getAsString().equals("agent")) {
        throw new IllegalStateException("The demo agent's email belongs to an admin.");
      }
      // The account may have another name than E2E_AGENT_NAME: the pages show the real one.
      demoAgent =
          new Account(
              existing.get("name").getAsString(), Config.AGENT.email(), Config.AGENT.password());
      return;
    }
    create(Config.AGENT);
    demoAgent = Config.AGENT;
  }

  /** A new agent with a unique name and email, deleted again by cleanUp. */
  public Account createAgent() {
    Account agent =
        new Account(
            unique("Agent"), uniqueEmail("agent"), UUID.randomUUID().toString());
    createdAgents.add(agent.email());
    create(agent);
    return agent;
  }

  public void deleteUser(Account user) {
    check(request.delete("/api/users/" + idOf(user)));
  }

  private void create(Account agent) {
    post(
        "/api/auth/admin/create-user",
        Map.of(
            "name", agent.name(),
            "email", agent.email(),
            "password", agent.password(),
            "role", "agent"));
  }

  /** The agent the tests sign in as, with the name it has on the tested site. */
  public Account demoAgent() {
    return demoAgent;
  }

  /** Sends an email to the webhook, like a student would. The subject gets a unique ending. */
  public Ticket createTicket(String subject) {
    return createTicket(subject, "GeneralQuestion");
  }

  /**
   * Always sent as a refund request: with auto-resolve on, the AI would sometimes answer any other
   * ticket before the test can use it. The category the test wants is set once the ticket is Open.
   *
   * @param category the ticket's category when this returns (a TicketCategory value)
   */
  public Ticket createTicket(String subject, String category) {
    String unique = unique(subject);
    String studentEmail = uniqueEmail("student");
    JsonObject email = email(unique, studentEmail);
    email.addProperty("category", NEVER_AUTO_RESOLVED);

    APIResponse response =
        request.post(
            "/api/webhooks/inbound-email",
            RequestOptions.create()
                .setHeader("x-webhook-secret", Config.serverEnv("INBOUND_EMAIL_SECRET"))
                .setData(email));
    int id = json(response).getAsJsonObject("ticket").get("id").getAsInt();
    createdTickets.add(id);
    waitUntilOpen(id);
    if (!category.equals(NEVER_AUTO_RESOLVED)) update(id, "category", category);
    return new Ticket(id, unique, studentEmail);
  }

  /** Tickets "<tag> 01 ...", "<tag> 02 ..." and so on, in that order. */
  public List<Ticket> createTickets(String tag, int count) {
    List<Ticket> created = new ArrayList<>();
    for (int i = 1; i <= count; i++) created.add(createTicket(tag + " %02d".formatted(i)));
    return created;
  }

  /** Sends an email without the x-webhook-secret header, and returns the HTTP status. */
  public int sendEmailWithoutSecret(String subject) {
    return request
        .post(
            "/api/webhooks/inbound-email",
            RequestOptions.create().setData(email(subject, uniqueEmail("student"))))
        .status();
  }

  private static JsonObject email(String subject, String studentEmail) {
    JsonObject from = new JsonObject();
    from.addProperty("email", studentEmail);
    from.addProperty("name", STUDENT);
    JsonObject email = new JsonObject();
    email.add("from", from);
    email.addProperty("subject", subject);
    email.addProperty("text", EMAIL_TEXT);
    return email;
  }

  /**
   * With auto-resolve on, a new ticket first goes to the AI agent, which replaces any assignee, and
   * is not in the list yet. Waits until it is left for an agent. Without auto-resolve it is Open at
   * once.
   */
  private void waitUntilOpen(int id) {
    long deadline = System.nanoTime() + AUTO_RESOLVE_WAIT.toNanos();
    while (true) {
      String status =
          json(request.get("/api/tickets/" + id))
              .getAsJsonObject("ticket")
              .get("status")
              .getAsString();
      if (status.equals("Open")) return;
      if (!status.equals("New") && !status.equals("Processing")) {
        throw new IllegalStateException(
            "Ticket " + id + " is " + status + ": auto-resolve answered it, so the test can't use it.");
      }
      if (System.nanoTime() > deadline) {
        throw new IllegalStateException(
            "Ticket " + id + " is still " + status + " after " + AUTO_RESOLVE_WAIT.toSeconds() + " s.");
      }
      try {
        Thread.sleep(1_000);
      } catch (InterruptedException error) {
        Thread.currentThread().interrupt();
        throw new IllegalStateException("Interrupted while waiting for ticket " + id, error);
      }
    }
  }

  public Ticket createTicketForAgent(String subject) {
    Ticket ticket = createTicket(subject);
    assign(ticket, demoAgent);
    return ticket;
  }

  /** Assigns the ticket as the admin, so anyone but the admin gets a notification. */
  public void assign(Ticket ticket, Account account) {
    update(ticket.id(), "assignedToId", idOf(account));
  }

  /** @param status Open, Resolved or Closed */
  public void setStatus(Ticket ticket, String status) {
    update(ticket.id(), "status", status);
  }

  private void update(int ticketId, String field, String value) {
    json(
        request.patch(
            "/api/tickets/" + ticketId, RequestOptions.create().setData(Map.of(field, value))));
  }

  /** Remembers an agent that a test creates on the page, for cleanUp. */
  public void removeAgentAtEnd(String email) {
    createdAgents.add(email);
  }

  /** Deletes the tickets created since the last call. Closed first, in case deleting fails. */
  public void deleteTickets() {
    for (int id : createdTickets) {
      tryTo("close ticket " + id, () -> update(id, "status", "Closed"));
      tryTo("delete ticket " + id, () -> check(request.delete("/api/tickets/" + id)));
    }
    createdTickets.clear();
  }

  /**
   * Deletes the tickets and the agents of this run, and nothing else. For a deployed site,
   * where they would stay in the lists. Problems are only printed.
   */
  public void cleanUp() {
    deleteTickets();
    for (String email : createdAgents) {
      tryTo(
          "delete agent " + email,
          () -> {
            JsonObject user = findUser(email);
            if (user == null) return;
            check(request.delete("/api/users/" + user.get("id").getAsString()));
          });
    }
  }

  /** The text with a random ending, so that tests never find each other's data. */
  public static String unique(String text) {
    return text + " " + UUID.randomUUID().toString().substring(0, 8);
  }

  public static String uniqueEmail(String prefix) {
    return prefix + "-" + UUID.randomUUID() + "@example.com";
  }

  public void close() {
    request.dispose();
  }

  private String idOf(Account account) {
    JsonObject user = findUser(account.email());
    if (user == null) throw new IllegalStateException("There is no user " + account.email());
    return user.get("id").getAsString();
  }

  /** The admin or agent with this email, or null. */
  private JsonObject findUser(String email) {
    for (JsonElement user : json(request.get("/api/users")).getAsJsonArray("users")) {
      JsonObject found = user.getAsJsonObject();
      if (found.get("email").getAsString().equalsIgnoreCase(email)) return found;
    }
    return null;
  }

  private static void tryTo(String what, Runnable action) {
    try {
      action.run();
    } catch (RuntimeException error) {
      System.out.println("[CLEANUP] Could not " + what + ": " + error.getMessage());
    }
  }

  private JsonObject post(String path, Map<String, String> data) {
    return json(request.post(path, RequestOptions.create().setData(data)));
  }

  private static void check(APIResponse response) {
    if (!response.ok()) {
      throw new IllegalStateException(
          response.url() + " answered " + response.status() + ": " + response.text());
    }
  }

  private static JsonObject json(APIResponse response) {
    check(response);
    return JsonParser.parseString(response.text()).getAsJsonObject();
  }
}
