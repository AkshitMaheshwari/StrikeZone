import { test, expect } from "@playwright/test";
test("Offline practice", async ({ page }) => {
  page.on("pageerror", (e) => console.log(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  await page.goto("/");
  await page.locator("h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.screenshot({ path: "tmp/menu.png" });
  await page.getByText("Practice mode", { exact: false }).first().click();
  await page.getByText("Target range").click();
  await page.getByText("Choose weapons").click();
  await page.locator(".slots button").nth(1).click();
  await page.getByText("Desert Eagle", { exact: true }).click();
  await page.locator("canvas.preview").waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "tmp/loadout.png" });
  await page.getByText("Start practice").click();
  await page.getByText("Enter arena").click({ timeout: 12000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "tmp/arena.png" });
  console.log(
    "Browser sample",
    await page.evaluate(async () => {
      const frames: number[] = [];
      let before = performance.now();
      while (performance.now() - before < 2200) {
        frames.push(await new Promise<number>((r) => requestAnimationFrame(r)));
      }
      const intervals = frames
        .slice(1)
        .map((v, i) => v - frames[i])
        .sort((a, b) => a - b);
      return {
        fps: Math.round(
          (1000 * (frames.length - 1)) / (frames.at(-1)! - frames[0]),
        ),
        p95ms: Math.round(intervals[Math.floor(intervals.length * 0.95)]),
        heapMiB: Math.round(
          (performance as any).memory.usedJSHeapSize / 1048576,
        ),
      };
    }),
  );
  await page.mouse.down();
  await page.waitForTimeout(1100);
  await page.mouse.up();
  await expect(page.locator(".health")).toContainText("1 KILLS", {
    timeout: 4000,
  });
  await page.keyboard.down("w");
  await page.waitForTimeout(700);
  await page.keyboard.up("w");
  await page.keyboard.press("2");
  await expect(page.locator(".ammo")).toContainText("Desert Eagle");
  await page.keyboard.press("Escape");
  await page.getByText("Leave practice").click();
});

test("Bot match with a chosen team size", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByText("Practice mode", { exact: false }).first().click();
  await page.locator('.options input[type="range"]').fill("3");
  await expect(page.locator("section")).toContainText(
    "you and 2 bot teammates",
  );
  await page.screenshot({ path: "tmp/setup.png" });
  await page.getByText("Choose weapons").click();
  await page.getByText("AK-47", { exact: true }).click();
  await page.getByText("Start match").click();
  await page.getByText("Enter arena").click({ timeout: 12000 });
  await expect(page.locator(".ammo")).toContainText("AK-47");
  await page.keyboard.down("w");
  await page.waitForTimeout(2500);
  await page.keyboard.up("w");
  // Bots fight without any help.
  await expect(page.locator(".feed div").first()).toBeVisible({
    timeout: 40000,
  });
  await page.screenshot({ path: "tmp/match.png" });
  await page.keyboard.down("Tab");
  await expect(page.locator(".scores tbody tr")).toHaveCount(6);
  await page.keyboard.up("Tab");
  await page.keyboard.press("Escape");
  await page.getByText("Leave practice").click();
  await expect(page.locator("h1")).toBeVisible();
  expect(errors).toEqual([]);
});

test("A door in the house opens with the use key", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Practice mode", { exact: false }).first().click();
  await page.getByText("Target range").click();
  await page.getByText("Hollow House").click();
  await page.screenshot({ path: "tmp/arenas.png" });
  await page.getByText("Choose weapons").click();
  await page.getByText("Start practice").click();
  await page.getByText("Enter arena").click({ timeout: 12000 });
  // Walk from the front lawn to the porch: right along the path, then in.
  await page.keyboard.down("w");
  await page.waitForTimeout(1650);
  await page.keyboard.up("w");
  await page.keyboard.down("a");
  await expect(page.locator(".hint")).toContainText("Open door", {
    timeout: 6000,
  });
  await page.keyboard.up("a");
  await page.screenshot({ path: "tmp/door.png" });
  await page.keyboard.press("e", { delay: 90 });
  await expect(page.locator(".hint")).toContainText("Close door");
});

test("Crouch toggles and rifles aim without a scope", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Practice mode", { exact: false }).first().click();
  await page.getByText("Target range").click();
  await page.getByText("Choose weapons").click();
  for (const [j, gun] of ["AK-47", "AUG", "M4A1"].entries()) {
    await page.getByText(gun, { exact: true }).last().click();
    await page.waitForTimeout(500);
    await page.locator(".preview").screenshot({ path: `tmp/rifle-${j}.png` });
  }
  await page.getByText("Start practice").click();
  await page.getByText("Enter arena").click({ timeout: 12000 });
  const status = page.locator(".status");
  await page.keyboard.press("c", { delay: 80 });
  await expect(status).toHaveText("Crouched");
  // Still crouched after letting go, while walking and firing.
  await page.keyboard.down("d");
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await page.keyboard.up("d");
  await expect(status).toHaveText("Crouched");
  await page.keyboard.press("c", { delay: 80 });
  await expect(status).toHaveText("");
  await page.mouse.down({ button: "right" });
  await page.waitForTimeout(800);
  await expect(page.locator(".scope")).toHaveCount(0);
  await expect(page.locator(".reticle")).toBeVisible();
  await page.screenshot({ path: "tmp/aim.png" });
  await page.mouse.up({ button: "right" });
});
