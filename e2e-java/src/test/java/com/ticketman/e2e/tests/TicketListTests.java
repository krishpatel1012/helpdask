package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Tickets")
public class TicketListTests extends BaseTest {
  @Test(
      priority = 1,
      description = "TC_TKT_01 An email to the webhook becomes an Open ticket in the list")
  @Owner("agent")
  @Feature("Ticket list")
  @Story("New email")
  @Severity(SeverityLevel.BLOCKER)
  @Description("A student's email shows up as an Open ticket with the sender's name and email.")
  public void emailBecomesTicket() {
    Api.Ticket created = api.createTicket("New email");
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.checkListed(created.subject(), "Open");
    tickets.checkListed(created.subject(), Api.STUDENT);
    tickets.checkListed(created.subject(), created.studentEmail());
  }

  @Test(
      priority = 2,
      description = "TC_TKT_02 The subject filter shows only matching tickets")
  @Owner("admin")
  @Feature("Ticket list")
  @Story("Filter by subject")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Typing in the subject box filters the list after a short pause.")
  public void filterBySubject() {
    Api.Ticket match = api.createTicket("Certificate");
    Api.Ticket other = api.createTicket("Invoice");
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.checkListed(other.subject(), "Open");
    tickets.filterBySubject(match.subject());
    tickets.checkListed(match.subject(), "Open");
    tickets.checkNotListed(other.subject());
  }

  @Test(
      priority = 3,
      description = "TC_TKT_03 The sender, category and status filters work and are in the URL")
  @Owner("agent")
  @Feature("Ticket list")
  @Story("Filter by sender, category and status")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Filters combine, are kept in the URL and survive a reload.")
  public void filterBySenderCategoryAndStatus() {
    String tag = Api.unique("Filters");
    Api.Ticket openRefund = api.createTicket(tag + " open refund", "RefundRequest");
    Api.Ticket resolvedRefund = api.createTicket(tag + " resolved refund", "RefundRequest");
    Api.Ticket question = api.createTicket(tag + " question", "GeneralQuestion");
    api.setStatus(resolvedRefund, "Resolved");
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");

    tickets.filterBySender(question.studentEmail());
    tickets.checkListed(question.subject(), "General question");
    tickets.checkNotListed(openRefund.subject());
    tickets.clearFilters();

    tickets.filterBySubject(tag);
    tickets.filterByCategory("Refund request");
    tickets.checkListed(openRefund.subject(), "Refund request");
    tickets.checkListed(resolvedRefund.subject(), "Resolved");
    tickets.checkNotListed(question.subject());
    tickets.filterByStatus("Open");
    tickets.checkNotListed(resolvedRefund.subject());

    tickets.checkUrlHas("category=RefundRequest");
    tickets.checkUrlHas("status=Open");
    steps.reload();
    tickets.checkListed(openRefund.subject(), "Open");
    tickets.checkNotListed(resolvedRefund.subject());
    tickets.checkNotListed(question.subject());
  }

  @Test(
      priority = 4,
      description = "TC_TKT_04, TC_TKT_05 Paging works, and sorting by a column goes back to page 1")
  @Owner("admin")
  @Feature("Ticket list")
  @Story("Pagination and sort")
  @Severity(SeverityLevel.NORMAL)
  @Description("12 tickets fill two pages of 10, or one page of 20. Clicking Subject sorts ascending, then descending, from page 1.")
  public void pageAndSort() {
    String tag = Api.unique("Paging");
    var created = api.createTickets(tag, 12);
    String newest = created.getLast().subject();
    String oldest = created.getFirst().subject();
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.filterBySubject(tag);
    tickets.checkShowing("1–12 of 12");

    tickets.chooseRowsPerPage(10);
    tickets.checkShowing("1–10 of 12");
    tickets.checkListed(newest, "Open");
    tickets.checkNotListed(oldest);
    tickets.nextPage();
    tickets.checkUrlHas("page=2");
    tickets.checkShowing("11–12 of 12");
    tickets.checkListed(oldest, "Open");
    tickets.checkNotListed(newest);

    tickets.sortBy("Subject");
    tickets.checkSorted("Subject", "ascending", tag + " 01");
    tickets.checkUrlHasNo("page");
    tickets.sortBy("Subject");
    tickets.checkSorted("Subject", "descending", tag + " 12");

    tickets.chooseRowsPerPage(20);
    tickets.checkShowing("1–12 of 12");
  }

  @Test(
      priority = 6,
      description = "TC_TKT_06 Back to tickets keeps the filters")
  @Owner("agent")
  @Feature("Ticket list")
  @Story("Back to the list")
  @Severity(SeverityLevel.NORMAL)
  @Description("After reading a ticket, the list still has its filters.")
  public void backKeepsFilters() {
    Api.Ticket match = api.createTicket("Keep my filters", "RefundRequest");
    Api.Ticket other = api.createTicket("Not this one");
    signInAs(role);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.filterBySubject(match.subject());
    tickets.filterByCategory("Refund request");
    tickets.openTicket(match.subject());
    ticket.checkShown(match);

    ticket.goBackToList();
    tickets.checkShown("Tickets");
    tickets.checkSubjectFilter(match.subject());
    tickets.checkUrlHas("category=RefundRequest");
    tickets.checkListed(match.subject(), "Open");
    tickets.checkNotListed(other.subject());
  }

  @Test(
      priority = 7,
      description = "TC_TKT_07 The webhook refuses an email without the secret header")
  @Owner("admin")
  @Feature("Inbound email webhook")
  @Story("Wrong caller")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Without x-webhook-secret the answer is 401 and no ticket is created.")
  public void webhookNeedsSecret() {
    String subject = Api.unique("No secret");
    steps.check(
        "the webhook refuses the email (401)",
        () -> Assert.assertEquals(api.sendEmailWithoutSecret(subject), 401));
    login.signInAs(Config.ADMIN);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.filterBySubject(subject);
    tickets.checkNoMatches();
  }
}
