import { test, expect, type Page } from "@playwright/test";

async function freezeWeather(page: Page, initialTime: number) {
  await page.addInitScript((initialTime) => {
    // Hold only the environmental clocks. Camera, pointer handling,
    // the browser scheduler and real WebGL draws run as in the live page.
    const gl = WebGL2RenderingContext.prototype;
    const clocks = new WeakSet<WebGLUniformLocation>();
    const locate = gl.getUniformLocation;
    const setFloat = gl.uniform1f;
    let time = initialTime;
    document.addEventListener("test:set-weather", (event) => {
      time = (event as CustomEvent<number>).detail;
    });
    gl.getUniformLocation = function (program, name) {
      const location = locate.call(this, program, name);
      if (location && ["phase", "opticsTime"].includes(name)) clocks.add(location);
      return location;
    };
    gl.uniform1f = function (location, value) {
      setFloat.call(this, location, location && clocks.has(location) ? time : value);
    };
  }, initialTime);
}

function seekWeather(page: Page, time: number) {
  return page.evaluate((detail) =>
    document.dispatchEvent(new CustomEvent("test:set-weather", { detail })), time);
}

async function enterNight(page: Page) {
  await page.locator(".switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await page.waitForFunction(() =>
    !document.documentElement.style.getPropertyValue("--glass-night")
  );
}

test("the resting sky recovers its cadence after a slow theme change", async ({ page }) => {
  // Freeze before navigation. Pausing a running clock as the driver wakes
  // can deliver an older RAF timestamp after the first controlled frame.
  const start = new Date("2025-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 5000));
  await page.goto("/service/");
  await expect.poll(async () => {
    await page.clock.runFor(200);
    return page.evaluate(() => document.documentElement.hasAttribute("data-rendering"));
  }, { intervals: [20, 40, 60], timeout: 12000 }).toBe(true);
  await page.clock.runFor(640);
  const toggle = () => page.locator(".switch").evaluate((button: HTMLButtonElement) => button.click());
  const frames = () => page.evaluate(() =>
    (window as typeof window & { visualEngine: { frames: number } }).visualEngine.frames);
  const restingNight = async () => {
    await page.clock.runFor(200);
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-academic-theme", "night");
    await expect(root).not.toHaveAttribute("data-twilight");
    const start = await frames();
    await page.clock.runFor(800);
    return (await frames()) - start;
  };
  await toggle();
  await page.clock.runFor(1200);
  const normal = await restingNight();
  expect(normal).toBeGreaterThan(0);
  await toggle();
  await page.clock.runFor(1200);
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "day");
  await toggle();
  // Each jump offers just one late presentation. Compare the same sky
  // and quality tier on both sides, independent of the host's GPU speed.
  for (let i = 0; i < 18; i++) await page.clock.fastForward(96);
  expect(await restingNight()).toBeGreaterThanOrEqual(normal - 1);
});

for (const theme of ["day", "night"]) {
  const scene = theme === "day" ? "daytime paper light" : "night sky";
  test(scene + " moves with time and stays independent of the pointer", async ({ page }) => {
    await freezeWeather(page, 5);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto("/service/");
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    if (theme === "night") await enterNight(page);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#sky")).not.toHaveAttribute("data-sky-start");
    // Chrome can round the endpoints of link underlines differently even
    // with a stationary pointer. Expose the entire sky without changing
    // the article's layout (used by the shader) or pointer hit testing.
    await page.addStyleTag({ content: ".academic-module-content { opacity: 0; }" });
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
    await seekWeather(page, 23);
    await expect.poll(changedPixels).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

test("twinkling stars never develop a descending streak", async ({ page }) => {
  await freezeWeather(page, 3.04);
  await page.goto("/service/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await enterNight(page);

  // Capture the upper margins, away from navigation and the page title.
  const frame = async () => {
    const clips = [];
    for (const x of [0, 1140]) {
      const shot = await page.screenshot({ clip: { x, y: 77, width: 285, height: 180 } });
      clips.push(shot.toString("base64"));
    }
    return clips;
  };
  const clearSky = await frame();
  const streak = async (time: number) => {
    await seekWeather(page, time);
    const present = await frame();
    return page.evaluate(async ({ clearSky, present }) => {
      const canvas = new OffscreenCanvas(285, 180);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const green = async (png: string) => {
        const image = new Image();
        image.src = "data:image/png;base64," + png;
        await image.decode();
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      let pixels = 0;
      for (let side = 0; side < present.length; side++) {
        const base = await green(clearSky[side]);
        const shot = await green(present[side]);
        // Disregard isolated stars and measure only long, bright streaks.
        for (let y = 0; y < canvas.height; y++) {
          let run = 0;
          for (let x = 0; x <= canvas.width; x++) {
            const offset = 4 * (y * canvas.width + x) + 1;
            if (x < canvas.width && shot[offset] - base[offset] >= 46) {
              run++;
              continue;
            }
            if (run >= 8) {
              pixels += run;
            }
            run = 0;
          }
        }
      }
      return pixels;
    }, { clearSky, present });
  };

  for (const time of [3.99, 4.46, 5.7]) expect(await streak(time)).toBeLessThan(10);
});
