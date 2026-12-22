package com.ticketman.e2e.support;

import io.qameta.allure.Owner;
import java.lang.reflect.Method;
import java.util.Locale;

/** Who uses a window: shown before each of its steps in the console, e.g. [ADMIN]. */
public enum Role {
  ADMIN,
  AGENT;

  /** The value of Allure's @Owner: admin or agent. */
  public String owner() {
    return name().toLowerCase(Locale.ROOT);
  }

  public static Role fromOwner(String owner) {
    return valueOf(owner.toUpperCase(Locale.ROOT));
  }

  /** The role a test runs as: @Owner("admin") or @Owner("agent") on its method, else its class. */
  public static Role of(Method method) {
    Owner owner = method.getAnnotation(Owner.class);
    if (owner == null) owner = method.getDeclaringClass().getAnnotation(Owner.class);
    if (owner == null) {
      throw new IllegalStateException(method + " needs @Owner(\"admin\") or @Owner(\"agent\").");
    }
    return fromOwner(owner.value());
  }
}
