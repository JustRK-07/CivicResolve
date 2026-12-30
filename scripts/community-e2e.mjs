// Run after npm run build -w desktop. The API only uses disposable test data.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = spawn(
  ".venv/bin/python",
  [
    "-u",
    "-c",
    `
import conftest
import asyncio, socket, uvicorn
from fastapi.staticfiles import StaticFiles
from test_api import AsyncClient, ASGITransport, app, engine, Base, activate
from test_community import repaired, image
async def seed():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await activate(seed=True)
    async with AsyncClient(transport=ASGITransport(app=app),base_url="http://test/api/v1/") as client:
        await repaired(client)
    await engine.dispose()
asyncio.run(seed())
app.mount("/app",StaticFiles(directory="apps/desktop/dist",html=True))
sock=socket.socket()
sock.bind(("127.0.0.1",0))
print("PORT",sock.getsockname()[1],image())
uvicorn.run(app,fd=sock.fileno(),log_level="error")
`,
  ],
  {
    env: { ...process.env, PYTHONPATH: ".:tests" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser;
try {
  const lines = createInterface({ input: server.stdout });
  let port, photo;
  for await (const line of lines) {
    if (line.startsWith("PORT ")) {
      [, port, photo] = line.split(" ");
      break;
    }
  }
  assert(port);
  await mkdir(".cache", { recursive: true });
  browser = await chromium.launch();
  async function login(account, width = 1100) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(10000);
    await page.goto("http://127.0.0.1:" + port + "/app/");
    await page.locator("form input").first().fill(account);
    await page.fill("input[type=password]", "test");
    await page.locator("form button.primary").click();
    await page.waitForSelector("header");
    return page;
  }
  const button = (ctx, name) => ctx.getByRole("button", { name, exact: true });
  const citizen = await login("second");
  await button(citizen, "Check completed work").click();
  const panel = citizen.locator("dialog[open]");
  await button(panel, "Report a problem with this repair").click();
  await panel
    .locator("textarea")
    .fill("Valve still leaking after repair under the bridge");
  await panel.locator("input[type=file]").setInputFiles({
    buffer: Buffer.from(photo, "base64"),
    name: "proof.png",
    mimeType: "image/png",
  });
  assert(await button(panel, "Submit for verification").isDisabled());
  await panel.getByRole("checkbox").check();
  await button(panel, "Submit for verification").click();
  await panel.getByText("Submitted for review", { exact: false }).waitFor();
  await citizen.screenshot({ path: ".cache/community-report.png" });
  const reviewer = await login("supervisor");
  await reviewer
    .locator(".officerRail")
    .getByRole("button", { name: "Insights" })
    .click();
  await button(reviewer, "Verify repair reports").click();
  const review = reviewer.locator("dialog[open]");
  await button(review, "Verify repair reports").click();
  await review.getByText("Valve still leaking", { exact: false }).waitFor();
  assert(await button(review, "Confirm defect and reopen").isDisabled());
  await review.getByRole("checkbox").check();
  await button(review, "Confirm defect and reopen").click();
  await review.getByText("Verified · Case reopened").waitFor();
  await button(panel, "Refresh").click();
  await button(panel, "Join local ranking").click();
  await button(panel, "Leave local ranking").waitFor();
  const leader = await login("central_leader", 390);
  await button(leader, "Record local recognition").click();
  await leader
    .getByText("Local recognition recorded", { exact: false })
    .first()
    .waitFor();
  assert.equal(
    await leader.getByText("Valve still leaking", { exact: false }).count(),
    0,
  );
  await leader.screenshot({ path: ".cache/community-leader.png" });
  await button(panel, "Refresh").click();
  await panel
    .getByText("Local recognition recorded", { exact: false })
    .waitFor();
  await panel.getByText("Points · 20").waitFor();
  await citizen.screenshot({ path: ".cache/community-award.png" });
  console.log(
    "Citizen check, supervisor verification, points and local recognition passed.",
  );
} finally {
  server.kill();
  await browser?.close();
}
