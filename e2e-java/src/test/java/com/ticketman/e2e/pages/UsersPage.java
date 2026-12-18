package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Config.Account;
import com.ticketman.e2e.support.Steps;
import org.testng.Assert;

public final class UsersPage {
  private final Steps steps;
  private final Page page;

  public UsersPage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  public void createUser(Account user) {
    steps.click(
        "New user",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("New user")));
    Locator dialog =
        page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setName("New user"));
    steps.fill("name", dialog.getByLabel("Name"), user.name());
    steps.fill("email", dialog.getByLabel("Email"), user.email());
    steps.fillSecret("password", dialog.getByLabel("Password"), user.password());
    steps.click(
        "Create user",
        dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Create user")));
    steps.check("the dialog closes", () -> assertThat(dialog).isHidden());
  }

  public void checkListed(Account user) {
    Locator row =
        page.getByRole(AriaRole.TABLE, new Page.GetByRoleOptions().setName("Users"))
            .getByRole(AriaRole.ROW)
            .filter(new Locator.FilterOptions().setHasText(user.email()));
    steps.check(
        user.name() + " is in the list", row, () -> assertThat(row).containsText(user.name()));
  }

  /** Asks the API directly, with the session of the signed-in user: hiding the page is not enough. */
  public void checkApiRefused() {
    steps.check(
        "the users API refuses this user (403)",
        () -> Assert.assertEquals(page.request().get("/api/users").status(), 403));
  }
}
