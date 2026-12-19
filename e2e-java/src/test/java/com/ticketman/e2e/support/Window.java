package com.ticketman.e2e.support;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.PlaywrightException;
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
import java.nio.file.StandardCopyOption;

/** A maximized, recorded browser window with its own session, and the pages to use in it. */
public final class Window {
  private static final Path VIDEOS = Path.of("target", "videos");

  private final Role role;
  private final BrowserContext context;

  public final Steps steps;
  public final LoginPage login;
  public final HomePage home;
  public final Sidebar sidebar;
  public final UsersPage users;
  public final TicketsPage tickets;
  public final TicketPage ticket;
  public final DeletedTicketsPage deletedTickets;

  Window(Browser browser, Role role) {
    this.role = role;
    context =
        browser.newContext(
            new Browser.NewContextOptions()
                .setBaseURL(Config.clientUrl())
                .setViewportSize(null)
                .setRecordVideoDir(VIDEOS)
                .setRecordVideoSize(1280, 720));
    steps = new Steps(context.newPage(), role.name());
    login = new LoginPage(steps);
    home = new HomePage(steps);
    sidebar = new Sidebar(steps);
    users = new UsersPage(steps);
    tickets = new TicketsPage(steps);
    ticket = new TicketPage(steps);
    deletedTickets = new DeletedTicketsPage(steps);
  }

  /**
   * Attaches the final page and the video to the running test, and closes the window. Problems are
   * printed, not thrown: they must not hide why a test failed.
   *
   * @param videoName the file name, without the role and the extension
   * @param label added to the attachments' names when a test has several windows, else empty
   */
  void close(String videoName, String label) {
    Page page = steps.page();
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
    try {
      Path recorded = page.video().path();
      // The video is only complete once the context is closed.
      context.close();
      Path video = VIDEOS.resolve(videoName + "-" + role.owner() + ".webm");
      Files.move(recorded, video, StandardCopyOption.REPLACE_EXISTING);
      try (InputStream in = Files.newInputStream(video)) {
        Allure.attachment(
            "Video" + label, "video/webm", in, AttachmentOptions.withFileExtension(".webm"));
      }
    } catch (PlaywrightException | IOException error) {
      System.out.println("Could not save the video: " + error.getMessage());
    }
  }

  String label() {
    return " (" + role.owner() + ")";
  }
}
