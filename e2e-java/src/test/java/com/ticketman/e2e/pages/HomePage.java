package com.ticketman.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.support.Steps;
import java.util.regex.Pattern;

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
    Locator number = page.getByRole(AriaRole.GROUP, new Page.GetByRoleOptions().setName(name));
    steps.check("\"" + name + "\" is shown", number, () -> assertThat(number).isVisible());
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

  private Locator queue() {
    return page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName("Your queue"));
  }
}
