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
  public record Ticket(int id, String subject) {}

  public static final String STUDENT = "Riya Sharma";
  // Asks for a person, so auto-resolve leaves the ticket for an agent (server/Knowledge-Base.md).
  public static final String EMAIL_TEXT =
      "Hi, when I click on my course I only see a blank page. Can I speak to a person, please?";

  // Longer than classifying and answering one ticket may take on the server.
  private static final Duration AUTO_RESOLVE_WAIT = Duration.ofMinutes(3);

  private final APIRequestContext request;
  private final List<Integer> createdTickets = new ArrayList<>();
  private final List<String> createdAgents = new ArrayList<>();
  private String agentId;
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
      agentId = existing.get("id").getAsString();
      // The account may have another name than E2E_AGENT_NAME: the pages show the real one.
      demoAgent =
          new Account(
              existing.get("name").getAsString(), Config.AGENT.email(), Config.AGENT.password());
      return;
    }
    JsonObject body =
        post(
            "/api/auth/admin/create-user",
            Map.of(
                "name", Config.AGENT.name(),
                "email", Config.AGENT.email(),
                "password", Config.AGENT.password(),
                "role", "agent"));
    agentId = body.getAsJsonObject("user").get("id").getAsString();
    demoAgent = Config.AGENT;
  }

  /** The agent the tests sign in as, with the name it has on the tested site. */
  public Account demoAgent() {
    return demoAgent;
  }

  /** Sends an email to the webhook, like a student would. The subject gets a unique ending. */
  public Ticket createTicket(String subject) {
    return createTicket(subject, null);
  }

  /** @param category the category the student chose (a TicketCategory value), or null */
  public Ticket createTicket(String subject, String category) {
    String unique = subject + " " + UUID.randomUUID().toString().substring(0, 8);
    JsonObject from = new JsonObject();
    from.addProperty("email", uniqueEmail("student"));
    from.addProperty("name", STUDENT);
    JsonObject email = new JsonObject();
    email.add("from", from);
    email.addProperty("subject", unique);
    email.addProperty("text", EMAIL_TEXT);
    if (category != null) email.addProperty("category", category);

    APIResponse response =
        request.post(
            "/api/webhooks/inbound-email",
            RequestOptions.create()
                .setHeader("x-webhook-secret", Config.serverEnv("INBOUND_EMAIL_SECRET"))
                .setData(email));
    int id = json(response).getAsJsonObject("ticket").get("id").getAsInt();
    createdTickets.add(id);
    waitUntilOpen(id);
    return new Ticket(id, unique);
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
    json(
        request.patch(
            "/api/tickets/" + ticket.id(),
            RequestOptions.create().setData(Map.of("assignedToId", agentId))));
    return ticket;
  }

  /** Remembers an agent that a test creates on the page, for cleanUp. */
  public void removeAgentAtEnd(String email) {
    createdAgents.add(email);
  }

  /**
   * Closes the tickets and deletes the agents of this run, and nothing else. For a deployed site,
   * where they would stay in the lists (tickets can't be deleted). Problems are only printed.
   */
  public void cleanUp() {
    for (int id : createdTickets) {
      tryTo(
          "close ticket " + id,
          () ->
              json(
                  request.patch(
                      "/api/tickets/" + id,
                      RequestOptions.create().setData(Map.of("status", "Closed")))));
    }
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

  public static String uniqueEmail(String prefix) {
    return prefix + "-" + UUID.randomUUID() + "@example.com";
  }

  public void close() {
    request.dispose();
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
