package com.ticketman.e2e.support;

import com.ticketman.e2e.tests.AdminTest;
import com.ticketman.e2e.tests.AdminUserManagementTests;
import com.ticketman.e2e.tests.AgentTest;
import com.ticketman.e2e.tests.AuthTests;
import com.ticketman.e2e.tests.DashboardTests;
import com.ticketman.e2e.tests.NotificationTests;
import com.ticketman.e2e.tests.ReplyAndAiTests;
import com.ticketman.e2e.tests.TicketDetailTests;
import com.ticketman.e2e.tests.TicketListTests;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.util.List;
import org.testng.IAnnotationTransformer;
import org.testng.annotations.ITestAnnotation;

/**
 * Runs every admin test first, then every agent test; within a role, class by class in the order
 * below, each class in its own priority order.
 *
 * <p>TestNG sorts by priority across all the classes of a {@code <test>}, so this rewrites each
 * priority to: role, then class, then the test's own priority.
 */
public final class RoleOrder implements IAnnotationTransformer {
  // Keep in sync with the order of the classes in testng.xml. A class missing here runs last.
  private static final List<Class<?>> CLASSES =
      List.of(
          AdminTest.class,
          AgentTest.class,
          AuthTests.class,
          AdminUserManagementTests.class,
          TicketListTests.class,
          TicketDetailTests.class,
          ReplyAndAiTests.class,
          NotificationTests.class,
          DashboardTests.class);

  private static final int PER_CLASS = 1_000;
  private static final int PER_ROLE = 100_000;

  @Override
  public void transform(
      ITestAnnotation annotation,
      Class testClass,
      Constructor testConstructor,
      Method testMethod) {
    if (testMethod == null) return;
    int classIndex = CLASSES.indexOf(testMethod.getDeclaringClass());
    if (classIndex < 0) classIndex = CLASSES.size();
    int roleIndex = Role.of(testMethod).ordinal();
    annotation.setPriority(
        roleIndex * PER_ROLE + classIndex * PER_CLASS + annotation.getPriority());
  }
}
