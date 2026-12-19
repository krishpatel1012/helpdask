package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.annotations.Test;

/** The agent's main flows. The other classes hold the rest of the cases. */
@Epic("Agent flows")
@Owner("agent")
public class AgentTest extends BaseTest {
  @Test(priority = 1, description = "TC_AUTH_02, TC_DSH_03 Agent signs in and finds the assigned ticket")
  @Feature("Sign in")
  @Story("Valid credentials")
  @Severity(SeverityLevel.BLOCKER)
  @Description("Covers TC_AUTH_02; the ticket is in Your queue and on My tickets.")
  public void seeAssignedTicket() {
    Api.Ticket mine = api.createTicketForAgent("Assigned to the demo agent");
    Api.Ticket other = api.createTicket("Assigned to nobody");
    login.signInAs(api.demoAgent());
    home.checkQueueHas(mine.subject());

    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.checkListed(mine.subject(), "Open");
    tickets.checkNotListed(other.subject());
  }

  @Test(priority = 2, description = "TC_NTF_02 Agent opens a ticket from the notification bell")
  @Feature("Notification bell")
  @Story("Open a notification")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Covers TC_NTF_02: the ticket opens and the notification is marked as read.")
  public void openNotification() {
    Api.Ticket assigned = api.createTicketForAgent("New ticket for you");
    login.signInAs(api.demoAgent());
    sidebar.checkUnreadNotifications();
    sidebar.openNotifications();
    sidebar.openNotification(assigned.subject());
    ticket.checkShown(assigned);

    sidebar.openNotifications();
    sidebar.checkNotificationRead(assigned.subject());
  }

  @Test(priority = 3, description = "TC_ACC_01, TC_ACC_02, TC_ACC_03 Agent can't see the users")
  @Feature("Access control")
  @Story("Users page is for admins")
  @Severity(SeverityLevel.BLOCKER)
  @Description("Covers TC_ACC_01 to 03: no link, /users goes to the home page, and the API answers 403.")
  public void usersPageIsBlocked() {
    login.signInAs(api.demoAgent());
    sidebar.checkNoLink("Users");
    steps.goTo("/users");
    home.checkShown(api.demoAgent().name());
    users.checkApiRefused();
  }

  @Test(priority = 4, description = "TC_ACC_04 Agent can't delete or restore tickets")
  @Feature("Access control")
  @Story("Deleting tickets is for admins")
  @Severity(SeverityLevel.BLOCKER)
  @Description(
      "No button, no link, /deleted-tickets goes to the home page, and the API answers 403.")
  public void cannotDeleteTickets() {
    Api.Ticket created = api.createTicketForAgent("Agents can't delete me");
    login.signInAs(api.demoAgent());
    sidebar.checkNoLink("Deleted tickets");
    ticket.open(created);
    ticket.checkCannotDelete();
    steps.goTo("/deleted-tickets");
    home.checkShown(api.demoAgent().name());
    deletedTickets.checkApiRefused(created);
  }

  @Test(priority = 5, description = "TC_ACC_05 Agent can't see the team workload")
  @Feature("Access control")
  @Story("Team workload is for admins")
  @Severity(SeverityLevel.BLOCKER)
  @Description("The home page has no Team workload, and the API answers 403.")
  public void cannotSeeTeamWorkload() {
    login.signInAs(api.demoAgent());
    home.checkNoWorkload();
    home.checkWorkloadApiRefused();
  }
}
