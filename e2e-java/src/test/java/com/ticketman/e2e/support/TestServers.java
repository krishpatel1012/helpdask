package com.ticketman.e2e.support;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Empties and seeds the test database, then runs the API and the client for the tests. Does the
 * same as `webServer` in playwright.config.ts: keep in sync. Only here the AI is switched off too.
 */
public final class TestServers {
  private static final Path LOGS = Path.of("target", "server-logs");
  private static final Duration START_TIMEOUT = Duration.ofSeconds(60);
  // Vite listens on IPv6 only, and Java would only try the first address of "localhost".
  private static final List<String> LOCALHOST = List.of("[::1]", "127.0.0.1");

  private final List<Process> running = new ArrayList<>();

  public void start() throws IOException, InterruptedException {
    // A server that is already running could be using the development database.
    requireFreePort(Config.serverPort());
    requireFreePort(Config.clientPort());
    Files.createDirectories(LOGS);
    Runtime.getRuntime().addShutdownHook(new Thread(this::stop));

    log("Emptying and seeding the test database...");
    runToEnd("reset", "bun", "src/reset-test-db.ts");
    runToEnd("seed", "bun", "src/seed.ts");

    log("Starting the server and the client...");
    Process server = launch("server", "server", serverEnv(), "bun", "src/index.ts");
    Process client =
        launch(
            "client",
            "client",
            Map.of("API_URL", Config.serverUrl(), "NODE_ENV", "development"),
            "bun",
            "--bun",
            "vite",
            "--port",
            String.valueOf(Config.clientPort()));
    waitFor("server", server, Config.serverPort(), "/api/health");
    waitFor("client", client, Config.clientPort(), "/");
  }

  public synchronized void stop() {
    for (Process process : running) {
      List<ProcessHandle> children = process.descendants().toList();
      process.destroyForcibly();
      children.forEach(ProcessHandle::destroyForcibly);
    }
    running.clear();
  }

  private static Map<String, String> serverEnv() {
    Map<String, String> env = new HashMap<>(Config.serverEnv());
    env.put("NODE_ENV", "development");
    // server/.env may turn it on, which would hide new tickets and call the real AI.
    env.put("AUTO_RESOLVE", "off");
    // Bun also loads server/.env: its key would let the server classify every new ticket with the
    // real AI. Blank, not left out, so that it wins over the file.
    env.put("GROQ_API_KEY", "");
    // The seeded admin is the one the tests sign in as.
    env.put("SEED_ADMIN_EMAIL", Config.ADMIN.email());
    env.put("SEED_ADMIN_PASSWORD", Config.ADMIN.password());
    return env;
  }

  private void runToEnd(String name, String... command) throws IOException, InterruptedException {
    Process process = launch(name, "server", serverEnv(), command);
    if (!process.waitFor(2, TimeUnit.MINUTES)) {
      throw new IllegalStateException(name + " did not finish. " + logHint(name));
    }
    if (process.exitValue() != 0) {
      throw new IllegalStateException(name + " failed. " + logHint(name));
    }
  }

  private synchronized Process launch(
      String name, String folder, Map<String, String> env, String... command) throws IOException {
    ProcessBuilder builder =
        new ProcessBuilder(command)
            .directory(Config.ROOT.resolve(folder).toFile())
            .redirectErrorStream(true)
            .redirectOutput(LOGS.resolve(name + ".log").toAbsolutePath().toFile());
    builder.environment().putAll(env);
    Process process = builder.start();
    running.add(process);
    return process;
  }

  private static void waitFor(String name, Process process, int port, String path)
      throws InterruptedException {
    // Vite never answers the HTTP/2 upgrade that Java asks for by default.
    HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
    long deadline = System.nanoTime() + START_TIMEOUT.toNanos();
    while (System.nanoTime() < deadline) {
      if (!process.isAlive()) {
        throw new IllegalStateException(
            "The "
                + name
                + " stopped while starting (is `bun run dev` running? Stop it first). "
                + logHint(name));
      }
      for (String host : LOCALHOST) {
        URI url = URI.create("http://" + host + ":" + port + path);
        HttpRequest request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(5)).build();
        try {
          if (http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode() == 200) {
            return;
          }
        } catch (IOException notReadyYet) {
          // Try again.
        }
      }
      Thread.sleep(300);
    }
    throw new IllegalStateException("The " + name + " did not start in time. " + logHint(name));
  }

  private static void requireFreePort(int port) throws IOException {
    for (String host : LOCALHOST) {
      try (Socket socket = new Socket()) {
        socket.connect(new InetSocketAddress(InetAddress.getByName(host), port), 500);
      } catch (IOException free) {
        continue;
      }
      throw new IllegalStateException(
          "Port " + port + " is in use. Stop the program that uses it, then run the tests again.");
    }
  }

  private static String logHint(String name) {
    return "See " + LOGS.resolve(name + ".log").toAbsolutePath();
  }

  private static void log(String message) {
    System.out.println("[SETUP] " + message);
  }
}
