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

test("a meteor travels down the live sky and fades out", async ({ page }) => {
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
      let pixels = 0, height = 0;
      for (let side = 0; side < present.length; side++) {
        const base = await green(clearSky[side]);
        const shot = await green(present[side]);
        // Isolated scintillating stars and suspended particles stay visible
        // after the meteor. Count the elongated streak instead of spot changes.
        for (let y = 0; y < canvas.height; y++) {
          let run = 0;
          for (let x = 0; x <= canvas.width; x++) {
            const offset = 4 * (y * canvas.width + x) + 1;
            if (x < canvas.width && shot[offset] - base[offset] >= 46) {
              run++;
              continue;
            }
            if (run >= 8) {
              height += y * run;
              pixels += run;
            }
            run = 0;
          }
        }
      }
      return { pixels, y: pixels ? height / pixels : 0 };
    }, { clearSky, present });
  };

  let early = { pixels: 0, y: 0 };
  await expect.poll(async () => {
    early = await streak(3.99);
    return early.pixels;
  }).toBeGreaterThan(25);
  await expect.poll(async () => (await streak(4.46)).y).toBeGreaterThan(early.y + 13);
  await expect.poll(async () => (await streak(5.7)).pixels).toBeLessThan(10);
});
