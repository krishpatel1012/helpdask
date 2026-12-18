package com.ticketman.e2e.support;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.PlaywrightException;
import com.microsoft.playwright.assertions.PlaywrightAssertions;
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
import java.util.List;
import java.util.Map;
import org.testng.IHookCallBack;
import org.testng.IHookable;
import org.testng.ITestResult;
import org.testng.annotations.AfterSuite;
import org.testng.annotations.BeforeSuite;

/** Starts everything once per run, and gives each test its own maximized, recorded window. */
public abstract class BaseTest implements IHookable {
  private static final Path VIDEOS = Path.of("target", "videos");

  // Static: TestNG runs the suite methods on one test object only.
  private static TestServers servers;
  private static Playwright playwright;
  private static Browser browser;
  protected static Api api;

  private final String role;
  private BrowserContext context;

  protected Steps steps;
  protected LoginPage login;
  protected HomePage home;
  protected Sidebar sidebar;
  protected UsersPage users;
  protected TicketsPage tickets;
  protected TicketPage ticket;

  /** @param role shown before each step in the console, e.g. ADMIN */
  protected BaseTest(String role) {
    this.role = role;
  }

  @BeforeSuite
  public void startAll() throws Exception {
    if (Config.isRemote()) {
      System.out.println("[SETUP] Testing " + Config.clientUrl() + " (real data)");
    } else {
      servers = new TestServers();
      servers.start();
    }

    // Use the Chromium installed by `bunx playwright install chromium`, not a download of every
    // browser.
    playwright =
        Playwright.create(
            new Playwright.CreateOptions()
                .setEnv(Map.of("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")));
    PlaywrightAssertions.setDefaultAssertionTimeout(10_000);
    api = new Api(playwright);
    api.signInAsAdmin();
    api.createDemoAgent();

    // Always a visible window: this suite is for watching.
    browser =
        playwright
            .chromium()
            .launch(
                new BrowserType.LaunchOptions()
                    .setHeadless(false)
                    .setSlowMo(Config.slowMo())
                    .setArgs(List.of("--start-maximized")));
  }

  @AfterSuite(alwaysRun = true)
  public void stopAll() {
    try {
      if (browser != null) browser.close();
      if (api != null) {
        if (Config.isRemote()) api.cleanUp();
        api.close();
      }
      if (playwright != null) playwright.close();
    } finally {
      if (servers != null) servers.stop();
    }
  }

  // Around the test method, not in @BeforeMethod / @AfterMethod: Allure would list the screenshot
  // and the video under "Tear down" instead of on the test.
  @Override
  public void run(IHookCallBack callBack, ITestResult result) {
    System.out.println("\n=== " + result.getMethod().getDescription() + " ===");
    openWindow();
    try {
      callBack.runTestMethod(result);
    } finally {
      System.out.println("[" + role + "] " + (result.getThrowable() == null ? "PASSED" : "FAILED"));
      closeWindow(result);
    }
  }

  private void openWindow() {
    context =
        browser.newContext(
            new Browser.NewContextOptions()
                .setBaseURL(Config.clientUrl())
                .setViewportSize(null)
                .setRecordVideoDir(VIDEOS)
                .setRecordVideoSize(1280, 720));
    steps = new Steps(context.newPage(), role);
    login = new LoginPage(steps);
    home = new HomePage(steps);
    sidebar = new Sidebar(steps);
    users = new UsersPage(steps);
    tickets = new TicketsPage(steps);
    ticket = new TicketPage(steps);
  }

  // Problems here are printed, not thrown: they must not hide why a test failed.
  private void closeWindow(ITestResult result) {
    Page page = steps.page();
    try {
      page.waitForTimeout(Config.endPauseMs());
      Allure.attachment(
          "Final page",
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
      String name = getClass().getSimpleName() + "-" + result.getMethod().getMethodName();
      Path video = VIDEOS.resolve(name + ".webm");
      Files.move(recorded, video, StandardCopyOption.REPLACE_EXISTING);
      try (InputStream in = Files.newInputStream(video)) {
        Allure.attachment(
            "Video", "video/webm", in, AttachmentOptions.withFileExtension(".webm"));
      }
    } catch (PlaywrightException | IOException error) {
      System.out.println("Could not save the video: " + error.getMessage());
    }
  }
}
