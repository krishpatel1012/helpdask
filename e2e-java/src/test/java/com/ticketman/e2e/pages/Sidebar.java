package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Steps;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class Sidebar {
  private static final Pattern OPEN_COUNT = Pattern.compile("\\((\\d+) open\\)");

  private final Steps steps;
  private final Page page;

  public Sidebar(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  /** @param name Dashboard, Tickets, My tickets, Users or Deleted tickets */
  public void open(String name) {
    steps.click(name + " in the sidebar", link(name));
  }

  public void signOut() {
    steps.click(
        "Sign out",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Sign out")));
  }

  /** The number of open tickets next to Tickets or My tickets. */
  public int readOpenCount(String name) {
    Locator link = link(name).filter(new Locator.FilterOptions().setHasText(OPEN_COUNT));
    return steps.read(
        "the count of " + name,
        link,
        () -> {
          Matcher count = OPEN_COUNT.matcher(link.textContent());
          if (!count.find()) throw new IllegalStateException("No count next to " + name);
          return Integer.parseInt(count.group(1));
        });
  }

  public void checkOpenCount(String name, int expected) {
    steps.check(
        name + " shows " + expected + " open",
        link(name),
        () -> assertThat(link(name)).containsText("(" + expected + " open)"));
  }

  public void checkNoLink(String name) {
    steps.check("the sidebar has no " + name + " link", () -> assertThat(link(name)).hasCount(0));
  }

  public void openNotifications() {
    steps.click("the notification bell", bell());
  }

  public void checkUnreadNotifications() {
    steps.check(
        "the bell shows unread notifications",
        bell(),
        () ->
            assertThat(bell())
                .hasAttribute("aria-label", Pattern.compile("^Notifications, \\d+ unread$")));
  }

  /** @param count 0 means that the bell shows no number at all */
  public void checkUnreadNotifications(int count) {
    String label = count == 0 ? "Notifications" : "Notifications, " + count + " unread";
    steps.check(
        "the bell shows " + count + " unread",
        bell(),
        () -> assertThat(bell()).hasAttribute("aria-label", label));
  }

  public void markAllNotificationsRead() {
    steps.click(
        "Mark all as read",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Mark all as read")));
  }

  /** With the list open. */
  public void checkNoNotifications() {
    Locator empty =
        page.getByText("No notifications", new Page.GetByTextOptions().setExact(true));
    steps.check("there are no notifications", empty, () -> assertThat(empty).isVisible());
  }

  public void openNotification(String subject) {
    steps.click("the notification about the ticket", notification(subject));
  }

  public void checkNotificationRead(String subject) {
    steps.check(
        "the notification is marked as read",
        notification(subject),
        () -> {
          assertThat(notification(subject)).isVisible();
          assertThat(notification(subject)).not().containsText("(unread)");
        });
  }

  // The links of Tickets and My tickets also contain a count.
  private Locator link(String name) {
    return page.getByRole(AriaRole.NAVIGATION)
        .getByRole(
            AriaRole.LINK, new Locator.GetByRoleOptions().setName(Pattern.compile("^" + name)));
  }

  private Locator bell() {
    return page.getByRole(
        AriaRole.BUTTON, new Page.GetByRoleOptions().setName(Pattern.compile("^Notifications")));
  }

  private Locator notification(String subject) {
    return page.getByRole(AriaRole.LIST, new Page.GetByRoleOptions().setName("Notifications"))
        .getByRole(AriaRole.BUTTON)
        .filter(new Locator.FilterOptions().setHasText(subject));
  }
}
