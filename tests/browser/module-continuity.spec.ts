import { test, expect, type Page } from "@playwright/test";

// Observe active tracks, not just the SVG or its presence in the document.
async function watchArrivals(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    new MutationObserver(records => {
      for (const { target } of records) {
        if (!(target instanceof HTMLElement) || !target.dataset.preview) continue;
        const face = target.querySelector(".heading-" + target.dataset.preview + "-art");
        if (face?.getAnimations({ subtree: true }).some(a => a.playState === "running")) {
          seen.push(target.dataset.headingObject + "/" + target.dataset.preview);
          document.body.dataset.arrivals = seen.join(" ");
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-preview"] });
  });
}

test("rapid turns carry the current article opacity across each handoff", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/service/");
  await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
  const samples = await page.evaluate(async () => {
    const samples: { old: number; incoming: number; phase?: string }[] = [];
    const article = () => document.querySelector<HTMLElement>(".academic-module-content")!;
    const ink = () => Number(getComputedStyle(article()).opacity);
    const turn = async (path: string, press = false) => {
      const link = document.querySelector<HTMLAnchorElement>('nav a[href="' + path + '"]')!;
      const swapped = new Promise<void>(resolve => {
        let old = 0;
        document.addEventListener("astro:before-swap", () => { old = ink(); }, { once: true });
        document.addEventListener("astro:after-swap", () => {
          samples.push({ old, incoming: ink(), phase: document.documentElement.dataset.modulePhase });
          resolve();
        }, { once: true });
      });
      if (press) link.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
      link.click();
      await swapped;
      await new Promise(requestAnimationFrame);
    };
    // Service is the landing page, so its return never waits for a download.
    await turn("/publications/", true);
    await turn("/service/");
    await turn("/publications/");
    return samples;
  });
  expect(samples).toHaveLength(3);
  expect(samples.slice(1).some(s => s.phase === "rapid")).toBe(true);
  for (const { old, incoming } of samples) {
    expect(incoming).toBeGreaterThanOrEqual(.36);
    expect(Math.abs(old - incoming)).toBeLessThan(.05);
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-module-phase");
  await expect(page.locator(".academic-module-content")).toHaveCSS("opacity", "1");
});

test("choose night and a module in the same frame, then traverse the live site", { tag: "@heading" }, async ({ page }) => {
  await watchArrivals(page);
  await page.goto("/service/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>(".switch")!.click();
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
  });
  const log = page.locator("body");
  // Automatic previews wait for the last frame of the active dissolve.
  await page.waitForFunction(() => document.documentElement.dataset.academicTheme === "night" &&
    !document.documentElement.style.getPropertyValue("--glass-night"), undefined, { timeout: 12000 });
  await expect(log).toHaveAttribute("data-arrivals", "publications/night");
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await page.locator('nav a[href="/service/"]').click();
  await expect(log).toHaveAttribute("data-arrivals", "publications/night service/night");
  await page.goBack();
  await expect(log).toHaveAttribute("data-arrivals", "publications/night service/night publications/night");
  await page.goForward();
  await expect(log).toHaveAttribute("data-arrivals", "publications/night service/night publications/night service/night");
  // The two jets of Centaurus A return to rest after their arrival cycle.
  const centaurus = page.locator('[data-heading-object="service"]');
  await expect(centaurus).not.toHaveAttribute("data-preview", { timeout: 8000 });
  await expect(centaurus).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => centaurus.locator(".heading-night-art").evaluate(svg =>
    svg.getAnimations({ subtree: true }).length
  )).toBe(0);
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("#sky canvas")).toHaveCount(1);
});

test("dawn continues through a Publications swap and previews the day drawing once", async ({ page }) => {
  await watchArrivals(page);
  await page.goto("/service/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await page.locator(".switch").click();
  await page.waitForFunction(() => document.documentElement.dataset.academicTheme === "night" &&
    !document.documentElement.style.getPropertyValue("--glass-night"));

  const result = await page.evaluate(async () => {
    const root = document.documentElement;
    const exposure = () => ({
      night: parseFloat(root.style.getPropertyValue("--glass-night")),
      dawn: parseFloat(root.style.getPropertyValue("--dawn")),
    });
    const swap: ReturnType<typeof exposure>[] = [];
    const frames: ReturnType<typeof exposure>[] = [];
    // Sample both sides of the synchronous DOM exchange. A missing inline
    // variable could be restored by the renderer before the next paint.
    for (const event of ["astro:before-swap", "astro:after-swap"]) {
      document.addEventListener(event, () => swap.push(exposure()), { once: true });
    }
    document.querySelector<HTMLButtonElement>(".switch")!.click();
    let clicked = false;
    const deadline = performance.now() + 12000;
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame);
      const frame = exposure();
      if (!Number.isFinite(frame.night)) {
        if (frames.length) break;
        continue;
      }
      frames.push(frame);
      if (!clicked && frame.night < 88) {
        clicked = true;
        document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
      }
    }
    return { frames, swap };
  });
  expect(result.swap).toHaveLength(2);
  expect(result.swap[0].night).toBeGreaterThan(0);
  expect(result.swap[0].night).toBeLessThan(88);
  expect(result.swap[0].dawn).toBe(100);
  expect(result.swap[1]).toEqual(result.swap[0]);
  expect(result.frames.length).toBeGreaterThan(12);
  expect(result.frames.every(frame => frame.dawn === 100)).toBe(true);
  const levels = [100, ...result.frames.map(frame => frame.night), 0];
  expect(levels.slice(1).every((n, i) => n <= levels[i] && levels[i] - n < 10)).toBe(true);
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).toHaveAttribute("data-academic-preference", "day");
  await expect(page.locator("body")).toHaveAttribute("data-arrivals", "publications/day");
  await expect(page.locator("[data-preview]")).toHaveCount(0);
  await expect(page.locator("[data-elevation], [data-folding], [data-sky-fallback]")).toHaveCount(0);
  expect(await page.evaluate(() => {
    const root = document.documentElement;
    const dial = document.querySelector<HTMLElement>(".switch")!;
    return ["--dawn", "--glass-night", "--sky-wave"].every(key => !root.style.getPropertyValue(key)) &&
      !dial.style.getPropertyValue("--orbit");
  })).toBe(true);
});

test("native navigation without a referrer carries night to the first frame and plays once", async ({ page }) => {
  await watchArrivals(page);
  await page.addInitScript(() => {
    requestAnimationFrame(function observe() {
      const root = document.documentElement;
      if (root && document.querySelector("main")) root.dataset.firstTheme = root.dataset.academicTheme;
      else requestAnimationFrame(observe);
    });
  });
  await page.goto("/");
  await expect(page.locator(".object").first()).toBeEnabled();
  await page.locator(".switch").click();
  const link = page.locator('nav a[href="/service/"]');
  await link.evaluate(el => {
    el.setAttribute("data-astro-reload", "");
    el.setAttribute("referrerpolicy", "no-referrer");
  });
  await link.click();
  await expect(page).toHaveURL(/\/service\/$/);
  await expect(page.locator("html")).toHaveAttribute("data-first-theme", "night");
  await expect(page.locator("body")).toHaveAttribute("data-arrivals", "service/night");
  expect(await page.evaluate(() => [document.referrer, sessionStorage.getItem("academic-next")]))
    .toEqual(["", null]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-first-theme", "night");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await expect(page.locator("body")).not.toHaveAttribute("data-arrivals");
});

test("the still sky handles overlapping navigation and a theme reversal", async ({ page }) => {
  await watchArrivals(page);
  await page.route(/\/_astro\/engine\..*\.js$/, route => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-quality", "static");
  await page.evaluate(() => {
    const dial = document.querySelector<HTMLButtonElement>(".switch")!;
    dial.click();
    document.querySelector<HTMLAnchorElement>('nav a[href="/service/"]')!.click();
    setTimeout(() => dial.click(), 335);
  });
  // The home page can now play its entrance before the slow engine fails.
  await expect(page.locator("body")).toHaveAttribute("data-arrivals",
    /^(research\/day )?(experience\/day )?(news\/day )?service\/day$/);
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "day");
  await expect(page.locator("[data-sky-fallback]")).toHaveCount(0);
});

test("home enters in reading order, plays each visible drawing once and stays still on reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await watchArrivals(page);
  await page.addInitScript(() => {
    const seen: string[] = [];
    document.addEventListener("animationstart", event => {
      if (event.animationName !== "module-reveal") return;
      seen.push((event.target as HTMLElement).classList[0]);
      document.body.dataset.entry = seen.join(" ");
    });
  });
  await page.goto("/");
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-entry", "about-profile research about-details");
  await expect(page.locator(".about-profile .about-bio")).toHaveCount(1);
  await expect(body).toHaveAttribute("data-arrivals", "research/day experience/day news/day");
  await expect(page.locator("[data-preview]")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await expect(body).not.toHaveAttribute("data-entry");
  await expect(body).not.toHaveAttribute("data-arrivals");
});

for (const [width, height] of [[390, 844], [820, 1180]]) {
  test(`night and successive route requests at ${width}px share one live sky and stay readable`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await watchArrivals(page);
    await page.goto("/publications/");
    const root = page.locator("html");
    await page.waitForSelector("html:is([data-rendering],[data-touch-sky])[data-site-bound]");
    await expect(root).not.toHaveAttribute("data-module-reveal");
    const result = await page.evaluate(async () => {
      const sky = document.querySelector("#sky canvas");
      const mast = document.querySelector("nav");
      const opacity = () => Number(getComputedStyle(document.querySelector(".academic-module-content")!).opacity);
      const samples: number[] = [], routes: string[] = [], selected: string[] = [];
      document.addEventListener("astro:after-swap", () => {
        samples.push(opacity());
        routes.push(location.pathname);
      });
      const arrived = new Promise<void>(resolve => {
        document.addEventListener("astro:after-swap", () => {
          if (location.pathname === "/service/") resolve();
        });
      });
      document.querySelector<HTMLButtonElement>(".switch")!.click();
      for (const href of ["/", "/publications/", "/", "/service/"]) {
        samples.push(opacity());
        mast!.querySelector<HTMLAnchorElement>('a[href="' + href + '"]')!.click();
        selected.push(mast!.querySelector("[data-selected]")!.getAttribute("href")!);
        if (href !== "/service/") await new Promise(resolve => setTimeout(resolve, 145));
      }
      await arrived;
      return { samples, routes, selected, same: sky === document.querySelector("#sky canvas") && mast === document.querySelector("nav") };
    });
    // A ready article can now land before the next tap. The lens must
    // acknowledge every choice, even when a slower page is superseded.
    expect(result.samples.every(value => value >= .98 && value <= 1)).toBe(true);
    expect(result.selected).toEqual(["/", "/publications/", "/", "/service/"]);
    expect(result.routes.at(-1)).toBe("/service/");
    expect(result.same).toBe(true);
    await expect(root).toHaveAttribute("data-academic-theme", "night");
    await expect(page.locator("body")).toHaveAttribute("data-arrivals", "service/night");
    await expect(page.locator("nav [data-selected]")).toHaveAttribute("href", "/service/");
    await expect(root).not.toHaveAttribute("data-astro-transition");
    await expect(root).not.toHaveAttribute("data-module-phase");
    await page.reload();
    await expect(root).toHaveAttribute("data-academic-theme", "night");
  });
}

test("the departure starts with the fetch and does not hold a ready article for another frame", async ({ page }) => {
  await page.goto("/service/");
  await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
  const result = await page.evaluate(async () => {
    const content = document.querySelector(".academic-module-content")!;
    let started = false, waited = false;
    document.addEventListener("visual:departure", () => {
      started = content.getAnimations().some(animation => animation.playState === "running");
    }, { once: true });
    // Capture the router's loader before the site wraps it.
    document.addEventListener("astro:before-preparation", event => {
      const load = event.loader;
      event.loader = async () => {
        await load();
        requestAnimationFrame(() => { waited = true; });
      };
    }, { capture: true, once: true });
    const swapped = new Promise(resolve => document.addEventListener("astro:after-swap", resolve, { once: true }));
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
    const immediate = started;
    await swapped;
    return { immediate, waited };
  });
  expect(result).toEqual({ immediate: true, waited: false });
  await expect(page.locator("h1")).toContainText("Publications");
});

// Local HTML may be ready in less than a frame. Keep the next visit in
// progress until the current article is deliberately selected again.
async function holdUntilCancelled(page: Page) {
  await page.evaluate(() => {
    document.addEventListener("astro:before-preparation", event => {
      event.loader = () => new Promise<void>(resolve => {
        event.signal.addEventListener("abort", () => resolve(), { once: true });
      });
    }, { once: true });
  });
}

test("returning to the current link mid-departure preserves the active illustration", async ({ page }) => {
  await page.goto("/publications/");
  const art = page.locator(".object");
  await art.click();
  await expect(art).toHaveAttribute("aria-pressed", "true");
  await holdUntilCancelled(page);
  const same = await page.evaluate(async () => {
    const module = document.querySelector(".academic-module-content")!;
    const complete = new Promise<void>(resolve =>
      document.addEventListener("astro:after-swap", () => resolve(), { once: true }));
    const leaving = new Promise<void>(resolve => document.addEventListener("visual:departure", () => resolve(), { once: true }));
    document.querySelector<HTMLAnchorElement>('nav a[href="/service/"]')!.click();
    await leaving;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
    await complete;
    return module === document.querySelector(".academic-module-content");
  });
  expect(same).toBe(true);
  await expect(art).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".academic-module-content")).toHaveCSS("opacity", "1");
  await expect(page.locator("nav [data-selected]")).toHaveAttribute("href", "/publications/");
  await expect(page.locator(".astro-route-announcer")).toHaveCount(1);
});

test("the first press works before the site bundle arrives, then hands off only once", async ({ page }) => {
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  await page.route(/\/_astro\/Site\..*\.js$/, async route => {
    await gate;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const root = page.locator("html");
  try {
    await page.locator(".switch").click();
    await expect(root).not.toHaveAttribute("data-site-bound");
    await expect(root).toHaveAttribute("data-academic-preference", "night");
    await expect(root).toHaveAttribute("data-sky-fallback", "");
    await expect(root).toHaveAttribute("data-academic-theme", "night");
  } finally {
    resume();
  }
  await expect(root).toHaveAttribute("data-site-bound", "");
  await expect(root).toHaveAttribute("data-rendering", "");
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(root).not.toHaveAttribute("data-morning");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).not.toHaveAttribute("data-sky-fallback");
});

test("without idle callbacks the entry plays before a late WebGL handoff", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "requestIdleCallback");
    const events: string[] = [];
    Object.assign(window, { entryEvents: events });
    document.addEventListener("visual:entry", () => {
      events.push("entry:" + document.documentElement.dataset.moduleReveal);
    });
    document.addEventListener("animationstart", event => {
      if (event.animationName === "module-reveal") events.push((event.target as HTMLElement).classList[0]);
    });
    // Observe the real request without taking ownership of the canvas.
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement, kind: string, ...args: unknown[]
    ) {
      const context = Reflect.apply(get, this, [kind, ...args]);
      if (kind === "webgl2" && this.matches("#sky canvas") && !events.includes("webgl2")) {
        events.push("webgl2");
        Object.assign(window, { entryGL: context });
      }
      return context;
    } as typeof get;
  });
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const request = page.waitForRequest(/\/_astro\/engine\..*\.js$/);
  await page.route(/\/_astro\/engine\..*\.js$/, async route => {
    await gate;
    await route.continue();
  });
  const entry = ["entry:playing", "about-profile", "research", "about-details"];
  const events = () => page.evaluate(() => Reflect.get(window, "entryEvents") as string[]);
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await request;
    expect(await page.evaluate(() => "requestIdleCallback" in window)).toBe(false);
    await expect.poll(events).toEqual(entry);
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    await expect(page.locator(".about-bio")).toHaveCSS("opacity", "1");
    await expect(page.locator("html")).not.toHaveAttribute("data-rendering");
    expect(await events()).toEqual(entry);
  } finally {
    resume();
  }
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await expect(page.locator("#sky canvas")).toHaveCount(1);
  await expect(page.locator("#sky canvas")).toHaveCSS("opacity", "1");
  expect(await events()).toEqual([...entry, "webgl2"]);
  expect(await page.evaluate(() => {
    const gl = Reflect.get(window, "entryGL") as WebGL2RenderingContext | null;
    return !!gl && gl.canvas === document.querySelector("#sky canvas") && !gl.isContextLost();
  })).toBe(true);
});

test("cold entry starts after a paint and keeps all three motions", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("visual:entry", () => {
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      document.body.dataset.visibleStart = String(paint && performance.now() >= paint.startTime);
      const tracks = document.getAnimations().filter(a =>
        a instanceof CSSAnimation && a.animationName === "module-reveal");
      document.body.dataset.motion = tracks.map(a => a.effect?.getTiming().delay).join(",");
    });
  });
  await page.goto("/");
  await expect(page.locator("body")).toHaveAttribute("data-visible-start", "true");
  await expect(page.locator("body")).toHaveAttribute("data-motion", "0,125,245");
  await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
});

test("a cancelled mobile departure preserves the News gesture until the reader sees it", async ({ page }) => {
  await watchArrivals(page);
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/");
  await expect(page.locator("body")).toHaveAttribute("data-arrivals", "research/day");
  await page.evaluate(async () => {
    const departure = new Promise(resolve => document.addEventListener("visual:departure", resolve, { once: true }));
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
    await departure;
    const retained = new Promise(resolve => document.addEventListener("astro:after-swap", resolve, { once: true }));
    document.querySelector<HTMLAnchorElement>('nav a[href="/"]')!.click();
    await retained;
  });
  // Both deferred illustrations must survive the cancelled navigation.
  const body = page.locator("body");
  await page.locator('[data-heading-object="news"]').evaluate(el => el.scrollIntoView({ block: "end" }));
  await expect(body).toHaveAttribute("data-arrivals", "research/day news/day");
  await page.locator('[data-heading-object="experience"]').scrollIntoViewIfNeeded();
  await expect(body).toHaveAttribute("data-arrivals", "research/day news/day experience/day");
  await expect(page.locator("[data-preview]")).toHaveCount(0);
});

test("reselecting a tagged link keeps the current URL, history and illustration", async ({ page }) => {
  await page.goto("/publications/?utm_source=profile");
  await page.locator(".switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await page.locator(".object").click();
  await holdUntilCancelled(page);
  const result = await page.evaluate(async () => {
    const original = document.querySelector("main"), count = history.length;
    document.querySelector<HTMLAnchorElement>('nav a[href="/service/"]')!.click();
    await new Promise(resolve => setTimeout(resolve, 100));
    const retained = new Promise(resolve => document.addEventListener("astro:after-swap", resolve, { once: true }));
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
    await retained;
    return [document.querySelector("main") === original, location.search, history.length === count];
  });
  expect(result).toEqual([true, "?utm_source=profile", true]);
  await expect(page.locator(".object")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
});

test("the daylight margin stays fixed across pages and follows changes to the reading width", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const locate = gl.getUniformLocation, set = gl.uniform1f;
    const margins = new WeakSet<WebGLUniformLocation>();
    const values: number[] = [];
    gl.getUniformLocation = function (program, name) {
      const loc = locate.call(this, program, name);
      if (loc && name === "scenicMargin") margins.add(loc);
      return loc;
    };
    gl.uniform1f = function (loc, value) {
      if (loc && margins.has(loc)) values.push(value);
      set.call(this, loc, value);
    };
    Object.assign(window, { margins: values });
  });
  // Check the shader against the common reading edges, including the scrollbar.
  const readingMargin = () => page.locator("#main").evaluate(main => {
    const box = main.getBoundingClientRect();
    const style = getComputedStyle(main);
    return Math.min(box.left + parseFloat(style.paddingLeft),
      innerWidth - box.right + parseFloat(style.paddingRight));
  });
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const from = await readingMargin();
  await page.waitForFunction(start => {
    const values: number[] = Reflect.get(window, "margins");
    return Math.abs(values.at(-1)! - start) < 0.5;
  }, from);
  for (const [route, slug] of [["/service/", "service"], ["/", "about"]]) {
    await page.locator('nav a[href="' + route + '"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-page", slug);
    expect(await readingMargin()).toBeCloseTo(from, 1);
    const samples: number[] = await page.evaluate(() => Reflect.get(window, "margins"));
    expect(samples.every(value => Math.abs(value - from) < .5)).toBe(true);
  }
  // Still exercise the optical interpolation when the available space changes.
  await page.setViewportSize({ width: 1320, height: 900 });
  const to = await readingMargin();
  expect(to).toBeGreaterThan(from);
  await page.waitForFunction(target => {
    const values: number[] = Reflect.get(window, "margins");
    return Math.abs(values.at(-1)! - target) < 0.5;
  }, to);
  const values: number[] = await page.evaluate(() => Reflect.get(window, "margins"));
  expect(new Set(values.filter(n => n > from && n < to)).size).toBeGreaterThan(12);
  expect(Math.max(...values.slice(1).map((n, i) => Math.abs(n - values[i])))).toBeLessThan(10);
});
