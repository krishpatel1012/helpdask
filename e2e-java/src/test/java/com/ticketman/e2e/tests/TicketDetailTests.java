package com.ticketman.e2e.tests;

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
}
