package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config.Account;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.annotations.Test;

@Epic("Authentication")
public class AuthTests extends BaseTest {
  @Test(
      priority = 1,
      description = "TC_AUTH_04 Empty email and password show validation messages")
  @Owner("admin")
  @Feature("Sign in")
  @Story("Form validation")
  @Severity(SeverityLevel.NORMAL)
  @Description("The login form asks for both fields and sends nothing.")
  public void emptyFieldsAreRefused() {
    login.open();
    login.submitEmpty();
    login.checkFieldError("Email is required.");
    login.checkFieldError("Password is required.");
    login.checkShown();
  }

  @Test(
      priority = 2,
      description = "TC_AUTH_05 Sign out returns to the login page, and Back does not reopen the app")
  @Owner("agent")
  @Feature("Sign out")
  @Story("Session ends")
  @Severity(SeverityLevel.CRITICAL)
  @Description("After signing out, the browser's Back button must not show a protected page.")
  public void signOutAndGoBack() {
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    sidebar.signOut();
    login.checkShown();
    steps.goBack();
    login.checkShown();
  }

  @Test(
      priority = 3,
      description = "TC_AUTH_06 Opening /tickets while signed out redirects to the login page")
  @Owner("admin")
  @Feature("Protected pages")
  @Story("Signed-out visitor")
  @Severity(SeverityLevel.CRITICAL)
  @Description("A visitor without a session only gets the login page.")
  public void signedOutVisitorIsRedirected() {
    steps.goTo("/tickets");
    login.checkShown();
  }

  @Test(
      priority = 4,
      description = "TC_AUTH_07 A deleted agent cannot sign in")
  @Owner("agent")
  @Feature("Sign in")
  @Story("Deleted account")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The right password of a deleted agent is refused like a wrong one.")
  public void deletedAgentCannotSignIn() {
    Account deleted = api.createAgent();
    api.deleteUser(deleted);
    login.open();
    login.submit(deleted.email(), deleted.password());
    login.checkError("Invalid email or password.");
    login.checkShown();
  }
}
