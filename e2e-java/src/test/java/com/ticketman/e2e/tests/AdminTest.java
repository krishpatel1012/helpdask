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
import java.util.UUID;
import org.testng.annotations.Test;

/** The admin's main flows. The other classes hold the rest of the cases. */
@Epic("Admin flows")
@Owner("admin")
public class AdminTest extends BaseTest {
  @Test(priority = 1, description = "TC_AUTH_03 A wrong password is refused")
  @Feature("Sign in")
  @Story("Wrong password")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The error is shown and the login page stays open.")
  public void wrongPasswordIsRefused() {
    login.open();
    login.submit(Config.ADMIN.email(), "wrong-password");
    login.checkError("Invalid email or password.");
    login.checkShown();
  }

  @Test(priority = 2, description = "TC_AUTH_01 Admin signs in, sees the home page and signs out")
  @Feature("Sign in")
  @Story("Valid credentials")
  @Severity(SeverityLevel.BLOCKER)
  @Description("Covers TC_AUTH_01.")
  public void signInAndOut() {
    login.signInAs(Config.ADMIN);
    home.checkTeamNumber("Open tickets");
    home.checkTeamNumber("Total tickets");
    sidebar.signOut();
    login.checkShown();
  }

  @Test(priority = 3, description = "TC_ADM_01, TC_ADM_02 Admin opens Users and creates an agent")
  @Feature("Manage agents")
  @Story("Create agent")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Covers TC_ADM_01 and TC_ADM_02: the agent is still listed after a reload.")
  public void createAgent() {
    // A random password: on a deployed site this is a real account until the run ends.
    String password = UUID.randomUUID().toString();
    Account agent = new Account("Asha Verma", Api.uniqueEmail("asha"), password);
    api.removeAgentAtEnd(agent.email());
    login.signInAs(Config.ADMIN);
    sidebar.open("Users");
    users.createUser(agent);
    users.checkListed(agent);
    steps.reload();
    users.checkListed(agent);
  }

  @Test(priority = 4, description = "TC_ADM_10 Admin deletes a ticket and restores it")
  @Feature("Delete tickets")
  @Story("Delete and restore")
  @Severity(SeverityLevel.CRITICAL)
  @Description(
      "A deleted ticket leaves the list and Total tickets; restoring it brings both back, with its status.")
  public void deleteAndRestoreTicket() {
    Api.Ticket created = api.createTicket("Delete and restore me");
    Api.Ticket other = api.createTicket("Leave me alone");
    api.setStatus(created, "Resolved");
    login.signInAs(Config.ADMIN);
    int total = home.readTeamNumber("Total tickets");

    ticket.open(created);
    ticket.delete();
    tickets.checkShown("Tickets");
    tickets.checkListed(other.subject(), "Open");
    tickets.checkNotListed(created.subject());
    sidebar.open("Dashboard");
    home.checkTeamNumber("Total tickets", total - 1);

    sidebar.open("Deleted tickets");
    deletedTickets.checkListed(created);
    deletedTickets.restore(created);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.checkListed(created.subject(), "Resolved");
    sidebar.open("Dashboard");
    home.checkTeamNumber("Total tickets", total);
  }
}
