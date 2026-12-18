package com.ticketman.e2e.support;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.PlaywrightException;
import io.qameta.allure.Allure;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

/**
 * Every browser action of the tests goes through here: it is printed ("[ADMIN] Clicking Sign
 * in..."), recorded as an Allure step, and its element is outlined before it is used.
 */
public final class Steps {
  // The outline removes itself, also when the action has replaced the element.
  private static final String OUTLINE =
      """
      (element, duration) => {
        if (!document.getElementById("e2e-highlight")) {
          const style = document.createElement("style");
          style.id = "e2e-highlight";
          style.textContent =
            "[data-e2e-highlight] { outline: 4px solid #e11d48 !important; outline-offset: 2px !important; }";
          document.head.append(style);
        }
        element.scrollIntoView({ block: "nearest" });
        element.setAttribute("data-e2e-highlight", "");
        setTimeout(() => element.removeAttribute("data-e2e-highlight"), duration);
      }
      """;

  private final Page page;
  private final String role;

  public Steps(Page page, String role) {
    this.page = page;
    this.role = role;
  }

  public Page page() {
    return page;
  }

  public void goTo(String path) {
    step("Opening " + path, () -> page.navigate(path));
  }

  public void reload() {
    step("Reloading the page", () -> page.reload());
  }

  public void goBack() {
    step("Going back in the browser", () -> page.goBack());
  }

  /** Puts this window in front, when a test uses two. */
  public void focus() {
    step("Switching to this window", () -> page.bringToFront());
  }

  public void click(String name, Locator element) {
    step(
        "Clicking " + name,
        () -> {
          highlight(element);
          element.click();
        });
  }

  public void fill(String name, Locator field, String value) {
    type("Entering " + name + ": " + value.replace("\n", " "), field, value);
  }

  /** Like fill, without showing the value. */
  public void fillSecret(String name, Locator field, String value) {
    type("Entering " + name, field, value);
  }

  public void check(String what, Runnable assertion) {
    step("Checking that " + what, assertion);
  }

  /** Runs `assertion`, then outlines `element`, so you can see what was checked. */
  public void check(String what, Locator element, Runnable assertion) {
    step(
        "Checking that " + what,
        () -> {
          assertion.run();
          highlight(element);
        });
  }

  /** Returns what `reader` finds in `element`, e.g. a number to compare with later. */
  public <T> T read(String what, Locator element, Supplier<T> reader) {
    AtomicReference<T> value = new AtomicReference<>();
    step(
        "Reading " + what,
        () -> {
          highlight(element);
          value.set(reader.get());
        });
    return value.get();
  }

  private void type(String description, Locator field, String value) {
    step(
        description,
        () -> {
          highlight(field);
          field.fill(value);
        });
  }

  private void highlight(Locator element) {
    try {
      element.evaluate(OUTLINE, Config.slowMo() + 300);
      // slowMo only waits after clicks and typing: show the outline before the action too.
      page.waitForTimeout(Config.slowMo());
    } catch (PlaywrightException error) {
      // Only decoration: the page may have just replaced the element. If it is really missing,
      // the action that follows reports it.
    }
  }

  private void step(String description, Runnable action) {
    System.out.println("[" + role + "] " + description + "...");
    Allure.step(description, action::run);
  }
}
