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

  public void filterByCategory(String category) {
    steps.click(
        "the category filter",
        page.getByRole(
            AriaRole.COMBOBOX, new Page.GetByRoleOptions().setName("Filter by category")));
    steps.click(
        category,
        page.getByRole(
            AriaRole.OPTION, new Page.GetByRoleOptions().setName(category).setExact(true)));
    steps.check(
        "the list is filtered by category",
        () -> assertThat(page).hasURL(Pattern.compile("category=")));
  }

  public void clearFilters() {
    steps.click(
        "Clear filters",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Clear filters")));
    steps.check("the filters are gone", () -> assertThat(page).hasURL("/tickets"));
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

  private Locator table() {
    return page.getByRole(
        AriaRole.TABLE,
        new Page.GetByRoleOptions().setName(Pattern.compile("tickets", Pattern.CASE_INSENSITIVE)));
  }

  private Locator row(String subject) {
    return table().getByRole(AriaRole.ROW).filter(new Locator.FilterOptions().setHasText(subject));
  }
}
