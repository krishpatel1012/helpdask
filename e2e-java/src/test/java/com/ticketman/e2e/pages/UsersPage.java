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

  public void checkShown() {
    Locator heading =
        page.getByRole(
            AriaRole.HEADING,
            new Page.GetByRoleOptions().setLevel(1).setName("Users").setExact(true));
    steps.check(
        "the Users page is shown",
        heading,
        () -> {
          assertThat(heading).isVisible();
          assertThat(table()).hasAttribute("aria-busy", "false");
        });
  }

  public void createUser(Account user) {
    Locator dialog = submitNewUser(user);
    steps.check("the dialog closes", () -> assertThat(dialog).isHidden());
  }

  /** Fills in and sends the form, without expecting that it is accepted. Returns the dialog. */
  public Locator submitNewUser(Account user) {
    steps.click(
        "New user",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("New user")));
    Locator dialog = dialog("New user");
    steps.fill("name", dialog.getByLabel("Name"), user.name());
    steps.fill("email", dialog.getByLabel("Email"), user.email());
    steps.fillSecret("password", dialog.getByLabel("Password"), user.password());
    steps.click(
        "Create user",
        dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Create user")));
    return dialog;
  }

  /** The New user dialog stays open, with this message under a field. */
  public void checkNewUserError(String message) {
    Locator error =
        dialog("New user")
            .getByRole(AriaRole.ALERT)
            .filter(new Locator.FilterOptions().setHasText(message));
    steps.check("the form says: " + message, error, () -> assertThat(error).isVisible());
  }

  public void rename(Account user, String newName) {
    steps.click("Edit " + user.name(), rowButton(user, "Edit " + user.name()));
    Locator dialog = dialog("Edit user");
    steps.fill("name", dialog.getByLabel("Name"), newName);
    steps.click(
        "Save changes",
        dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Save changes")));
    steps.check("the dialog closes", () -> assertThat(dialog).isHidden());
  }

  public void delete(Account user) {
    steps.click("Delete " + user.name(), rowButton(user, "Delete " + user.name()));
    Locator dialog =
        page.getByRole(AriaRole.ALERTDIALOG, new Page.GetByRoleOptions().setName("Delete user?"));
    steps.click(
        "Delete in the dialog",
        dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Delete")));
    steps.check("the dialog closes", () -> assertThat(dialog).isHidden());
  }

  public void checkNotListed(Account user) {
    steps.check(
        user.name() + " is not in the list",
        () -> {
          assertThat(table()).hasAttribute("aria-busy", "false");
          assertThat(row(user)).hasCount(0);
        });
  }

  public void checkCannotDelete(Account user) {
    steps.check(
        user.name() + " can be edited but not deleted",
        row(user),
        () -> {
          assertThat(rowButton(user, "Edit " + user.name())).isVisible();
          assertThat(rowButton(user, "Delete " + user.name())).hasCount(0);
        });
  }

  public void checkListed(Account user) {
    steps.check(
        user.name() + " is in the list",
        row(user),
        () -> assertThat(row(user)).containsText(user.name()));
  }

  /** Asks the API directly, with the session of the signed-in user: hiding the page is not enough. */
  public void checkApiRefused() {
    steps.check(
        "the users API refuses this user (403)",
        () -> Assert.assertEquals(page.request().get("/api/users").status(), 403));
  }

  private Locator table() {
    return page.getByRole(AriaRole.TABLE, new Page.GetByRoleOptions().setName("Users"));
  }

  private Locator row(Account user) {
    return table()
        .getByRole(AriaRole.ROW)
        .filter(new Locator.FilterOptions().setHasText(user.email()));
  }

  private Locator rowButton(Account user, String name) {
    return row(user).getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(name));
  }

  private Locator dialog(String name) {
    return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setName(name));
  }
}
