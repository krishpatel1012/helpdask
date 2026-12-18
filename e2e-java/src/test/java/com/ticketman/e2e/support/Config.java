package com.ticketman.e2e.support;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Properties;

/** Settings from config.properties and the server's test environment (server/.env.test). */
public final class Config {
  public record Account(String name, String email, String password) {}

  /** The repository root: Maven runs the tests in e2e-java/. */
  public static final Path ROOT = Path.of("..").toAbsolutePath().normalize();

  private static final Properties PROPERTIES = loadProperties();
  private static final Map<String, String> SERVER_ENV = loadServerEnv();

  public static final Account ADMIN =
      new Account("Admin", get("admin.email"), get("admin.password"));
  public static final Account AGENT =
      new Account(get("agent.name"), get("agent.email"), get("agent.password"));

  private Config() {}

  public static int slowMo() {
    return Integer.parseInt(get("slowMo"));
  }

  public static int endPauseMs() {
    return Integer.parseInt(get("endPauseMs"));
  }

  public static int clientPort() {
    return Integer.parseInt(get("clientPort"));
  }

  public static int serverPort() {
    return Integer.parseInt(serverEnv("PORT"));
  }

  public static String clientUrl() {
    return "http://localhost:" + clientPort();
  }

  public static String serverUrl() {
    return "http://localhost:" + serverPort();
  }

  public static Map<String, String> serverEnv() {
    return SERVER_ENV;
  }

  public static String serverEnv(String key) {
    String value = SERVER_ENV.get(key);
    if (value == null || value.isBlank()) {
      throw new IllegalStateException("Set " + key + " in server/.env.test");
    }
    return value;
  }

  private static String get(String key) {
    String value = PROPERTIES.getProperty(key);
    if (value == null || value.isBlank()) {
      throw new IllegalStateException("Set " + key + " in config.properties");
    }
    return value.trim();
  }

  private static Properties loadProperties() {
    Properties properties = new Properties();
    try (InputStream in = Config.class.getResourceAsStream("/config.properties")) {
      if (in == null) throw new IllegalStateException("config.properties is missing");
      properties.load(in);
      return properties;
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }

  // KEY=value lines, with optional quotes around the value.
  private static Map<String, String> loadServerEnv() {
    Path file = ROOT.resolve("server/.env.test");
    if (!Files.exists(file)) {
      throw new IllegalStateException(
          "Cannot read server/.env.test. Copy server/.env.test.example to create it.");
    }
    Map<String, String> env = new LinkedHashMap<>();
    try {
      for (String raw : Files.readAllLines(file)) {
        String line = raw.trim();
        int equals = line.indexOf('=');
        if (line.startsWith("#") || equals < 1) continue;
        String value = line.substring(equals + 1).trim();
        if (value.startsWith("\"") || value.startsWith("'")) {
          int end = value.indexOf(value.charAt(0), 1);
          if (end > 0) value = value.substring(1, end);
        } else {
          value = value.replaceFirst("\\s+#.*$", "");
        }
        env.put(line.substring(0, equals).trim(), value);
      }
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
    return env;
  }
}
