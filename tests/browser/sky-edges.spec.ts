import { expect, test, type Page } from "@playwright/test";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

// Check the final composited pixels. Root gutter clipping and rounding of a
// scaled layer can both leave a seam even if its DOM rectangle looks correct.
async function checkSky(page: Page, touch: boolean) {
  const start = new Date("2025-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(+start + 5000));
  await page.goto("/service/");
  await page.evaluate(() => document.fonts.ready);
  // Keep classic desktop scrollbars enabled, but omit the temporary mobile
  // scroll indicator drawn over the pixels we sample at the right edge.
  await page.addStyleTag({ content: `
    .academic-module-content, .masthead--glass { visibility: hidden }
    html[data-touch-sky] { scrollbar-width: none }
  ` });
  await expect.poll(async () => {
    await page.clock.runFor(200);
    return page.evaluate(() => !!document.querySelector("html:is([data-touch-sky],[data-rendering]):not([data-module-reveal])"));
  }, { timeout: 12000, intervals: [40, 80] }).toBe(true);
  await page.clock.runFor(600);
  for (const [duration, theme] of [[460, "night"], [500, "day"]] as const) {
    await page.locator(".switch").evaluate((button: HTMLButtonElement) => button.click());
    await page.clock.runFor(duration / 2);
    await expect(page.locator("html")).toHaveAttribute("data-twilight", "");
    const png = await page.screenshot();
    const { edge, vertical, lateral } = await page.evaluate(async image => {
      const frame = new Image();
      frame.src = "data:image/png;base64," + image;
      await frame.decode();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const w = ctx.canvas.width = frame.naturalWidth, h = ctx.canvas.height = frame.naturalHeight;
      ctx.drawImage(frame, 0, 0);
      const rgb = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data;
      const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) =>
        Math.max(...a.slice(0, 3).map((v, i) => Math.abs(v - b[i])));
      const rows = [.1, .3, .5, .7, .9].map(y => Math.floor(y * h));
      return {
        edge: Math.max(...rows.map(y => diff(rgb(w - 1, y), rgb(w - 24, y))),
          diff(rgb(32, h - 1), rgb(32, h - 6))),
        vertical: rgb(w / 2, rows[4])[0] - rgb(w / 2, rows[0])[0],
        lateral: Math.max(...rows.map(y => diff(rgb(24, y), rgb(w - 24, y)))),
      };
    }, png.toString("base64"));
    expect(edge).toBeLessThan(16);
    expect(vertical).toBeGreaterThan(30);
    // Desktop retains asymmetric cloud lighting. Touch uses a vertical ramp.
    if (touch) expect(lateral).toBeLessThan(5);
    await page.clock.runFor(duration);
    await expect(page.locator("html")).toHaveAttribute("data-academic-theme", theme);
    await expect(page.locator("[data-twilight], [data-elevation]")).toHaveCount(0);
  }
}

test.describe("desktop with native scrollbars", () => {
  test("portrait twilight reaches the right edge without moving the reading column", async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 1920 });
    await checkSky(page, false);
    const positions = await page.evaluate(() => ["", "200vh", ""].map(height => {
      document.querySelector("main")!.style.minHeight = height;
      return ["#sky", "nav", "main"].map(selector => {
        const box = document.querySelector(selector)!.getBoundingClientRect();
        return [box.left, box.right];
      });
    }));
    expect(positions[1]).toEqual(positions[0]);
    expect(positions[2]).toEqual(positions[0]);
  });
});

test.describe("touch twilight", () => {
  test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  for (const [width, height] of [[393, 852], [852, 393]]) {
    test(`vertical light covers odd-sized edges at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await checkSky(page, true);
    });
  }
});
