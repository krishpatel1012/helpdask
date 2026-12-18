package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import io.qameta.allure.Feature;
import org.testng.annotations.Test;

@Feature("Agent")
public class AgentTest extends BaseTest {
  public AgentTest() {
    super("AGENT");
  }

  @Test(priority = 1, description = "Agent 1: sign in and find the assigned ticket")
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

  @Test(priority = 2, description = "Agent 2: open a ticket from the notification bell")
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

  @Test(priority = 3, description = "Agent 3: reply to a ticket and resolve it")
  public void replyAndResolve() {
    String reply = "Hi Riya, please sign out and in again. That fixes the blank page.";
    Api.Ticket assigned = api.createTicketForAgent("Please help with my course");
    login.signInAs(api.demoAgent());
    home.checkQueueHas(assigned.subject());
    sidebar.open("My tickets");
    tickets.openTicket(assigned.subject());
    ticket.checkShown(assigned);

    ticket.writeReply(reply);
    ticket.sendReply();
    ticket.checkOnlyReply(reply);
    ticket.choose("Status", "Resolved");

    sidebar.open("Dashboard");
    home.checkShown(api.demoAgent().name());
    home.checkQueueDoesNotHave(assigned.subject());
  }

  @Test(priority = 4, description = "Agent 4: an agent can't see the users")
  public void usersPageIsBlocked() {
    login.signInAs(api.demoAgent());
    sidebar.checkNoLink("Users");
    steps.goTo("/users");
    home.checkShown(api.demoAgent().name());
    users.checkApiRefused();
  }
}
