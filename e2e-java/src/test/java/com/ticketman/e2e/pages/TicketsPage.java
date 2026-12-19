package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Steps;
import java.util.regex.Pattern;

/** The ticket list: the Tickets and My tickets pages. */
public final class TicketsPage {
  private final Steps steps;
  private final Page page;

  public TicketsPage(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  /** @param title Tickets or My tickets */
  public void checkShown(String title) {
    Locator heading =
        page.getByRole(
            AriaRole.HEADING,
            new Page.GetByRoleOptions().setLevel(1).setName(title).setExact(true));
    steps.check(
        "the " + title + " page is shown",
        heading,
        () -> {
          assertThat(heading).isVisible();
          assertThat(table()).hasAttribute("aria-busy", "false");
        });
  }

  public void filterBySubject(String text) {
    steps.fill(
        "subject filter",
        page.getByRole(
            AriaRole.SEARCHBOX, new Page.GetByRoleOptions().setName("Filter by subject")),
        text);
    // The box waits for a pause in typing before it filters.
    steps.check(
        "the list is filtered by subject",
        () -> assertThat(page).hasURL(Pattern.compile("subject=")));
  }

  /** @param text part of the sender's name or email */
  public void filterBySender(String text) {
    steps.fill(
        "sender filter",
        page.getByRole(AriaRole.SEARCHBOX, new Page.GetByRoleOptions().setName("Filter by sender")),
        text);
    steps.check(
        "the list is filtered by sender",
        () -> assertThat(page).hasURL(Pattern.compile("sender=")));
  }

  public void filterByCategory(String category) {
    choose("the category filter", "Filter by category", category);
    steps.check(
        "the list is filtered by category",
        () -> assertThat(page).hasURL(Pattern.compile("category=")));
  }

  public void filterByStatus(String status) {
    choose("the status filter", "Filter by status", status);
    steps.check(
        "the list is filtered by status",
        () -> assertThat(page).hasURL(Pattern.compile("status=")));
  }

  public void chooseRowsPerPage(int rows) {
    choose("Rows per page", "Rows per page", String.valueOf(rows));
  }

  public void nextPage() {
    steps.click(
        "Next page",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Next page")));
  }

  /** @param range e.g. "1–10 of 12" (with an en dash) */
  public void checkShowing(String range) {
    Locator pagination =
        page.getByRole(AriaRole.NAVIGATION, new Page.GetByRoleOptions().setName("Pagination"));
    steps.check(
        "the page shows tickets " + range,
        pagination,
        () -> assertThat(pagination).containsText("Showing " + range));
  }

  /** @param column a column's header, e.g. Subject */
  public void sortBy(String column) {
    steps.click(
        "the " + column + " column",
        header(column).getByRole(AriaRole.BUTTON));
  }

  /** @param direction ascending or descending */
  public void checkSorted(String column, String direction, String firstSubject) {
    Locator first = table().getByRole(AriaRole.ROW).nth(1); // Row 0 is the header.
    steps.check(
        "the list is sorted by " + column + ", " + direction + ", starting with " + firstSubject,
        first,
        () -> {
          assertThat(header(column)).hasAttribute("aria-sort", direction);
          assertThat(first).containsText(firstSubject);
        });
  }

  /** @param part of the URL, e.g. status=Open. Not Pattern.quote: the browser can't read it. */
  public void checkUrlHas(String part) {
    steps.check(
        "the URL has " + part,
        () -> assertThat(page).hasURL(Pattern.compile("[?&]" + part + "(&|$)")));
  }

  /** @param name of a URL parameter, e.g. page */
  public void checkUrlHasNo(String name) {
    steps.check(
        "the URL has no " + name,
        () -> assertThat(page).not().hasURL(Pattern.compile("[?&]" + name + "=")));
  }

  public void checkSubjectFilter(String text) {
    Locator box =
        page.getByRole(
            AriaRole.SEARCHBOX, new Page.GetByRoleOptions().setName("Filter by subject"));
    steps.check("the subject filter is " + text, box, () -> assertThat(box).hasValue(text));
  }

  public void checkNoMatches() {
    Locator message = page.getByText("No tickets match these filters.");
    steps.check("no tickets match the filters", message, () -> assertThat(message).isVisible());
  }

  public void clearFilters() {
    steps.click(
        "Clear filters",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Clear filters")));
    steps.check("the filters are gone", () -> assertThat(page).hasURL("/tickets"));
  }

  /** The button that a click on a person in Team workload adds to the filter bar. */
  public void checkAssigneeFilter(String name) {
    steps.check(
        "the list shows the tickets assigned to " + name,
        assigneeFilter(name),
        () -> assertThat(assigneeFilter(name)).isVisible());
  }

  public void removeAssigneeFilter(String name) {
    steps.click("Assigned to: " + name, assigneeFilter(name));
    steps.check("the filter is gone", () -> assertThat(page).hasURL("/tickets"));
  }

  public void checkListed(String subject, String text) {
    steps.check(
        "\"" + subject + "\" is listed with \"" + text + "\"",
        row(subject),
        () -> assertThat(row(subject)).containsText(text));
  }

  public void checkNotListed(String subject) {
    steps.check(
        "\"" + subject + "\" is not listed",
        () -> {
          assertThat(table()).hasAttribute("aria-busy", "false");
          assertThat(row(subject)).hasCount(0);
        });
  }

  public void openTicket(String subject) {
    steps.click(
        "the ticket \"" + subject + "\"",
        row(subject).getByRole(AriaRole.LINK, new Locator.GetByRoleOptions().setName(subject)));
  }

  private void choose(String what, String list, String option) {
    steps.click(
        what, page.getByRole(AriaRole.COMBOBOX, new Page.GetByRoleOptions().setName(list)));
    steps.click(
        option,
        page.getByRole(
            AriaRole.OPTION, new Page.GetByRoleOptions().setName(option).setExact(true)));
  }

  private Locator assigneeFilter(String name) {
    return page.getByRole(
        AriaRole.BUTTON,
        new Page.GetByRoleOptions().setName("Remove filter: Assigned to: " + name));
  }

  private Locator header(String column) {
    return table()
        .getByRole(
            AriaRole.COLUMNHEADER,
            new Locator.GetByRoleOptions().setName(column).setExact(true));
  }

  private Locator table() {
    return page.getByRole(
        AriaRole.TABLE,
        new Page.GetByRoleOptions().setName(Pattern.compile("tickets", Pattern.CASE_INSENSITIVE)));
  }

  private Locator row(String subject) {
    return table().getByRole(AriaRole.ROW).filter(new Locator.FilterOptions().setHasText(subject));
  }
}
