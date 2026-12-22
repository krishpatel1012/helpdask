package com.ticketman.e2e.support;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.assertions.PlaywrightAssertions;
import com.ticketman.e2e.pages.DeletedTicketsPage;
import com.ticketman.e2e.pages.HomePage;
import com.ticketman.e2e.pages.LoginPage;
import com.ticketman.e2e.pages.Sidebar;
import com.ticketman.e2e.pages.TicketPage;
import com.ticketman.e2e.pages.TicketsPage;
import com.ticketman.e2e.pages.UsersPage;
import com.ticketman.e2e.support.Config.Account;
import io.qameta.allure.Allure;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.testng.IHookCallBack;
import org.testng.IHookable;
import org.testng.ITestResult;
import org.testng.annotations.AfterSuite;
import org.testng.annotations.BeforeSuite;

/**
 * Starts everything once per run. All tests run one after the other in the same tab of one
 * maximized window that stays open for the whole run; each test signs out at the end, and has its
 * own video in the report.
 *
 * <p>A test runs as the role named by @Owner("admin") or @Owner("agent") on its method or class.
 */
public abstract class BaseTest implements IHookable {
  // Static: TestNG runs the suite methods on one test object only.
  private static TestServers servers;
  private static Playwright playwright;
  private static Browser browser;
  // Stays open for the whole run, with one tab: each test signs out at the end.
  private static Window mainWindow;
  protected static Api api;

  // Second windows, opened by tests with two people; closed at the end of their test.
  private final List<Window> windows = new ArrayList<>();
  // File name of the running test's videos, without the role.
  private String videoName;

  /** Who the running test signs in as. */
  protected Role role;

  // The test's own window; openWindow opens another one.
  protected Steps steps;
  protected LoginPage login;
  protected HomePage home;
  protected Sidebar sidebar;
  protected UsersPage users;
  protected TicketsPage tickets;
  protected TicketPage ticket;
  protected DeletedTicketsPage deletedTickets;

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
    // Signing in takes 3 to 8 seconds on the live site, sometimes more.
    PlaywrightAssertions.setDefaultAssertionTimeout(Config.isRemote() ? 30_000 : 10_000);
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
    mainWindow = new Window(browser, Role.ADMIN);
  }

  @AfterSuite(alwaysRun = true)
  public void stopAll() {
    try {
      if (mainWindow != null) mainWindow.dispose();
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
    role = Role.of(result.getMethod().getConstructorOrMethod().getMethod());
    videoName = getClass().getSimpleName() + "-" + result.getMethod().getMethodName();
    mainWindow.startTest(role, videoName);
    Window window = mainWindow;
    steps = window.steps;
    login = window.login;
    home = window.home;
    sidebar = window.sidebar;
    users = window.users;
    tickets = window.tickets;
    ticket = window.ticket;
    deletedTickets = window.deletedTickets;
    try {
      callBack.runTestMethod(result);
    } finally {
      System.out.println("[" + role + "] " + (result.getThrowable() == null ? "PASSED" : "FAILED"));
      mainWindow.finishTest();
      closeWindows();
      // Open tickets would fill the admin's queue and counts in the tests that follow.
      api.deleteTickets();
    }
  }

  /** Opens one more window with its own session, for a test with two people. */
  protected Window openWindow(Role role) {
    Window window = new Window(browser, role);
    windows.add(window);
    window.startVideo(videoName);
    return window;
  }

  /** The admin, or a new agent: without tickets or notifications of other tests. */
  protected Account newAccount(Role role) {
    return role == Role.ADMIN ? Config.ADMIN : api.createAgent();
  }

  /** Signs in as `newAccount` of this role. */
  protected Account signInAs(Role role) {
    Account account = newAccount(role);
    login.signInAs(account);
    return account;
  }

  private void closeWindows() {
    for (Window window : windows) window.close(window.label());
    windows.clear();
  }
}
