package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.google.gson.JsonObject;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Route;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.Steps;

/** One ticket: its email, details and replies. */
public final class TicketPage {
  private final Steps steps;
  private final Page page;

  public TicketPage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  public void open(Api.Ticket ticket) {
    steps.goTo("/tickets/" + ticket.id());
    checkShown(ticket);
  }

  public void checkShown(Api.Ticket ticket) {
    Locator email = page.getByText(Api.EMAIL_TEXT);
    steps.check(
        "the ticket shows the student's email",
        email,
        () -> {
          assertThat(page).hasURL("/tickets/" + ticket.id());
          assertThat(email).isVisible();
        });
  }

  /**
   * Picks an option, which the page saves at once.
   *
   * @param field Status, Category or Assigned to
   */
  public void choose(String field, String option) {
    steps.click("the " + field + " list", select(field));
    steps.click(
        option,
        page.getByRole(
            AriaRole.OPTION, new Page.GetByRoleOptions().setName(option).setExact(true)));
    checkValue(field, option);
  }

  public void checkValue(String field, String value) {
    steps.check(
        field + " is " + value,
        select(field),
        () -> {
          assertThat(select(field)).containsText(value);
          // Disabled while it is being saved.
          assertThat(select(field)).isEnabled();
        });
  }

  /** Answers Summarize and Polish in the browser, so a run never uses the Groq quota. */
  public void fakeAi(Api.Ticket ticket, String summary, String polishedReply) {
    String path = "**/api/tickets/" + ticket.id();
    page.route(path + "/summary", route -> fulfill(route, "summary", summary));
    page.route(path + "/replies/polish", route -> fulfill(route, "body", polishedReply));
  }

  public void summarize() {
    steps.click("Summarize", button("Summarize"));
  }

  public void checkSummary(String summary) {
    Locator card = page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName("Summary"));
    steps.check("the summary is shown", card, () -> assertThat(card).containsText(summary));
  }

  public void writeReply(String text) {
    steps.fill("reply", replyBox(), text);
  }

  public void polishReply(String polished) {
    steps.click("Polish", button("Polish"));
    steps.check(
        "the reply box has the polished text",
        replyBox(),
        () -> assertThat(replyBox()).hasValue(polished));
  }

  public void sendReply() {
    steps.click("Send reply", button("Send reply"));
  }

  public void checkOnlyReply(String text) {
    Locator replies =
        page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName("Replies (1)"));
    steps.check(
        "the reply is in the thread", replies, () -> assertThat(replies).containsText(text));
  }

  private Locator select(String field) {
    return page.getByRole(AriaRole.COMBOBOX, new Page.GetByRoleOptions().setName(field));
  }

  private Locator button(String name) {
    return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName(name));
  }

  private Locator replyBox() {
    return page.getByRole(AriaRole.TEXTBOX, new Page.GetByRoleOptions().setName("Your reply"));
  }

  private static void fulfill(Route route, String key, String value) {
    JsonObject body = new JsonObject();
    body.addProperty(key, value);
    route.fulfill(
        new Route.FulfillOptions().setContentType("application/json").setBody(body.toString()));
  }
}
