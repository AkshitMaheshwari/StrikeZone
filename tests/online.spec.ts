import { test, expect } from "@playwright/test";
test("two browser contexts share a private match", async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL });
  for (const p of [a, b]) {
    p.on("pageerror", (e) => console.error(e));
    await p.goto("/");
    await p.locator("#name").fill(p === a ? "Falcon" : "Pilot");
  }
  await a.getByText("Create room", { exact: true }).click();
  await a.locator("form button").click();
  const code = await a.locator(".code").innerText({ timeout: 10000 });
  await b.getByText("Join room", { exact: true }).click();
  await b.getByPlaceholder("ABC123").fill(code);
  await b.locator("form button").click();
  await expect(a.locator(".row")).toHaveCount(2);
  await b.getByText("Ready", { exact: true }).click();
  await expect(a.locator(".row").last()).toContainText("Ready");
  await a.screenshot({ path: "tmp/lobby.png" });
  await a.getByText("Start match").click();
  await Promise.all(
    [a, b].map((p) => p.getByText("Enter arena").waitFor({ timeout: 20000 })),
  );
  await b.getByText("Enter arena").click();
  await b.keyboard.down("w");
  await b.waitForTimeout(900);
  await b.keyboard.up("w");
  await expect(b.locator(".ammo")).toContainText("30");
  await b.mouse.down();
  await b.waitForTimeout(600);
  await b.mouse.up();
  await expect(b.locator(".ammo")).not.toContainText("30 ");
  await a.getByText("Leave room").click();
  await expect(b.locator(".scores")).toContainText("opponent left", {
    timeout: 8000,
  });
  await b.getByText("Return to lobby").click();
  await expect(b.getByText("Start match")).toBeVisible();
  await a.close();
  await b.close();
});
