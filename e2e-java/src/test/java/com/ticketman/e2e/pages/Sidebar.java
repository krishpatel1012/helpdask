package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Steps;
import java.util.regex.Pattern;

public final class Sidebar {
  private final Steps steps;
  private final Page page;

  public Sidebar(Steps steps) {
    this.steps = steps;
    this.page = steps.page();
  }

  /** @param name Dashboard, Tickets, My tickets or Users */
  public void open(String name) {
    steps.click(name + " in the sidebar", link(name));
  }

  public void signOut() {
    steps.click(
        "Sign out",
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Sign out")));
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
