package com.ticketman.e2e.support;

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
}
