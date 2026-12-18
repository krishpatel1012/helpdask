package com.ticketman.e2e.support;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.microsoft.playwright.APIRequest;
import com.microsoft.playwright.APIRequestContext;
import com.microsoft.playwright.APIResponse;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.options.RequestOptions;
import java.util.Map;
import java.util.UUID;

/** Prepares test data through the API, signed in as the admin. */
public final class Api {
  public record Ticket(int id, String subject) {}

  public static final String STUDENT = "Riya Sharma";
  public static final String EMAIL_TEXT = "Hi, when I click on my course I only see a blank page.";

  private final APIRequestContext request;
  private String agentId;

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

  /** The reset removed the demo agent, so create it again. */
  public void createDemoAgent() {
    JsonObject body =
        post(
            "/api/auth/admin/create-user",
            Map.of(
                "name", Config.AGENT.name(),
                "email", Config.AGENT.email(),
                "password", Config.AGENT.password(),
                "role", "agent"));
    agentId = body.getAsJsonObject("user").get("id").getAsString();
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
    return new Ticket(json(response).getAsJsonObject("ticket").get("id").getAsInt(), unique);
  }

  public Ticket createTicketForAgent(String subject) {
    Ticket ticket = createTicket(subject);
    json(
        request.patch(
            "/api/tickets/" + ticket.id(),
            RequestOptions.create().setData(Map.of("assignedToId", agentId))));
    return ticket;
  }

  public static String uniqueEmail(String prefix) {
    return prefix + "-" + UUID.randomUUID() + "@example.com";
  }

  public void close() {
    request.dispose();
  }

  private JsonObject post(String path, Map<String, String> data) {
    return json(request.post(path, RequestOptions.create().setData(data)));
  }

  private static JsonObject json(APIResponse response) {
    if (!response.ok()) {
      throw new IllegalStateException(
          response.url() + " answered " + response.status() + ": " + response.text());
    }
    return JsonParser.parseString(response.text()).getAsJsonObject();
  }
}
