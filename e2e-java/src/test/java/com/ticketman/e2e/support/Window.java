package com.ticketman.e2e.support;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.PlaywrightException;
import com.microsoft.playwright.Screencast;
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
 * <p>The main window and its one tab stay open for the whole run: each test signs out at the end and
 * the next one starts there. The recording starts and stops with each test ({@link #startTest},
 * {@link #finishTest}), so every test has its own video in the report. A second window, opened by a
 * test with two people, is closed at the end of its test ({@link #close}).
 */
public final class Window {
  private static final Path VIDEOS = Path.of("target", "videos");

  private final BrowserContext context;
  private Role role;
  // The video being recorded; null when there is none.
  private Path video;

  // Rebuilt for every test, whose role they print.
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
                .setViewportSize(null));
    use(context.newPage(), role);
  }

  /** Starts a test, and its video, in this window's tab as `role`, signed out by the last test. */
  void startTest(Role role, String videoName) {
    use(steps.page(), role);
    startVideo(videoName);
  }

  /**
   * Attaches the final page to the running test, signs out in the same tab, so the next test starts
   * on the login page, and attaches the test's video.
   */
  void finishTest() {
    Page page = steps.page();
    attachScreenshot(page, "");
    signOut(page);
    // In case signing out failed, so the next test still starts with a new session and the
    // default theme.
    context.clearCookies();
    clearStorage(page);
    attachVideo(page, "");
  }

  /** Like {@link #finishTest}, but closes the whole window. */
  void close(String label) {
    Page page = steps.page();
    attachScreenshot(page, label);
    attachVideo(page, label);
    context.close();
  }

  /** Closes the window without attaching anything, at the end of the run. */
  void dispose() {
    context.close();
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

  /** Records the tab until {@link #attachVideo}. */
  void startVideo(String videoName) {
    Path file = VIDEOS.resolve(videoName + "-" + role.owner() + ".webm");
    try {
      steps
          .page()
          .screencast()
          .start(new Screencast.StartOptions().setPath(file).setSize(1280, 720));
      video = file;
    } catch (PlaywrightException error) {
      System.out.println("Could not start the video: " + error.getMessage());
    }
  }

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

  /** Stops the recording, which saves the video, and attaches it to the running test. */
  private void attachVideo(Page page, String label) {
    if (video == null) return;
    try {
      page.screencast().stop();
      try (InputStream in = Files.newInputStream(video)) {
        Allure.attachment(
            "Video" + label, "video/webm", in, AttachmentOptions.withFileExtension(".webm"));
      }
    } catch (PlaywrightException | IOException error) {
      System.out.println("Could not save the video: " + error.getMessage());
    } finally {
      video = null;
    }
  }
}
