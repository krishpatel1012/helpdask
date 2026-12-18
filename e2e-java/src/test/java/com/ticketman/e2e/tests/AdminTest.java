package com.ticketman.e2e.tests;

import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config;
import com.ticketman.e2e.support.Config.Account;
import io.qameta.allure.Feature;
import java.util.UUID;
import org.testng.annotations.Test;

@Feature("Admin")
public class AdminTest extends BaseTest {
  public AdminTest() {
    super("ADMIN");
  }

  @Test(priority = 1, description = "Admin 1: a wrong password is refused")
  public void wrongPasswordIsRefused() {
    login.open();
    login.submit(Config.ADMIN.email(), "wrong-password");
    login.checkError("Invalid email or password.");
    login.checkShown();
  }

  @Test(priority = 2, description = "Admin 2: sign in, see the home page and sign out")
  public void signInAndOut() {
    login.signInAs(Config.ADMIN);
    home.checkTeamNumber("Open tickets");
    home.checkTeamNumber("Total tickets");
    sidebar.signOut();
    login.checkShown();
  }

  @Test(priority = 3, description = "Admin 3: create an agent")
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

  @Test(priority = 4, description = "Admin 4: filter the ticket list")
  public void filterTickets() {
    Api.Ticket question = api.createTicket("Filter: blank course page");
    Api.Ticket refund = api.createTicket("Filter: refund for my order", "RefundRequest");
    login.signInAs(Config.ADMIN);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");

    tickets.filterBySubject("Filter:");
    tickets.checkListed(question.subject(), Api.STUDENT);
    tickets.checkListed(refund.subject(), "Refund request");

    tickets.filterByCategory("Refund request");
    tickets.checkListed(refund.subject(), "Refund request");
    tickets.checkNotListed(question.subject());

    tickets.clearFilters();
    tickets.checkListed(question.subject(), "Open");
  }

  @Test(priority = 5, description = "Admin 5: change category, assignee and status")
  public void updateTicket() {
    Api.Ticket created = api.createTicket("Cannot open my course");
    login.signInAs(Config.ADMIN);
    sidebar.open("Tickets");
    tickets.checkShown("Tickets");
    tickets.openTicket(created.subject());
    ticket.checkShown(created);

    ticket.choose("Category", "Technical question");
    ticket.choose("Assigned to", api.demoAgent().name());
    ticket.choose("Status", "Resolved");

    steps.reload();
    ticket.checkValue("Category", "Technical question");
    ticket.checkValue("Assigned to", api.demoAgent().name());
    ticket.checkValue("Status", "Resolved");
  }

  @Test(priority = 6, description = "Admin 6: summarize, polish and send a reply")
  public void summarizeAndReply() {
    String summary = "The student sees a blank course page.";
    String polished = "Hello Riya,\n\nWe are checking your course page.\n\nBest regards,\nAdmin";
    Api.Ticket created = api.createTicket("Blank page in my course");
    login.signInAs(Config.ADMIN);
    ticket.fakeAi(created, summary, polished);
    ticket.open(created);

    ticket.summarize();
    ticket.checkSummary(summary);

    ticket.writeReply("we check course page");
    ticket.polishReply(polished);
    ticket.sendReply();
    ticket.checkOnlyReply("We are checking your course page.");
    steps.reload();
    ticket.checkOnlyReply("We are checking your course page.");
  }
}
