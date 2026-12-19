package com.ticketman.e2e.tests;

import com.ticketman.e2e.pages.TicketPage;
import com.ticketman.e2e.support.Api;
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

@Epic("Tickets")
public class TicketDetailTests extends BaseTest {
  @Test(
      priority = 1,
      description = "TC_DET_01 Status changes to Resolved and back to Open")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Status")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Each change is saved at once and survives a reload.")
  public void changeStatus() {
    Api.Ticket created = api.createTicket("Change my status");
    signInAs(role);
    ticket.open(created);
    ticket.checkValue("Status", "Open");
    ticket.choose("Status", "Resolved");
    steps.reload();
    ticket.checkValue("Status", "Resolved");
    ticket.choose("Status", "Open");
    steps.reload();
    ticket.checkValue("Status", "Open");
  }

  @Test(
      priority = 2,
      description = "TC_DET_02 Category changes, also back to None")
  @Owner("admin")
  @Feature("Ticket detail")
  @Story("Category")
  @Severity(SeverityLevel.NORMAL)
  @Description("Each change is saved at once and survives a reload.")
  public void changeCategory() {
    Api.Ticket created = api.createTicket("Change my category");
    signInAs(role);
    ticket.open(created);
    ticket.checkValue("Category", "General question");
    ticket.choose("Category", "Technical question");
    steps.reload();
    ticket.checkValue("Category", "Technical question");
    ticket.choose("Category", "None");
    steps.reload();
    ticket.checkValue("Category", "None");
  }

  @Test(
      priority = 3,
      description = "TC_DET_03 A ticket assigned to me is on My tickets and in its count")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assign to me")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Assigning it on the page adds it to My tickets and raises the sidebar count by 1.")
  public void assignToMe() {
    Api.Ticket created = api.createTicket("Assign me");
    Account me = signInAs(role);
    int before = sidebar.readOpenCount("My tickets");
    ticket.open(created);
    ticket.choose("Assigned to", me.name());
    sidebar.checkOpenCount("My tickets", before + 1);
    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.checkListed(created.subject(), "Open");
  }

  @Test(
      priority = 4,
      description = "TC_DET_04 An unassigned ticket leaves My tickets")
  @Owner("admin")
  @Feature("Ticket detail")
  @Story("Unassign")
  @Severity(SeverityLevel.NORMAL)
  @Description("Only the unassigned ticket leaves the list; the count goes down by 1.")
  public void unassign() {
    Account me = newAccount(role);
    Api.Ticket leaves = api.createTicket("Unassign me");
    Api.Ticket stays = api.createTicket("Still mine");
    api.assign(leaves, me);
    api.assign(stays, me);
    login.signInAs(me);
    int before = sidebar.readOpenCount("My tickets");
    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.openTicket(leaves.subject());
    ticket.checkShown(leaves);
    ticket.choose("Assigned to", "Unassigned");
    sidebar.checkOpenCount("My tickets", before - 1);
    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.checkListed(stays.subject(), "Open");
    tickets.checkNotListed(leaves.subject());
  }

  @Test(
      priority = 5,
      description = "TC_DET_05 The AI user is not an option in Assigned to")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assignees")
  @Severity(SeverityLevel.NORMAL)
  @Description("People can be chosen, the AI user can't.")
  public void aiIsNotAnAssignee() {
    Api.Ticket created = api.createTicket("Who can take me");
    Account me = signInAs(role);
    ticket.open(created);
    ticket.checkOptions("Assigned to", me.name(), "AI");
  }

  @Test(
      priority = 6,
      description = "TC_DET_06 An unknown ticket id shows Ticket not found.")
  @Owner("admin")
  @Feature("Ticket detail")
  @Story("Unknown ticket")
  @Severity(SeverityLevel.MINOR)
  @Description("A link to a ticket that doesn't exist explains the problem.")
  public void unknownTicket() {
    signInAs(role);
    ticket.openUnknown();
    ticket.checkNotFound();
  }

  @Test(
      priority = 7,
      description = "TC_DET_07 An agent can't reassign a finished ticket")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assigning a finished ticket")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Assigned to is locked on a Resolved and on a Closed ticket, with a hint, also after a reload.")
  public void agentCannotReassignFinishedTicket() {
    Account me = newAccount(role);
    Api.Ticket mine = api.createTicket("Finished and mine");
    api.assign(mine, me);
    api.setStatus(mine, "Resolved");
    login.signInAs(me);
    ticket.open(mine);
    ticket.checkLocked("Assigned to", me.name());
    ticket.checkHint(TicketPage.REOPEN_HINT);
    ticket.choose("Status", "Closed");
    ticket.checkLocked("Assigned to", me.name());
    steps.reload();
    ticket.checkValue("Status", "Closed");
    ticket.checkLocked("Assigned to", me.name());
    ticket.checkHint(TicketPage.REOPEN_HINT);
  }

  @Test(
      priority = 8,
      description = "TC_DET_08 An agent reopens a Closed ticket and hands it to another agent")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assigning a finished ticket")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Reopening unlocks Assigned to; the ticket then leaves the first agent's My tickets.")
  public void agentReopensAndHandsOver() {
    Account me = newAccount(role);
    Account colleague = api.createAgent();
    Api.Ticket handedOver = api.createTicket("Hand me over");
    Api.Ticket stays = api.createTicket("Stays with me");
    api.assign(handedOver, me);
    api.assign(stays, me);
    api.setStatus(handedOver, "Closed");
    login.signInAs(me);
    ticket.open(handedOver);
    ticket.checkLocked("Assigned to", me.name());
    ticket.choose("Status", "Open");
    ticket.checkNoHint(TicketPage.REOPEN_HINT);
    ticket.choose("Assigned to", colleague.name());
    steps.reload();
    ticket.checkValue("Status", "Open");
    ticket.checkValue("Assigned to", colleague.name());
    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.checkListed(stays.subject(), "Open");
    tickets.checkNotListed(handedOver.subject());
  }

  @Test(
      priority = 9,
      description = "TC_DET_09 An agent takes a Closed ticket nobody has, after reopening it")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assigning a finished ticket")
  @Severity(SeverityLevel.NORMAL)
  @Description("An unassigned finished ticket is locked too; once it is Open the agent can take it.")
  public void agentTakesReopenedTicket() {
    Api.Ticket nobodys = api.createTicket("Nobody has me");
    api.setStatus(nobodys, "Closed");
    Account me = signInAs(role);
    ticket.open(nobodys);
    ticket.checkLocked("Assigned to", "Unassigned");
    ticket.choose("Status", "Open");
    ticket.choose("Assigned to", me.name());
    sidebar.open("My tickets");
    tickets.checkShown("My tickets");
    tickets.checkListed(nobodys.subject(), "Open");
  }

  @Test(
      priority = 10,
      description = "TC_DET_10 A ticket closed meanwhile can't be reassigned from an old page")
  @Owner("agent")
  @Feature("Ticket detail")
  @Story("Assigning a finished ticket")
  @Severity(SeverityLevel.NORMAL)
  @Description(
      "The page still shows the ticket as Open: the server refuses, and the page then catches up.")
  public void ticketClosedMeanwhile() {
    Api.Ticket created = api.createTicket("Closed behind your back");
    Account me = signInAs(role);
    ticket.open(created);
    ticket.checkValue("Assigned to", "Unassigned");
    // Not in a second window: coming back to this one could refresh the page too early.
    api.setStatus(created, "Closed");
    ticket.pick("Assigned to", me.name());
    ticket.checkAlert(TicketPage.REASSIGN_REFUSED);
    ticket.checkValue("Status", "Closed");
    ticket.checkLocked("Assigned to", "Unassigned");
  }

  @Test(
      priority = 11,
      description = "TC_DET_11 An admin assigning a Closed ticket reopens it")
  @Owner("admin")
  @Feature("Ticket detail")
  @Story("Assigning a finished ticket")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The status becomes Open by itself and stays so after a reload. Unassigned can't be picked.")
  public void adminAssigningReopens() {
    Account agent = api.createAgent();
    Api.Ticket closed = api.createTicket("Reopen me by assigning");
    api.setStatus(closed, "Closed");
    signInAs(role);
    ticket.open(closed);
    ticket.checkValue("Status", "Closed");
    ticket.checkOptionDisabled("Assigned to", "Unassigned");
    steps.reload();
    ticket.choose("Assigned to", agent.name());
    ticket.checkValue("Status", "Open");
    steps.reload();
    ticket.checkValue("Status", "Open");
    ticket.checkValue("Assigned to", agent.name());
  }
}
