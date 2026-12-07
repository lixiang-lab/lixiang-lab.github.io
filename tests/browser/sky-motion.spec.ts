import { test, expect } from "@playwright/test";

for (const theme of ["day", "night"]) {
  const scene = theme === "day" ? "daytime paper light" : "night sky";
  test(scene + " moves with time and stays independent of the pointer", async ({ page }) => {
    await page.addInitScript(() => {
      // Hold only the environmental clocks. Camera, pointer handling,
      // the browser scheduler and real WebGL draws run as in the live page.
      const gl = WebGL2RenderingContext.prototype;
      const clocks = new WeakSet<WebGLUniformLocation>();
      const refinement = new WeakSet<WebGLUniformLocation>();
      const locate = gl.getUniformLocation;
      const setFloat = gl.uniform1f;
      let time = 5;
      document.addEventListener("test:advance-weather", () => {
        time += 18;
      });
      gl.getUniformLocation = function (program, name) {
        const location = locate.call(this, program, name);
        if (location && ["phase", "opticsTime"].includes(name))
          clocks.add(location);
        if (location && name === "detailMix") refinement.add(location);
        return location;
      };
      gl.uniform1f = function (location, value) {
        setFloat.call(
          this,
          location,
          location && clocks.has(location) ? time : value,
        );
        if (location && refinement.has(location) && value === 1)
          document.documentElement.dataset.testSkyDetail = "ready";
      };
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto("/service/");
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    if (theme === "night") {
      await page.locator(".switch").click();
      await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
      await page.waitForFunction(() =>
        !document.documentElement.style.getPropertyValue("--glass-night")
      );
      // Wait for the asynchronously decoded texture to finish crossfading.
      await expect(page.locator("html")).toHaveAttribute("data-test-sky-detail", "ready", {
        timeout: 20_000,
      });
    }
    await page.waitForLoadState("networkidle");
    const frame = () =>
      page.screenshot({ clip: { x: 0, y: 110, width: 1400, height: 650 } });
    await page.mouse.move(80, 490);
    await page.waitForTimeout(650);
    const first = (await frame()).toString("base64");
    const changedPixels = async () => {
      const current = (await frame()).toString("base64");
      if (current === first) return 0;
      return page.evaluate(async ([before, after]) => {
        const readPixels = async (png: string) => {
          const image = new Image();
          image.src = "data:image/png;base64," + png;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, image.width, image.height).data;
        };
        const [a, b] = await Promise.all([readPixels(before), readPixels(after)]);
        let count = 0;
        // A stationary GPU frame can round an 8-bit channel one level differently.
        for (let i = 0; i < a.length; i += 4) {
          const red = Math.abs(a[i] - b[i]);
          const green = Math.abs(a[i + 1] - b[i + 1]);
          const blue = Math.abs(a[i + 2] - b[i + 2]);
          if (Math.max(red, green, blue) > 1) count++;
        }
        return count;
      }, [first, current]);
    };
    for (const [x, y] of [
      [1320, 210],
      [800, 35],
    ]) {
      await page.mouse.move(x, y, { steps: 12 });
      await page.waitForTimeout(550);
      expect(await changedPixels()).toBe(0);
    }
    await page.evaluate(() =>
      document.dispatchEvent(new Event("test:advance-weather")),
    );
    await expect.poll(changedPixels).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}
