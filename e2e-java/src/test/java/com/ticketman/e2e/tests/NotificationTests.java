package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config;
import com.ticketman.e2e.support.Config.Account;
import com.ticketman.e2e.support.Role;
import com.ticketman.e2e.support.Window;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.annotations.Test;

@Epic("Notifications")
public class NotificationTests extends BaseTest {
  @Test(
      priority = 1,
      description = "TC_NTF_01 A ticket assigned by the admin gives the agent 1 unread notification")
  @Owner("admin")
  @Feature("Notification bell")
  @Story("Ticket assigned")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Two windows: the admin assigns the ticket, the agent's bell shows it.")
  public void assigningNotifiesTheAgent() {
    Account agentAccount = api.createAgent();
    Api.Ticket created = api.createTicket("For the agent");
    Window agent = openWindow(Role.AGENT);
    agent.login.signInAs(agentAccount);
    agent.sidebar.checkUnreadNotifications(0);

    steps.focus();
    login.signInAs(Config.ADMIN);
    ticket.open(created);
    ticket.choose("Assigned to", agentAccount.name());

    // The bell asks the server every 30 seconds; a reload asks at once.
    agent.steps.focus();
    agent.steps.reload();
    agent.sidebar.checkUnreadNotifications(1);
  }

  @Test(
      priority = 2,
      description = "TC_NTF_03 Mark all as read clears the unread count")
  @Owner("agent")
  @Feature("Notification bell")
  @Story("Mark all as read")
  @Severity(SeverityLevel.NORMAL)
  @Description("Two unread notifications are read with one click, also after a reload.")
  public void markAllAsRead() {
    Account me = api.createAgent();
    Api.Ticket first = api.createTicket("First for you");
    Api.Ticket second = api.createTicket("Second for you");
    api.assign(first, me);
    api.assign(second, me);
    login.signInAs(me);
    sidebar.checkUnreadNotifications(2);
    sidebar.openNotifications();
    sidebar.markAllNotificationsRead();
    sidebar.checkNotificationRead(first.subject());
    sidebar.checkNotificationRead(second.subject());
    steps.reload();
    sidebar.checkUnreadNotifications(0);
  }

  @Test(
      priority = 3,
      description = "TC_NTF_04 Assigning a ticket to yourself creates no notification")
  @Owner("agent")
  @Feature("Notification bell")
  @Story("Self-assignment")
  @Severity(SeverityLevel.NORMAL)
  @Description("Nobody is told about their own action.")
  public void selfAssignmentIsSilent() {
    Api.Ticket created = api.createTicket("I take this one");
    Account me = signInAs(Role.AGENT);
    ticket.open(created);
    ticket.choose("Assigned to", me.name());
    steps.reload();
    ticket.checkValue("Assigned to", me.name());
    sidebar.checkUnreadNotifications(0);
    sidebar.openNotifications();
    sidebar.checkNoNotifications();
  }

  @Test(
      priority = 4,
      description = "TC_NTF_05 Reassigning a ticket removes the previous assignee's notification")
  @Owner("admin")
  @Feature("Notification bell")
  @Story("Ticket reassigned")
  @Severity(SeverityLevel.NORMAL)
  @Description("Two windows: the admin gives the ticket to another agent, and the first one's bell is empty.")
  public void reassigningRemovesTheNotification() {
    Account first = api.createAgent();
    Account second = api.createAgent();
    Api.Ticket created = api.createTicket("Changes hands");
    api.assign(created, first);
    Window agent = openWindow(Role.AGENT);
    agent.login.signInAs(first);
    agent.sidebar.checkUnreadNotifications(1);

    steps.focus();
    login.signInAs(Config.ADMIN);
    ticket.open(created);
    ticket.choose("Assigned to", second.name());

    agent.steps.focus();
    agent.steps.reload();
    agent.sidebar.checkUnreadNotifications(0);
    agent.sidebar.openNotifications();
    agent.sidebar.checkNoNotifications();
  }

  @Test(
      priority = 5,
      description = "TC_NTF_06 Reopening a ticket by assigning it notifies the agent")
  @Owner("admin")
  @Feature("Notification bell")
  @Story("Ticket reopened")
  @Severity(SeverityLevel.CRITICAL)
  @Description(
      "Two windows: the admin assigns a Closed ticket, the agent's bell and My tickets show it.")
  public void reopeningByAssignmentNotifiesTheAgent() {
    Account agentAccount = api.createAgent();
    Api.Ticket closed = api.createTicket("Back to work");
    api.setStatus(closed, "Closed");
    Window agent = openWindow(Role.AGENT);
    agent.login.signInAs(agentAccount);
    agent.sidebar.checkUnreadNotifications(0);

    steps.focus();
    login.signInAs(Config.ADMIN);
    ticket.open(closed);
    ticket.choose("Assigned to", agentAccount.name());
    ticket.checkValue("Status", "Open");

    agent.steps.focus();
    agent.steps.reload();
    agent.sidebar.checkUnreadNotifications(1);
    agent.sidebar.open("My tickets");
    agent.tickets.checkShown("My tickets");
    agent.tickets.checkListed(closed.subject(), "Open");
  }
}
