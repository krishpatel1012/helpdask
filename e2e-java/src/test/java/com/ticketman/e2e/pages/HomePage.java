package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Config.Account;
import com.ticketman.e2e.support.Steps;
import java.util.regex.Pattern;
import org.testng.Assert;

public final class HomePage {
  private final Steps steps;
  private final Page page;

  public HomePage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  /** The heading is "Good morning, Riya"; the greeting depends on the time of day. */
  public void checkShown(String name) {
    Pattern greeting = Pattern.compile("^Good (morning|afternoon|evening), " + name + "$");
    Locator heading =
        page.getByRole(
            AriaRole.HEADING, new Page.GetByRoleOptions().setLevel(1).setName(greeting));
    steps.check(
        "the home page greets " + name,
        heading,
        () -> {
          assertThat(heading).isVisible();
          assertThat(page).hasURL("/");
        });
  }

  public void checkTeamNumber(String name) {
    Locator number = teamNumber(name);
    steps.check("\"" + name + "\" is shown", number, () -> assertThat(number).isVisible());
  }

  public int readTeamNumber(String name) {
    Locator value = teamNumber(name).getByRole(AriaRole.PARAGRAPH);
    return steps.read(
        "\"" + name + "\"",
        teamNumber(name),
        () -> Integer.parseInt(value.innerText().replaceAll("\\D", "")));
  }

  public void checkTeamNumber(String name, int expected) {
    Locator value = teamNumber(name).getByRole(AriaRole.PARAGRAPH);
    steps.check(
        "\"" + name + "\" is " + expected,
        teamNumber(name),
        () -> assertThat(value).hasText("%,d".formatted(expected)));
  }

  public void checkQueueShown() {
    steps.check("Your queue is shown", queue(), () -> assertThat(queue()).isVisible());
  }

  /** @param mode dark or light */
  public void switchTheme(String mode) {
    steps.click(
        "Switch to " + mode + " mode",
        page.getByRole(
            AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Switch to " + mode + " mode")));
  }

  public void checkTheme(String mode) {
    Locator html = page.locator("html");
    Pattern dark = Pattern.compile("\\bdark\\b");
    steps.check(
        "the page is in " + mode + " mode",
        () -> {
          if (mode.equals("dark")) assertThat(html).hasClass(dark);
          else assertThat(html).not().hasClass(dark);
        });
  }

  public void checkQueueHas(String subject) {
    steps.check(
        "Your queue has the ticket", queue(), () -> assertThat(queue()).containsText(subject));
  }

  public void checkQueueDoesNotHave(String subject) {
    steps.check(
        "the ticket has left Your queue",
        queue(),
        () -> {
          assertThat(queue()).isVisible();
          // Not while it is still loading.
          assertThat(queue().getByRole(AriaRole.STATUS)).hasCount(0);
          assertThat(queue()).not().containsText(subject);
        });
  }

  /** The person's row in Team workload (admins only). */
  public void checkWorkload(Account person, int open, int resolvedThisWeek) {
    Locator cells = workloadRow(person).getByRole(AriaRole.CELL);
    steps.check(
        person.name() + " has " + open + " open and " + resolvedThisWeek + " resolved this week",
        workloadRow(person),
        () -> {
          assertThat(cells.nth(1)).hasText("%,d".formatted(open));
          assertThat(cells.nth(2)).hasText("%,d".formatted(resolvedThisWeek));
        });
  }

  public void checkResolvedThisWeek(Account person, int expected) {
    Locator cell = workloadRow(person).getByRole(AriaRole.CELL).nth(2);
    steps.check(
        person.name() + " resolved " + expected + " this week",
        workloadRow(person),
        () -> assertThat(cell).hasText("%,d".formatted(expected)));
  }

  public int readResolvedThisWeek(Account person) {
    Locator cell = workloadRow(person).getByRole(AriaRole.CELL).nth(2);
    return steps.read(
        "what " + person.name() + " resolved this week",
        workloadRow(person),
        () -> Integer.parseInt(cell.innerText().replaceAll("\\D", "")));
  }

  /** Opens the ticket list with this person's tickets. */
  public void openTicketsOf(Account person) {
    steps.click(
        person.name() + " in Team workload",
        workloadRow(person)
            .getByRole(
                AriaRole.LINK,
                new Locator.GetByRoleOptions().setName(person.name()).setExact(true)));
  }

  public void checkNoWorkload() {
    steps.check(
        "there is no Team workload",
        () -> {
          // Not while the page is still loading.
          assertThat(teamNumber("Total tickets")).isVisible();
          assertThat(workload()).hasCount(0);
        });
  }

  public void checkWorkloadApiRefused() {
    steps.check(
        "the team workload API refuses this user (403)",
        () ->
            Assert.assertEquals(page.request().get("/api/dashboard/workload").status(), 403));
  }

  private Locator workload() {
    return page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName("Team workload"));
  }

  private Locator workloadRow(Account person) {
    Locator name =
        page.getByRole(
            AriaRole.LINK, new Page.GetByRoleOptions().setName(person.name()).setExact(true));
    return workload().getByRole(AriaRole.ROW).filter(new Locator.FilterOptions().setHas(name));
  }

  private Locator teamNumber(String name) {
    return page.getByRole(AriaRole.GROUP, new Page.GetByRoleOptions().setName(name));
  }

  private Locator queue() {
    return page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName("Your queue"));
  }
}
