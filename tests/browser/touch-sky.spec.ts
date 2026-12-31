import { expect, test } from "@playwright/test";

test("a late touch frame cannot skip the dusk or dawn ink handoff", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  try {
    const start = new Date("2025-01-01T00:00:00Z");
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 5000));
    await page.goto("/service/");
    await expect(page.locator("html")).toHaveAttribute("data-touch-sky", "");
    for (const end of ["night", "day"]) {
      let previous = end === "night" ? 0 : 100;
      await page.locator(".switch").evaluate((button: HTMLButtonElement) => button.click());
      for (let i = 0; i < 20; i++) {
        // Advance to just one presentation opportunity after a long task.
        await page.clock.fastForward(80);
        const { level, moving } = await page.evaluate(() => {
          const root = document.documentElement;
          const inline = root.style.getPropertyValue("--glass-night");
          return {
            level: inline ? parseFloat(inline) : root.dataset.academicTheme === "night" ? 100 : 0,
            moving: root.hasAttribute("data-twilight"),
          };
        });
        const step = (level - previous) * (end === "night" ? 1 : -1);
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThan(10);
        previous = level;
        if (!moving) break;
      }
      expect(previous).toBe(end === "night" ? 100 : 0);
      await expect(page.locator("[data-twilight],[data-sky-fallback]")).toHaveCount(0);
    }
  } finally {
    await page.close();
  }
});

test("touch reversals keep the displayed light and settle on the last tap", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  try {
    await page.goto("/publications/");
    await page.waitForSelector("html[data-touch-sky][data-site-bound]");
    const sample = await page.evaluate(async () => {
      const button = document.querySelector<HTMLButtonElement>(".switch")!;
      const phase = () => parseFloat(document.documentElement.style.getPropertyValue("--glass-night"));
      const { travelTime } = window.academicDial;
      button.click();
      while (phase() < 25) await new Promise(requestAnimationFrame);
      const from = phase();
      button.click();
      const turning = phase();
      button.click();
      return { from, turning, resumed: phase(), full: travelTime(1, true), partial: travelTime(.25, true) };
    });
    expect(sample.from).toBeGreaterThanOrEqual(25);
    expect(sample.from).toBeLessThan(100);
    expect(sample.turning).toBeCloseTo(sample.from, 1);
    expect(sample.resumed).toBeCloseTo(sample.from, 1);
    expect(sample.full).toBeLessThanOrEqual(550);
    expect(sample.partial).toBeLessThan(sample.full / 2);
    await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
    await expect(page.locator("[data-twilight],[data-elevation],[data-sky-fallback],[data-touch-light]")).toHaveCount(0);
  } finally {
    await page.close();
  }
});

for (const width of [390, 820]) {
  test(`touch sky and readable entry at ${width}px survive turns, rotation and refresh`, async ({ browser, baseURL }) => {
    const height = width === 390 ? 844 : 1180;
    const context = await browser.newContext({
      baseURL, viewport: { width, height }, hasTouch: true, deviceScaleFactor: 2, isMobile: true,
    });
    try {
      const p = await context.newPage();
      const assets: string[] = [];
      p.on("request", request => {
        const path = new URL(request.url()).pathname;
        if (/woff2|\.otf|lx-portrait|\/engine\./.test(path)) assets.push(path);
      });
      await p.addInitScript(() => {
        document.addEventListener("visual:entry", () => {
          const bio = document.querySelector(".about-bio");
          if (bio) document.body.dataset.firstInk = getComputedStyle(bio).opacity;
        });
      });
      await p.goto("/");
      const root = p.locator("html");
      await expect(root).toHaveAttribute("data-touch-sky", "");
      await expect(p.locator("body")).toHaveAttribute("data-first-ink", /.+/);
      expect(Number(await p.locator("body").getAttribute("data-first-ink"))).toBeGreaterThanOrEqual(.85);
      await p.evaluate(() => document.fonts.ready);
      expect(assets.filter(url => url.endsWith(".woff2")).sort()).toEqual([
        "/assets/fonts/source-sans-3-latin-400-normal.woff2",
        "/assets/fonts/source-sans-3-latin-600-normal.woff2",
        "/assets/fonts/source-sans-3-latin-700-normal.woff2",
        "/assets/fonts/source-serif-4-latin-wght-normal.woff2",
      ]);
      expect(assets.filter(url => url.includes("lx-portrait"))).toEqual(["/images/lx-portrait-288.webp"]);
      const motion = (name: string) => p.evaluate(name =>
        document.getAnimations().some(a => a instanceof CSSAnimation && a.animationName === name), name);
      expect(await motion("leaf-breeze")).toBe(true);
      await p.locator(".switch").tap();
      for (const path of ["/service/", "/", "/publications/"])
        await p.locator('nav a[href="' + path + '"]').tap();
      await expect(p.locator("nav [aria-current]")).toHaveAttribute("href", "/publications/");
      await expect(root).toHaveAttribute("data-academic-theme", "night");
      await expect(root).not.toHaveAttribute("data-sky-fallback");
      await p.setViewportSize({ width: height, height: width });
      expect(await motion("sidereal-drift")).toBe(true);
      expect(await motion("star-glint")).toBe(true);
      expect(await motion("passing-meteor")).toBe(false);
      await expect(p.locator("[data-elevation], [data-twilight], [aria-busy]")).toHaveCount(0);
      await p.reload();
      await expect(root).toHaveAttribute("data-academic-theme", "night");
      await expect(root).toHaveAttribute("data-quality", "touch");
      expect(assets.filter(url => /\.otf|\/engine\./.test(url))).toEqual([]);
      await p.emulateMedia({ reducedMotion: "reduce" });
      await expect(root).toHaveAttribute("data-quality", "static");
      expect(await motion("sidereal-drift")).toBe(false);
      await p.locator(".switch").tap();
      await expect(root).toHaveAttribute("data-academic-theme", "day");
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await expect(root).toHaveAttribute("data-quality", "touch");
      expect(await motion("leaf-breeze")).toBe(true);
    } finally {
      await context.close();
    }
  });
}

test("phone dawn keeps every sentence and inline link in phase without moving type", { tag: "@layout" }, async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  try {
    await p.goto("/");
    await p.waitForSelector("html[data-touch-sky]:not([data-module-reveal])");
    const sample = await p.evaluate(async () => {
      await document.fonts.ready;
      const dial = window.academicDial;
      const bio = document.querySelector<HTMLElement>(".about-bio")!;
      const copy = Array.from(bio.querySelectorAll("span, strong, a"));
      const boxes = () => copy.map(el => el.getBoundingClientRect().toJSON());
      const before = boxes();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const states: string[] = [];
      const tones = new Set<string>();
      const links = new Set<string>();
      let synced = true, underlined = true;
      for (let n = 150; n >= 72; n--) {
        dial.setExposure(n / 200, 1);
        const state = bio.dataset.elevation!;
        if (state !== states.at(-1)) states.push(state);
        const ink = getComputedStyle(bio).color;
        // Follow the morning light across a 20% interval around the
        // reading threshold. A long pure black/white plateau is visible.
        if (n >= 96 && n <= 136) {
          tones.add(ink);
          links.add(getComputedStyle(bio.querySelector("a")!).color);
        }
        for (const el of copy) {
          const style = getComputedStyle(el);
          ctx.fillStyle = style.color;
          ctx.fillRect(0, 0, 1, 1);
          const green = ctx.getImageData(0, 0, 1, 1).data[1];
          synced &&= state === "dark" ? green < 110 : green > 155;
          if (el.matches("a"))
            underlined &&= style.textDecorationLine === "underline" && style.color !== ink;
          else synced &&= style.color === ink;
        }
      }
      dial.setExposure();
      return { before, after: boxes(), states, synced, underlined, tones: tones.size, links: links.size };
    });
    expect(sample.before).toEqual(sample.after);
    expect(sample.underlined).toBe(true);
    expect(sample.synced).toBe(true);
    expect(sample.tones).toBeGreaterThan(15);
    expect(sample.links).toBeGreaterThan(15);
    expect(sample.states).toEqual(["light", "dark"]);
    await expect(p.locator('[data-elevation], [data-twilight], [data-touch-light], [style*="--ink-evening"], [style*="--ink-offset"]')).toHaveCount(0);
  } finally {
    await p.close();
  }
});

test("pressing night during the entrance preserves the current daylight", async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    baseURL, viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  try {
    await p.addInitScript(() => {
      document.addEventListener("visual:entry", () => {
        const sky = document.querySelector<HTMLElement>("#sky")!;
        const entry = sky.getAnimations({ subtree: true }).find(
          a => a instanceof CSSAnimation && a.animationName === "morning-light",
        )!;
        // Probe fixed times so even a slow first composite exercises the
        // interpolated brightness, not one of the animation endpoints.
        entry.pause();
        const read = () => Number(getComputedStyle(sky, "::before").opacity);
        entry.currentTime = 115;
        const early = read();
        entry.currentTime = 190;
        const before = read();
        document.querySelector<HTMLButtonElement>(".switch")!.click();
        const atPress = read();
        sky.dataset.sample = JSON.stringify([early, before, atPress, entry.effect!.getTiming().duration]);
        entry.play();
      }, { once: true });
    });
    await p.goto("/");
    const sky = p.locator("#sky");
    await expect(sky).toHaveAttribute("data-sample", /.+/);
    const [early, before, atPress, duration] = JSON.parse((await sky.getAttribute("data-sample"))!);
    expect(duration).toBe(1100);
    expect(early).toBeGreaterThan(.48);
    expect(before).toBeGreaterThan(early);
    expect(before).toBeLessThan(1);
    expect(atPress).toBeCloseTo(before, 2);
    await expect(p.locator("html")).toHaveAttribute("data-academic-theme", "night");
    await expect(p.locator("[data-sky-fallback], [data-morning], [data-touch-light]")).toHaveCount(0);
    expect(await sky.evaluate(el => el.style.getPropertyValue("--day-cover"))).toBe("");
  } finally {
    await p.close();
  }
});
