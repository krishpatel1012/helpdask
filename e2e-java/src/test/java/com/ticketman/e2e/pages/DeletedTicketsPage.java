package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.Steps;
import org.testng.Assert;

/** The Deleted tickets page, for admins only. */
public final class DeletedTicketsPage {
  private final Steps steps;
  private final Page page;

  public DeletedTicketsPage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  public void checkListed(Api.Ticket ticket) {
    steps.check(
        "\"" + ticket.subject() + "\" is in the deleted tickets",
        row(ticket),
        () -> assertThat(row(ticket)).isVisible());
  }

  public void restore(Api.Ticket ticket) {
    steps.click(
        "Restore",
        row(ticket)
            .getByRole(
                AriaRole.BUTTON,
                new Locator.GetByRoleOptions()
                    .setName("Restore ticket #" + ticket.id())
                    .setExact(true)));
    steps.check(
        "the ticket has left the deleted tickets", () -> assertThat(row(ticket)).hasCount(0));
  }

  /**
   * Asks the API directly, with the session of the signed-in user: hiding the buttons is not
   * enough.
   */
  public void checkApiRefused(Api.Ticket ticket) {
    String path = "/api/tickets/" + ticket.id();
    steps.check(
        "the API refuses this user to delete, list deleted and restore tickets (403)",
        () -> {
          Assert.assertEquals(page.request().delete(path).status(), 403);
          Assert.assertEquals(page.request().get("/api/tickets/deleted").status(), 403);
          Assert.assertEquals(page.request().post(path + "/restore").status(), 403);
        });
  }

  private Locator row(Api.Ticket ticket) {
    return page.getByRole(AriaRole.ROW)
        .filter(new Locator.FilterOptions().setHasText(ticket.subject()));
  }
}
