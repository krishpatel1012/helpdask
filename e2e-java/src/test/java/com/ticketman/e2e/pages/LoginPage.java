package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Config.Account;
import com.ticketman.e2e.support.Steps;

public final class LoginPage {
  private final Steps steps;
  private final Page page;

  public LoginPage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  public void open() {
    steps.goTo("/login");
  }

  public void submit(String email, String password) {
    steps.fill("email", page.getByLabel("Email"), email);
    steps.fillSecret("password", page.getByLabel("Password"), password);
    steps.click("Sign in", signInButton());
  }

  /** Opens the login page, signs in and waits for the home page. */
  public void signInAs(Account account) {
    open();
    submit(account.email(), account.password());
    new HomePage(steps).checkShown(account.name());
  }

  public void submitEmpty() {
    steps.click("Sign in with empty fields", signInButton());
  }

  /** The message under a field: each field has its own alert. */
  public void checkFieldError(String message) {
    Locator error =
        page.getByRole(AriaRole.ALERT).filter(new Locator.FilterOptions().setHasText(message));
    steps.check("the form says: " + message, error, () -> assertThat(error).isVisible());
  }

  public void checkError(String message) {
    Locator alert = page.getByRole(AriaRole.ALERT);
    steps.check(
        "the error is shown: " + message, alert, () -> assertThat(alert).containsText(message));
  }

  public void checkShown() {
    steps.check(
        "the login page is shown",
        signInButton(),
        () -> {
          assertThat(page).hasURL("/login");
          assertThat(signInButton()).isVisible();
        });
  }

  private Locator signInButton() {
    return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Sign in"));
  }
}
