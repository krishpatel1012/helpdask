package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config;
import com.ticketman.e2e.support.Config.Account;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.annotations.Test;

@Epic("User management")
@Owner("admin")
public class AdminUserManagementTests extends BaseTest {
  // Keep in sync with server/src/lib/ai-agent.ts.
  private static final Account AI = new Account("AI", "ai@ticketman.local", "");

  @Test(
      priority = 1,
      description = "TC_ADM_03 An email already in use is refused")
  @Feature("Create agent")
  @Story("Email in use")
  @Severity(SeverityLevel.NORMAL)
  @Description("Creating an agent with another agent's email shows an error in the form.")
  public void emailInUseIsRefused() {
    Account existing = api.createAgent();
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.submitNewUser(
        new Account(Api.unique("Copy"), existing.email(), "password-123"));
    users.checkNewUserError("A user with this email already exists.");
  }

  @Test(
      priority = 2,
      description = "TC_ADM_04 The new user form checks name, email and password")
  @Feature("Create agent")
  @Story("Form validation")
  @Severity(SeverityLevel.NORMAL)
  @Description("An empty name, a bad email and a short password each get a message.")
  public void newUserFormIsValidated() {
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.submitNewUser(new Account("", "not-an-email", "short"));
    users.checkNewUserError("Name must be at least 3 characters.");
    users.checkNewUserError("Enter a valid email address.");
    users.checkNewUserError("Password must be at least 8 characters.");
  }

  @Test(
      priority = 3,
      description = "TC_ADM_05 Admin edits an agent's name")
  @Feature("Edit agent")
  @Story("Change the name")
  @Severity(SeverityLevel.NORMAL)
  @Description("The new name is in the list, also after a reload.")
  public void editAgentName() {
    Account agent = api.createAgent();
    Account renamed = new Account(Api.unique("Renamed"), agent.email(), agent.password());
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.rename(agent, renamed.name());
    users.checkListed(renamed);
    steps.reload();
    users.checkListed(renamed);
  }

  @Test(
      priority = 4,
      description = "TC_ADM_06 Admin deletes an agent, and its tickets become Unassigned")
  @Feature("Delete agent")
  @Story("Tickets are unassigned")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The agent leaves the list, and nobody is assigned to its ticket any more.")
  public void deleteAgent() {
    Account agent = api.createAgent();
    Api.Ticket assigned = api.createTicket("Ticket of a deleted agent");
    api.assign(assigned, agent);
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.delete(agent);
    users.checkNotListed(agent);
    steps.reload();
    users.checkNotListed(agent);
    ticket.open(assigned);
    ticket.checkValue("Assigned to", "Unassigned");
  }

  @Test(
      priority = 5,
      description = "TC_ADM_07 A deleted agent's email can't be used again")
  @Feature("Create agent")
  @Story("Email of a deleted agent")
  @Severity(SeverityLevel.NORMAL)
  @Description("The form explains that the email belonged to a deleted user.")
  public void deletedEmailIsRefused() {
    Account deleted = api.createAgent();
    api.deleteUser(deleted);
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.submitNewUser(
        new Account(Api.unique("Again"), deleted.email(), "password-123"));
    users.checkNewUserError("This email belonged to a deleted user and can't be used again.");
  }

  @Test(
      priority = 6,
      description = "TC_ADM_08 The admin account has no delete option")
  @Feature("Delete agent")
  @Story("Admins stay")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The admin's row has an edit button but no delete button.")
  public void adminCannotBeDeleted() {
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.checkCannotDelete(Config.ADMIN);
  }

  @Test(
      priority = 7,
      description = "TC_ADM_09 The AI user is not in the Users list")
  @Feature("List users")
  @Story("AI user is hidden")
  @Severity(SeverityLevel.MINOR)
  @Description("The account that auto-resolve works as is not shown.")
  public void aiUserIsHidden() {
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.checkShown();
    users.checkListed(Config.ADMIN);
    users.checkNotListed(AI);
  }
}
