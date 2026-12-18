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

@Epic("Dashboard")
public class DashboardTests extends BaseTest {
  @Test(
      priority = 1,
      description = "TC_DSH_01 Home shows the greeting, Your queue and the team numbers")
  @Owner("agent")
  @Feature("Home page")
  @Story("Overview")
  @Severity(SeverityLevel.CRITICAL)
  @Description("Everything a user needs to start the day is on the home page.")
  public void homeShowsEverything() {
    signInAs(role); // Also checks the greeting.
    home.checkQueueShown();
    home.checkTeamNumber("Open tickets");
    home.checkTeamNumber("Total tickets");
    home.checkTeamNumber("Resolved automatically");
    home.checkTeamNumber("Average resolution time");
  }

  @Test(
      priority = 2,
      description = "TC_DSH_02 A new ticket raises Total and Open by 1")
  @Owner("admin")
  @Feature("Team numbers")
  @Story("New ticket")
  @Severity(SeverityLevel.NORMAL)
  @Description("An email to the webhook is counted after a reload.")
  public void newTicketIsCounted() {
    signInAs(role);
    int open = home.readTeamNumber("Open tickets");
    int total = home.readTeamNumber("Total tickets");
    api.createTicket("Count me");
    steps.reload();
    home.checkTeamNumber("Open tickets", open + 1);
    home.checkTeamNumber("Total tickets", total + 1);
  }

  @Test(
      priority = 3,
      description = "TC_DSH_03 A ticket assigned to me is in Your queue and in the My tickets count")
  @Owner("admin")
  @Feature("Your queue")
  @Story("Assigned ticket")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The ticket shows on the home page and in the sidebar count until it is resolved.")
  public void assignedTicketIsInQueue() {
    Api.Ticket created = api.createTicket("In my queue");
    Account me = signInAs(role);
    int before = sidebar.readOpenCount("My tickets");
    home.checkQueueDoesNotHave(created.subject());
    api.assign(created, me);
    steps.reload();
    home.checkQueueHas(created.subject());
    sidebar.checkOpenCount("My tickets", before + 1);

    api.setStatus(created, "Resolved");
    steps.reload();
    home.checkQueueDoesNotHave(created.subject());
    sidebar.checkOpenCount("My tickets", before);
  }

  @Test(
      priority = 4,
      description = "TC_DSH_04 The light / dark switch survives a reload")
  @Owner("agent")
  @Feature("Theme")
  @Story("Light and dark mode")
  @Severity(SeverityLevel.MINOR)
  @Description("The chosen mode is kept, in both directions.")
  public void themeIsKept() {
    signInAs(role);
    home.checkTheme("light");
    home.switchTheme("dark");
    home.checkTheme("dark");
    steps.reload();
    home.checkTheme("dark");
    home.switchTheme("light");
    steps.reload();
    home.checkTheme("light");
  }
}
