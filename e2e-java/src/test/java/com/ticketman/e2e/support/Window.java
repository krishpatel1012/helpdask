package com.ticketman.e2e.support;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.PlaywrightException;
import com.microsoft.playwright.Video;
import com.microsoft.playwright.options.AriaRole;
import com.ticketman.e2e.pages.DeletedTicketsPage;
import com.ticketman.e2e.pages.HomePage;
import com.ticketman.e2e.pages.LoginPage;
import com.ticketman.e2e.pages.Sidebar;
import com.ticketman.e2e.pages.TicketPage;
import com.ticketman.e2e.pages.TicketsPage;
import com.ticketman.e2e.pages.UsersPage;
import io.qameta.allure.Allure;
import io.qameta.allure.AttachmentOptions;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * A maximized, recorded browser window with its own session, and the pages to use in it.
 *
 * <p>The main window stays open for the whole run, and each test gets a new tab in it: at the end of
 * a test the next tab opens, then the test's tab closes ({@link #startTest}, {@link #finishTest}),
 * so every test has its own video in the report. A second window, opened by a test with two
 * people, is closed at the end of its test ({@link #close}).
 */
public final class Window {
  private static final Path VIDEOS = Path.of("target", "videos");

  private final BrowserContext context;
  private Role role;

  // Rebuilt for every tab, so they always act on the test's own tab.
  public Steps steps;
  public LoginPage login;
  public HomePage home;
  public Sidebar sidebar;
  public UsersPage users;
  public TicketsPage tickets;
  public TicketPage ticket;
  public DeletedTicketsPage deletedTickets;

  Window(Browser browser, Role role) {
    context =
        browser.newContext(
            new Browser.NewContextOptions()
                .setBaseURL(Config.clientUrl())
                .setViewportSize(null)
                .setRecordVideoDir(VIDEOS)
                .setRecordVideoSize(1280, 720));
    use(context.newPage(), role);
  }

  /** Starts a test in this window's new tab as `role`, signed out. */
  void startTest(Role role) {
    use(steps.page(), role);
  }

  /**
   * Attaches the final page to the running test and signs out, then opens a new tab for the next
   * test before closing the test's tab (a window without tabs would close), and attaches the
   * tab's video.
   */
  void finishTest(String videoName) {
    Page page = steps.page();
    attachScreenshot(page, "");
    signOut(page);
    // In case signing out failed, so the next test still starts with a new session and the
    // default theme.
    context.clearCookies();
    clearStorage(page);
    Page next = context.newPage();
    use(next, role);
    page.close();
    attachVideo(page, videoName, "");
  }

  /** Like {@link #finishTest}, but closes the whole window. */
  void close(String videoName, String label) {
    Page page = steps.page();
    attachScreenshot(page, label);
    context.close();
    attachVideo(page, videoName, label);
  }

  /** Closes the window without attaching anything, at the end of the run. */
  void dispose() {
    Page page = steps.page();
    context.close();
    // The blank tab left for a next test: its video shows nothing.
    try {
      if (page.video() != null) page.video().delete();
    } catch (PlaywrightException error) {
      // Nothing to clean up.
    }
  }

  String label() {
    return " (" + role.owner() + ")";
  }

  private void use(Page page, Role role) {
    this.role = role;
    steps = new Steps(page, role.name());
    login = new LoginPage(steps);
    home = new HomePage(steps);
    sidebar = new Sidebar(steps);
    users = new UsersPage(steps);
    tickets = new TicketsPage(steps);
    ticket = new TicketPage(steps);
    deletedTickets = new DeletedTicketsPage(steps);
  }

  // Problems below are printed, not thrown: they must not hide why a test failed.

  private void attachScreenshot(Page page, String label) {
    try {
      page.bringToFront();
      page.waitForTimeout(Config.endPauseMs());
      Allure.attachment(
          "Final page" + label,
          "image/png",
          new ByteArrayInputStream(page.screenshot()),
          AttachmentOptions.withFileExtension(".png"));
    } catch (PlaywrightException error) {
      System.out.println("Could not take the screenshot: " + error.getMessage());
    }
  }

  /** Clicks Sign out when the test ended signed in, and waits for the login page. */
  private void signOut(Page page) {
    try {
      // A menu, popover or dialog left open would cover the sidebar.
      page.keyboard().press("Escape");
      Locator signOut =
          page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Sign out"));
      if (!signOut.isVisible()) return;
      sidebar.signOut();
      login.checkShown();
    } catch (PlaywrightException | AssertionError error) {
      System.out.println("Could not sign out: " + error.getMessage());
    }
  }

  /** Forgets the saved theme, so the next test in this window starts in light mode. */
  private static void clearStorage(Page page) {
    try {
      page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); }");
    } catch (PlaywrightException error) {
      // A blank or crashed tab has no storage of the site.
    }
  }

  /** Call once the tab is closed: only then is its video complete. */
  private void attachVideo(Page page, String videoName, String label) {
    try {
      Video recorded = page.video();
      Path video = VIDEOS.resolve(videoName + "-" + role.owner() + ".webm");
      recorded.saveAs(video);
      recorded.delete();
      try (InputStream in = Files.newInputStream(video)) {
        Allure.attachment(
            "Video" + label, "video/webm", in, AttachmentOptions.withFileExtension(".webm"));
      }
    } catch (PlaywrightException | IOException error) {
      System.out.println("Could not save the video: " + error.getMessage());
    }
  }
}
