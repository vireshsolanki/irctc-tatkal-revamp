import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runtimeConfig } from "./support/config.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const compose = resolveComposeCommand();

function runDockerCompose(args, stdio = "inherit") {
  execFileSync(compose.command, [...compose.prefix, ...args], {
    cwd: repoRoot,
    stdio,
  });
}

function resolveComposeCommand() {
  try {
    execFileSync("docker", ["compose", "version"], {
      cwd: repoRoot,
      stdio: "ignore",
    });
    return { command: "docker", prefix: ["compose"] };
  } catch {
    return { command: "docker-compose", prefix: [] };
  }
}

async function waitFor(url, predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        const body = await response.json().catch(() => null);
        if (predicate(response, body)) {
          return;
        }
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw lastError ?? new Error(`timeout waiting for ${url}`);
}

if (process.env.E2E_SKIP_STACK_RESET !== "1") {
  runDockerCompose(["down", "-v"]);
  runDockerCompose(["up", "-d", "--build"]);
}

const config = runtimeConfig();
const healthURL = new URL("/healthz", config.apiBaseURL).toString();
await waitFor(healthURL, (_response, body) => Boolean(body?.ready), 120_000);
