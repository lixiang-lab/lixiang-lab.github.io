import { test, expect, type Locator } from "@playwright/test";
import { recentCount } from "../../src/data/news";

async function toggle(button: Locator) {
  await button.evaluate(el => {
    const fold = el.nextElementSibling!;
    const main = el.closest("main")!;
    const experience = main.querySelector(".experience")!;
    const frame = () => ({
      time: performance.now(),
      top: el.getBoundingClientRect().top,
      section: experience.getBoundingClientRect().top,
      height: main.offsetHeight,
      scroll: scrollY,
      opacity: Number(getComputedStyle(fold).opacity),
    });
    el.addEventListener("click", () => {
      const frames = [frame()];
      function sample() {
        frames.push(frame());
        if (fold.hasAttribute("data-moving")) requestAnimationFrame(sample);
        else Reflect.set(window, "newsFrames", frames);
      }
      Reflect.deleteProperty(window, "newsFrames");
      requestAnimationFrame(sample);
    }, { once: true });
  });
  await button.tap();
  const page = button.page();
  const trace = await page.waitForFunction(() => Reflect.get(window, "newsFrames"));
  const frames: { time: number; top: number; section: number; height: number; scroll: number; opacity: number }[] =
    await trace.jsonValue();
  // Opening or closing can change document height and scroll position once.
  // The intervening frames should only change the visible pose and opacity.
  for (const key of ["height", "scroll"] as const) {
    const changes = frames.slice(1).filter((frame, i) => frame[key] !== frames[i][key]);
    expect(changes.length, key).toBeLessThanOrEqual(1);
  }
  const fading = frames.map(f => f.opacity).filter(o => o > 0 && o < 1);
  expect(new Set(fading).size).toBeGreaterThan(5);
  // In portrait the next section and the fold must move together, even
  // when closing at the bottom also changes the scroll position.
  for (const key of ["top", "section"] as const) {
    const distance = Math.abs(frames.at(-1)![key] - frames[0][key]);
    for (let i = 1; i < frames.length; i++) {
      const dt = frames[i].time - frames[i - 1].time;
      const travel = Math.abs(frames[i][key] - frames[i - 1][key]);
      expect(travel, key).toBeLessThan(distance * Math.max(.2, dt / 160) + 2);
    }
  }
}

for (const [width, height] of [[390, 844], [820, 1180], [1180, 820], [2560, 1440]]) {
  test.describe(`News at ${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true });

    test("keeps the article stable and returns smoothly from the bottom @about @layout", async ({ page }) => {
      await page.goto("/");
      const archive = page.locator(".news-archive");
      const button = archive.locator(":scope > summary");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const snapshot = () => page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        return {
          y: Math.round(box(".news-archive > summary").top),
          gap: box(".experience").top - box(".news-archive > summary").bottom,
          article: Math.round(box(".research-summary").top + scrollY),
          first: box(".news-archive li").bottom,
          scroll: scrollY,
        };
      });
      const before = await snapshot();
      await expect(button).toHaveText("More");
      await toggle(button);
      await expect(archive).toHaveAttribute("open", "");
      await expect(archive.locator(".news-fold")).not.toHaveAttribute("data-moving");
      const opened = await snapshot();
      expect(opened.article).toEqual(before.article);
      const foldHeight = await archive.locator(".news-fold").evaluate(el => el.getBoundingClientRect().height);
      const buttonHeight = await button.evaluate(el => el.getBoundingClientRect().height);
      if (width <= height) {
        expect(before.gap).toBeGreaterThan(0);
        expect(before.gap).toBeLessThan(30);
        expect(opened.gap - before.gap).toBeCloseTo(foldHeight, 0);
      }
      if (before.y + buttonHeight + foldHeight <= height - 1) expect(opened.scroll).toBe(before.scroll);
      if (foldHeight < before.y - 100) expect(opened.first).toBeLessThanOrEqual(height);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const bottom = await snapshot();
      await toggle(button);
      await expect(archive).not.toHaveAttribute("open");
      const after = await snapshot();
      expect(after.scroll).toBeLessThanOrEqual(bottom.scroll);
      expect(after.article).toEqual(before.article);
      expect(after.gap).toBeCloseTo(before.gap, 0);
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    });
  });
}

for (const input of ["mouse", "touch", "mouse held through the last frame"]) {
  const touch = input === "touch";
  test.describe(`News interruption with ${input} @about`, () => {
    test.use({
      viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      isMobile: touch, hasTouch: touch,
    });

    test("a second press at the same spot closes a moving archive without shifting the page", async ({ page }) => {
      await page.goto("/");
      await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
      const archive = page.locator(".news-archive");
      const button = archive.locator(":scope > summary");
      const start = await button.evaluate(async node => {
        window.scrollBy(0, node.getBoundingClientRect().bottom - innerHeight);
        await new Promise(requestAnimationFrame);
        const box = node.getBoundingClientRect();
        // Hold the opening after the original tap point has left the
        // visible button. A locator click would follow the moving target.
        document.addEventListener("click", () => {
          for (const el of [node.nextElementSibling, node.closest("main"), document.querySelector(".experience")]) {
            for (const track of el!.getAnimations()) {
              track.pause();
              track.currentTime = Number(track.effect!.getTiming().duration) * .75;
            }
          }
        }, { once: true });
        return { x: box.left + 18, y: box.top + box.height / 2, scroll: scrollY, top: box.top };
      });
      const press = () => touch
        ? page.touchscreen.tap(start.x, start.y)
        : page.mouse.click(start.x, start.y);
      await press();
      await expect(archive.locator(".news-fold")).toHaveAttribute("data-moving", "");
      expect(await button.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(start.y);
      if (input === "mouse held through the last frame") {
        await page.mouse.down();
        await button.evaluate(async node => {
          for (const el of [node.nextElementSibling, node.closest("main"), document.querySelector(".experience")]) {
            for (const track of el!.getAnimations()) track.finish();
          }
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        await page.mouse.up();
      } else {
        await press();
      }
      await expect(archive).not.toHaveAttribute("open");
      await expect(archive.locator(".news-fold")).not.toHaveAttribute("data-moving");
      await expect(button).not.toHaveAttribute("data-sliding");
      const end = await button.evaluate(el => ({ scroll: scrollY, top: el.getBoundingClientRect().top }));
      expect(Math.abs(end.scroll - start.scroll)).toBeLessThanOrEqual(1);
      expect(Math.abs(end.top - start.top)).toBeLessThanOrEqual(1);
    });
  });
}

test.describe("Phone @about", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("keeps News first in portrait and follows the reader across turns @layout", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    const portrait = { width: 390, height: 844 };
    const landscape = { width: 844, height: 390 };
    const news = page.locator("#news");
    const experience = page.locator("#experience");
    const top = (el: Locator) => el.evaluate(node => node.getBoundingClientRect().top);
    const read = (el: Locator) => el.evaluate(async node => {
      window.scrollBy({ top: node.getBoundingClientRect().top - 86, behavior: "instant" });
      await new Promise(requestAnimationFrame);
    });
    expect(await top(news)).toBeLessThan(await top(experience));
    await page.setViewportSize(landscape);
    expect(await top(experience)).toBeLessThan(await top(news));
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.locator(".news-archive > summary").tap();
    await expect(page.locator(".news-fold")).not.toHaveAttribute("data-moving");
    await read(experience);
    await page.setViewportSize(portrait);
    await expect(page.locator(".experience li").last()).toBeInViewport({ ratio: 1 });
    expect(await top(news)).toBeLessThan(await top(experience));
    await page.setViewportSize(landscape);
    await expect.poll(async () => Math.abs(await top(experience) - 86)).toBeLessThan(3);
    await read(news);
    await page.setViewportSize(portrait);
    await expect.poll(async () => Math.abs(await top(news) - 86)).toBeLessThan(3);
    await expect(page.locator(".news-archive")).toHaveAttribute("open", "");
  });

  test("wraps the bio inline and handles repeated taps on More", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const bio = page.locator("p.about-bio");
    await expect(bio).toHaveCount(1);
    await expect(bio).toContainText("Prof. Yun Li. I am currently");
    await expect(bio.locator("strong").last()).not.toHaveCSS("white-space", "nowrap");
    const advisors = bio.locator("a");
    await expect(advisors).toHaveText(["Prof. Yun Li", "Prof. Qiong Chang", "Prof. Jun Miyazaki"]);
    for (const link of await advisors.all()) await expect(link).not.toHaveCSS("white-space", "nowrap");
    await expect(page.locator(".about-section > .about-news li")).toHaveCount(recentCount);
    const archive = page.locator(".news-archive");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const rect = (await archive.locator("summary").first().boundingBox())!;
    const tap = () => page.touchscreen.tap(rect.x + 18, rect.y + rect.height / 2);
    for (let i = 0; i < 6; i++) {
      await tap();
      await expect(archive).toHaveJSProperty("open", true);
      if (i % 2) await expect(archive).toHaveAttribute("data-closing", "");
      else await expect(archive).not.toHaveAttribute("data-closing");
      await page.waitForTimeout(65);
    }
    await expect(archive).not.toHaveAttribute("open");
    await expect(archive.locator(".news-fold")).not.toHaveAttribute("inert");
  });

  test("each interruption starts at the visible pose and gives the return a full fade", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const archive = page.locator(".news-archive");
    const button = archive.locator(":scope > summary");
    await button.tap();
    const probe = await archive.locator(".news-fold").evaluateHandle(fold => {
      const section = document.querySelector(".experience")!;
      const tracks = () => [fold.getAnimations()[0], section.getAnimations()[0]];
      const frame = () => ({
        y: section.getBoundingClientRect().top,
        opacity: Number(getComputedStyle(fold).opacity),
        clip: Math.max(...(getComputedStyle(fold).clipPath.match(/[\d.]+px/g) ?? ["0"]).map(parseFloat)),
      });
      return {
        seek(fraction: number) {
          // Control the phase without depending on a runner's frame rate.
          for (const track of tracks()) {
            track.pause();
            track.currentTime = fraction * Number(track.effect!.getTiming().duration);
          }
          document.addEventListener("click", () => {
            for (const track of tracks()) track.pause();
          }, { once: true });
          return frame();
        },
        sample() {
          const initial = frame();
          const durations = tracks().map(track => {
            const duration = Number(track.effect!.getTiming().duration) / track.playbackRate;
            track.currentTime = duration * .35;
            return duration;
          });
          return { initial, durations, later: frame() };
        },
        resume() { for (const track of tracks()) track.play(); },
      };
    });
    for (const [phase, direction] of [[.25, -1], [.3, 1], [.6, -1]]) {
      const before = await probe.evaluate((p, t) => p.seek(t), phase);
      await button.tap();
      const { initial, later, durations } = await probe.evaluate(p => p.sample());
      // Negative rates can return plausible computed values while the
      // compositor has already hidden the row.
      expect(durations[0]).toBeGreaterThanOrEqual(160);
      expect(durations[1]).toBe(durations[0]);
      expect(initial.opacity).toBeCloseTo(before.opacity, 3);
      expect(initial.y).toBeCloseTo(before.y, 1);
      expect(initial.clip).toBeCloseTo(before.clip, 2);
      expect(Math.sign(later.opacity - before.opacity)).toBe(direction);
      expect(Math.sign(later.y - before.y)).toBe(direction);
      expect(later.opacity).toBeGreaterThan(0);
      expect(later.opacity).toBeLessThan(1);
      if (direction < 0) {
        // Check actual painted glyph edges in the middle of the return,
        // not just the opacity reported by the animation timeline.
        const text = await archive.locator(".news-fold p").first().screenshot();
        const edges = await page.evaluate(async png => {
          const image = new Image();
          image.src = "data:image/png;base64," + png;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(image, 0, 0);
          const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
          let count = 0;
          for (let i = 4; i < pixels.length; i += 4) {
            if (i % (image.width * 4) && Math.abs(pixels[i] - pixels[i - 4]) > 12) count++;
          }
          return count;
        }, text.toString("base64"));
        expect(edges).toBeGreaterThan(30);
      }
    }
    await probe.evaluate(p => p.resume());
    await expect(archive).not.toHaveAttribute("open");
    await expect(archive.locator(".news-fold")).not.toHaveAttribute("inert");
  });

  test("reopening during a bottom-edge close restores the expanded reading position", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
    const button = page.locator(".news-archive > summary");
    const positions = await button.evaluate(async (node: HTMLElement) => {
      const archive = node.parentElement as HTMLDetailsElement;
      const fold = node.nextElementSibling!;
      const experience = document.querySelector(".experience")!;
      archive.open = true;
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise(requestAnimationFrame);
      const pose = () => [scrollY, node.getBoundingClientRect().top, experience.getBoundingClientRect().top];
      const before = pose();
      node.click();
      const closing = pose();
      // Reverse on the first tick, while the fold is still fully opaque
      // but the document has already moved to its shorter scroll range.
      node.click();
      await new Promise(requestAnimationFrame);
      return { before, closing, after: pose(), open: archive.open, moving: fold.hasAttribute("data-moving") };
    });
    expect(positions.closing[0]).toBeLessThan(positions.before[0]);
    expect(positions.open).toBe(true);
    expect(positions.moving).toBe(false);
    for (const [i, value] of positions.before.entries()) {
      expect(Math.abs(positions.after[i] - value)).toBeLessThanOrEqual(1);
    }
  });

  test("a longer archive reveals the first item and returns from the bottom", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    const button = page.locator(".news-archive > summary");
    const items = page.locator(".news-archive li");
    await items.first().evaluate(item => {
      for (let i = 0; i < 3; ++i) item.after(item.cloneNode(true));
    });
    const bottom = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await bottom();
    const start = await page.evaluate(() => scrollY);
    await toggle(button);
    await expect(items.first()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => scrollY)).toBe(start);
    await bottom();
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(start);
    await toggle(button);
    expect(await page.evaluate(() => scrollY)).toBe(start);
  });
});

test.describe("Tablet reading position @about @layout", () => {
  test.use({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });

  test("a round trip at the bottom restores a partially visible paragraph", async ({ page }) => {
    const portrait = { width: 768, height: 1024 };
    await page.setViewportSize(portrait);
    await page.goto("/");
    await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
    await page.evaluate(() => document.fonts.ready);
    const start = await page.evaluate(async () => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await new Promise(requestAnimationFrame);
      return window.scrollY;
    });
    expect(start).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1024, height: 768 });
    // scrollY clamps synchronously, before the browser dispatches resize.
    // If both turns fit inside one frame, Chromium coalesces them and never
    // displays the landscape layout. Require that layout to paint first.
    await page.evaluate(() => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator("#news")).toBeInViewport();
    await expect(page.locator("#experience")).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(start);
    await page.setViewportSize(portrait);
    await expect.poll(() => page.evaluate(y => Math.abs(scrollY - y), start)).toBeLessThan(3);
  });

  test("keeps a reading row through the two-column breakpoint in both directions", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    // Give both layouts enough scroll range to distinguish restoring a row
    // from a browser simply clamping the old offset to the end of the page.
    await page.addStyleTag({ content: ".academic-layout { padding-bottom: 100vh; }" });
    const read = async (row: Locator) => {
      await row.evaluate(async node => {
        window.scrollBy({ top: node.getBoundingClientRect().top - 102, behavior: "instant" });
        await new Promise(requestAnimationFrame);
      });
    };
    const stays = async (row: Locator) => {
      await expect.poll(() => row.evaluate(node =>
        Math.abs(node.getBoundingClientRect().top - 102))).toBeLessThan(3);
    };
    const experience = page.locator("#experience");
    const news = page.locator(".about-news li").first();
    await read(experience);
    await page.setViewportSize({ width: 1180, height: 820 });
    await stays(experience);
    await read(news);
    await page.setViewportSize({ width: 820, height: 1180 });
    await stays(news);
    // The Education heading starts level with the first news row. Touching
    // that column must override the default, even without a further scroll.
    await page.setViewportSize({ width: 1180, height: 820 });
    await stays(news);
    const education = page.locator(".experience h3").first();
    await stays(education);
    await education.tap();
    await page.setViewportSize({ width: 820, height: 1180 });
    await stays(education);
  });
});

test("cancelling a departure keeps the in-progress News fold on its current frame @about", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
  const archive = page.locator(".news-archive");
  const fold = archive.locator(".news-fold");
  await archive.locator(":scope > summary").click();
  const probe = await fold.evaluateHandle(node => {
    const fade = node.getAnimations()[0];
    fade.pause();
    fade.currentTime = Number(fade.effect!.getTiming().duration) * .4;
    const opacity = getComputedStyle(node).opacity;
    // Hold only the next navigation until a real click cancels it.
    document.addEventListener("astro:before-preparation", event => {
      event.loader = () => new Promise<void>(resolve =>
        event.signal.addEventListener("abort", () => resolve(), { once: true }));
    }, { once: true });
    return {
      intact: () => node.isConnected && node.getAnimations().includes(fade) &&
        getComputedStyle(node).opacity === opacity,
      resume: () => fade.play(),
    };
  });
  const next = page.locator('nav a[href="/publications/"]');
  await next.click();
  await expect(next).toHaveAttribute("aria-busy", "true");
  await page.locator('nav a[href="/"]').click();
  await expect(next).not.toHaveAttribute("aria-busy");
  await expect(fold).toHaveAttribute("data-moving", "");
  expect(await probe.evaluate(p => p.intact())).toBe(true);
  await probe.evaluate(p => p.resume());
  await expect(fold).not.toHaveAttribute("data-moving");
  await expect(archive).toHaveAttribute("open", "");
});

test("News reverses on repeated activation and respects reduced motion @about", async ({ page }) => {
  await page.goto("/");
  const archive = page.locator(".news-archive");
  const button = archive.locator(":scope > summary");
  await button.press("Enter");
  await expect(archive).toHaveAttribute("open", "");
  await button.press("Space");
  await button.press("Enter");
  await expect(archive.locator(".news-fold")).not.toHaveAttribute("data-moving");
  await expect(archive).toHaveAttribute("open", "");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.press("Enter");
  await expect(archive).not.toHaveAttribute("open");
  await expect(archive.locator(".news-fold")).not.toHaveAttribute("inert");
  await expect(button).toBeFocused();
});
