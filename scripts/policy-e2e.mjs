// Run after npm run build -w desktop. All writes use a temporary, seeded database.
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".cache", { recursive: true });
const folder = mkdtempSync(resolve(".cache", "policy-lab-"));
const env = {
  ...process.env,
  MODE: "development",
  POLICY_LAB: "1",
  PYTHON_DOTENV_DISABLED: "1",
  TWILIO_ACCOUNT_SID: "",
  TWILIO_AUTH_TOKEN: "",
  SMS_ALERTS_ENABLED: "0",
  SMTP_HOST: "",
  DEPT_WEBHOOK_URL: "",
  NOTIFY_WEBHOOK_URL: "",
  DATABASE_URL: "sqlite+aiosqlite:///" + folder + "/api.db",
  JWT_KEY: randomUUID(),
  VAULT_KEY: randomBytes(32).toString("base64url"),
  DEMO_PASSWORD: randomUUID(),
  LANGFUSE_PUBLIC_KEY: "",
  LANGFUSE_SECRET_KEY: "",
  LANGFUSE_HOST: "",
  LANGFUSE_BASE_URL: "",
  SARVAM_API_KEY: "",
  CMD_API_KEY: "",
  GEMINI_API_KEY: "",
  NEWS_FEED_ENABLED: "0",
  SITE_INBOX: folder + "/site.db",
  MODEL_VERSION: "",
  E5_PATH: "",
  E5_VERSION: "",
  VISION_PROVIDER: "off",
  OPENBLAS_NUM_THREADS: "1",
  PORT: "0",
};
for (const args of [
  ["alembic", "upgrade", "head"],
  ["python", "-m", "services.api.app.importer", "Datasets", "--seed"],
]) {
  execFileSync("uv", ["run", ...args], { env, stdio: "inherit" });
}
const services = [];
async function start(command, args) {
  const child = spawn(command, args, {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  services.push(child);
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error("Startup timeout")), 30000);
    const ready = (chunk) => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url) {
        clearTimeout(timer);
        ok(url);
      }
    };
    child.stdout.on("data", ready);
    child.stderr.on("data", ready);
    child.stderr.on("data", (chunk) => {
      if (process.env.CIVIC_TEST_DEBUG) process.stderr.write(chunk);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      fail(Error("Exited " + code));
    });
  });
}
let browser;
try {
  const api = await start("uv", [
    "run",
    "uvicorn",
    "services.api.app.main:app",
    "--port",
    "0",
    "--no-access-log",
  ]);
  env.SITE_API_PORT = new URL(api).port;
  const site = await start(process.execPath, ["apps/site/server.mjs"]);
  browser = await chromium.launch();
  const errors = [];
  async function login(account, width = 1440) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      recordVideo: { dir: ".cache/proof", size: { width: 1280, height: 800 } },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) errors.push(res.url() + " " + res.status());
    });
    await page.goto(site + "/app/");
    await page.locator("form input").first().fill(account);
    await page.locator("input[type=password]").fill(env.DEMO_PASSWORD);
    await page.locator("form button.primary").click();
    await page
      .locator(account === "citizen" ? "#composer" : ".officerShell")
      .waitFor();
    return page;
  }
  const admin = await login("admin");
  let token = "";
  async function call(path, data, method = data ? "POST" : "GET") {
    const res = await fetch(api + "/api/v1/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
    });
    assert.ok(res.ok, path + " " + res.status);
    return res.json();
  }
  token = (
    await call("auth", { account: "citizen", password: env.DEMO_PASSWORD })
  ).token;
  for (const [category, description] of [
    ["C001", "Pothole near the market"],
    ["C003", "Burst water pipeline"],
  ]) {
    const id = (await call("intake/sessions", {})).chat;
    const path = "intake/sessions/" + id + "/";
    await call(
      path + "draft",
      {
        category,
        zone: "Nanded",
        description,
        version: 0,
        urgency: "normal",
        affected: 5,
      },
      "PUT",
    );
    await call(path + "confirm", {
      operation: randomUUID(),
      confirm: true,
      version: 1,
    });
  }
  await admin.getByRole("button", { name: "Policy & fieldwork" }).click();
  const lab = admin.locator(".lab");
  const click = async (name) =>
    lab.getByRole("button", { name, exact: true }).click();
  for (const v of ["V2", "V3", "V4"]) {
    if (v === "V3") {
      await lab.locator("summary").click();
      for (const name of [
        "duplicate id",
        "unknown department",
        "unknown field",
        "unsafe closure",
      ]) {
        await click(name);
        await lab
          .locator("[role=status]")
          .filter({ hasText: "grievance_category_master" })
          .waitFor();
        await lab.getByText("HACKFUSION · V2").waitFor();
      }
      await lab.locator("summary").click();
    }
    await click(v);
    await click("Preview");
    await lab.getByText("Activate " + v).waitFor();
    await admin.screenshot({ path: ".cache/proof/" + v + ".png" });
    await click("Activate " + v);
    await lab.getByText("HACKFUSION · " + v).waitFor();
  }
  await click("Water leak + grant admin");
  await lab.getByText(/Blocked · grant admin/).waitFor();
  await admin.screenshot({ path: ".cache/proof/guard.png" });
  await lab.getByText("Linked work", { exact: false }).scrollIntoViewIfNeeded();
  await admin.screenshot({ path: ".cache/proof/work.png" });
  const citizen = await login("citizen");
  await citizen
    .locator("#composer")
    .fill("Pothole in Nanded affecting 5 people");
  await citizen.locator("#composer").press("Enter");
  await citizen.getByText("Filing for someone else?").first().click();
  await citizen.getByText("They asked me to report this").first().click();
  await citizen.screenshot({ path: ".cache/proof/assisted.png" });
  await admin.setViewportSize({ width: 390, height: 844 });
  assert(
    await admin.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  await admin.screenshot({ path: ".cache/proof/phone.png" });
  assert.deepEqual(errors, []);
  await citizen.close();
  await admin.close();
  console.log(
    "PASS policy snapshots, guard, tasks, assisted intake and narrow web",
  );
} finally {
  await browser?.close();
  for (const service of services) service.kill();
}
