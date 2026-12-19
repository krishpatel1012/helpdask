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
  /** What Summarize shows when the AI can't answer. */
  public static final String AI_BUSY = "The AI is busy right now. Try again in a minute.";

  /** The hint under Assigned to on a Resolved or Closed ticket, for an agent. */
  public static final String REOPEN_HINT = "Reopen to reassign.";

  /** What the server answers when the ticket was finished while this page was open. */
  public static final String REASSIGN_REFUSED =
      "A resolved or closed ticket can't be reassigned. Reopen it first.";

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

  /** A ticket id that doesn't exist. */
  public void openUnknown() {
    steps.goTo("/tickets/2000000000");
  }

  public void checkNotFound() {
    checkAlert("Ticket not found.");
  }

  public void goBackToList() {
    steps.click(
        "Back to tickets",
        page.getByRole(AriaRole.LINK, new Page.GetByRoleOptions().setName("Back to tickets")));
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
    pick(field, option);
    checkValue(field, option);
  }

  /** Like choose, without checking the result: for a change that the server refuses. */
  public void pick(String field, String option) {
    steps.click("the " + field + " list", select(field));
    steps.click(option, option(option));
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

  /** Shows `value`, but can't be changed. */
  public void checkLocked(String field, String value) {
    steps.check(
        field + " is " + value + " and can't be changed",
        select(field),
        () -> {
          assertThat(select(field)).containsText(value);
          assertThat(select(field)).isDisabled();
        });
  }

  public void checkHint(String text) {
    Locator hint = hint(text);
    steps.check("the hint says: " + text, hint, () -> assertThat(hint).isVisible());
  }

  public void checkNoHint(String text) {
    steps.check("the hint is gone: " + text, () -> assertThat(hint(text)).hasCount(0));
  }

  /** Opens the list (a reload closes it again), and checks that `option` can't be picked. */
  public void checkOptionDisabled(String field, String option) {
    steps.click("the " + field + " list", select(field));
    steps.check(
        option + " can't be picked",
        option(option),
        () -> assertThat(option(option)).isDisabled());
  }

  /** Opens the list, and checks that it offers `present` but not `absent`. */
  public void checkOptions(String field, String present, String absent) {
    steps.click("the " + field + " list", select(field));
    steps.check(
        "the list offers " + present + " but not " + absent,
        option(present),
        () -> {
          assertThat(option(present)).isVisible();
          assertThat(option(absent)).hasCount(0);
        });
  }

  /** Like fakeAi, but the AI is busy (HTTP 503). */
  public void fakeBusyAi(Api.Ticket ticket) {
    String path = "**/api/tickets/" + ticket.id();
    page.route(path + "/summary", route -> fulfill(route, 503, "error", AI_BUSY));
    page.route(path + "/replies/polish", route -> fulfill(route, 503, "error", AI_BUSY));
  }

  /** Answers Summarize and Polish in the browser, so a run never uses the Groq quota. */
  public void fakeAi(Api.Ticket ticket, String summary, String polishedReply) {
    String path = "**/api/tickets/" + ticket.id();
    page.route(path + "/summary", route -> fulfill(route, 200, "summary", summary));
    page.route(path + "/replies/polish", route -> fulfill(route, 200, "body", polishedReply));
  }

  /** Deletes the ticket (admins only); the page then returns to the list. */
  public void delete() {
    steps.click("Delete ticket", button("Delete ticket"));
    Locator dialog =
        page.getByRole(AriaRole.ALERTDIALOG, new Page.GetByRoleOptions().setName("Delete ticket?"));
    steps.click(
        "Delete in the dialog",
        dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Delete")));
    steps.check("the ticket list is shown", () -> assertThat(page).hasURL("/tickets"));
  }

  public void checkCannotDelete() {
    steps.check(
        "there is no Delete ticket button",
        () -> assertThat(button("Delete ticket")).hasCount(0));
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

  public void clearReply() {
    steps.fill("an empty reply", replyBox(), "");
  }

  public void polishReply(String polished) {
    clickPolish();
    steps.check(
        "the reply box has the polished text",
        replyBox(),
        () -> assertThat(replyBox()).hasValue(polished));
  }

  public void clickPolish() {
    steps.click("Polish", button("Polish"));
  }

  public void checkReplyBox(String text) {
    steps.check(
        text.isEmpty() ? "the reply box is empty" : "the reply box still has the draft",
        replyBox(),
        () -> assertThat(replyBox()).hasValue(text));
  }

  public void checkCannotSend() {
    steps.check(
        "Send reply is disabled",
        button("Send reply"),
        () -> assertThat(button("Send reply")).isDisabled());
  }

  /** An error message, or the message under a field. */
  public void checkAlert(String message) {
    Locator alert =
        page.getByRole(AriaRole.ALERT).filter(new Locator.FilterOptions().setHasText(message));
    steps.check("the page says: " + message, alert, () -> assertThat(alert).isVisible());
  }

  public void checkNoReplies() {
    Locator replies = replies(0);
    steps.check("no reply is saved", replies, () -> assertThat(replies).isVisible());
  }

  public void checkReplyAuthor(String name) {
    Locator replies = replies(1);
    steps.check(
        "the reply is from " + name, replies, () -> assertThat(replies).containsText(name));
  }

  public void sendReply() {
    steps.click("Send reply", button("Send reply"));
  }

  public void checkOnlyReply(String text) {
    Locator replies = replies(1);
    steps.check(
        "the reply is in the thread", replies, () -> assertThat(replies).containsText(text));
  }

  private Locator select(String field) {
    return page.getByRole(AriaRole.COMBOBOX, new Page.GetByRoleOptions().setName(field));
  }

  private Locator hint(String text) {
    return page.getByText(text, new Page.GetByTextOptions().setExact(true));
  }

  private Locator option(String name) {
    return page.getByRole(
        AriaRole.OPTION, new Page.GetByRoleOptions().setName(name).setExact(true));
  }

  private Locator replies(int count) {
    return page.getByRole(
        AriaRole.REGION, new Page.GetByRoleOptions().setName("Replies (" + count + ")"));
  }

  private Locator button(String name) {
    return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName(name));
  }

  private Locator replyBox() {
    return page.getByRole(AriaRole.TEXTBOX, new Page.GetByRoleOptions().setName("Your reply"));
  }

  private static void fulfill(Route route, int status, String key, String value) {
    JsonObject body = new JsonObject();
    body.addProperty(key, value);
    route.fulfill(
        new Route.FulfillOptions()
            .setStatus(status)
            .setContentType("application/json")
            .setBody(body.toString()));
  }
}
