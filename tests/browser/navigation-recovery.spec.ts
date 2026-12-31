import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 });

const service = 'nav a[href="/service/"]';
const publications = 'nav a[href="/publications/"]';

test.describe("desktop mouse navigation", () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false, deviceScaleFactor: 1 });

  for (const theme of ["day", "night"]) {
    test(`rapid ${theme} visits share pending reads and reuse the main pages`, async ({ page }) => {
      // Exercise the cold path even after waiting for the night sky.
      await page.addInitScript(() => Object.defineProperty(navigator, "connection", {
        configurable: true, value: { saveData: true },
      }));
      await page.goto("/");
      await page.waitForSelector("html[data-site-bound]:not([data-touch-sky])");
      if (theme === "night") {
        await page.locator(".switch").click();
        await page.waitForSelector('html[data-academic-theme="night"]:not([data-twilight])');
      }
      const probe = await page.evaluateHandle(() => {
        const nav = document.querySelector("nav");
        const sky = document.querySelector("#sky canvas");
        const visits: string[] = [];
        const reads: { path: string; at: number }[] = [];
        let release!: () => void;
        const gate = new Promise<void>(resolve => { release = resolve; });
        const get = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const path = new URL(input instanceof Request ? input.url : String(input), location.href).pathname;
          if (init?.signal && ["/", "/publications/", "/service/"].includes(path)) {
            reads.push({ path, at: performance.now() });
            if (path === "/publications/") await gate;
          }
          return get(input, init);
        };
        document.addEventListener("astro:after-swap", () => visits.push(location.pathname));
        return { release, reads, visits, intact: () => nav === document.querySelector("nav") &&
          sky === document.querySelector("#sky canvas") };
      });
      const paper = page.locator(publications);
      await paper.click();
      await page.locator(service).click();
      await expect(page.locator("html")).toHaveAttribute("data-page", "service");
      await paper.click();
      await expect(paper).toHaveAttribute("aria-busy", "true");
      await probe.evaluate(s => s.release());
      await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
      await page.locator(service).click();
      await expect(page.locator("html")).toHaveAttribute("data-page", "service");
      expect(await probe.evaluate(s => s.visits)).toEqual(["/service/", "/publications/", "/service/"]);
      // Publications shares its pending read and Service reuses its completed one.
      expect(await probe.evaluate(s => s.reads.map(r => r.path))).toEqual(["/publications/", "/service/"]);
      await page.evaluate(async () => {
        const links = document.querySelectorAll<HTMLAnchorElement>("nav a");
        // Finish on About, even when the number of tabs changes.
        const rounds = Math.ceil(80 / links.length);
        for (let i = 0; i <= rounds * links.length; i++) {
          const link = links[i % links.length];
          link.click();
          if (!link.hasAttribute("data-selected")) throw Error("Missed selection: " + link.pathname);
          await new Promise(resolve => setTimeout(resolve, 17));
        }
      });
      await expect(page).toHaveURL("/", { timeout: 1600 });
      await expect(page.locator("html")).toHaveAttribute("data-page", "about", {timeout: 1600});
      await paper.click();
      await expect(page.locator("html")).toHaveAttribute("data-page", "publications", {timeout: 1600});
      await expect(page.locator("nav [aria-current][data-selected]")).toHaveAttribute("href", "/publications/");
      await expect(page.locator("nav [aria-busy]")).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-academic-theme", theme);
      // 17 ms is a minimum delay, not a deadline. On a software renderer
      // the burst can outlive the 30 s cache. No fresh page may be re-read.
      const lastRead = new Map([["/", 0]]);
      for (const { path, at } of await probe.evaluate(s => s.reads)) {
        const previous = lastRead.get(path);
        if (previous !== undefined) {
          expect(at - previous, `premature read of ${path} at ${Math.round(at)} ms`).toBeGreaterThanOrEqual(30_000);
        }
        lastRead.set(path, at);
      }
      expect(await probe.evaluate(s => s.intact())).toBe(true);
      await page.goBack();
      await expect(page.locator("html")).toHaveAttribute("data-page", "about");
    });
  }

  test("a warmed desktop switches on each turn without waiting for a quiet interval", async ({ page }) => {
    const ready = ["/publications/", "/service/"].map(path => page.waitForResponse(
      response => response.request().resourceType() === "fetch" && new URL(response.url()).pathname === path,
    ));
    await page.goto("/?source=profile");
    for (const response of await Promise.all(ready)) await response.finished();
    await page.waitForLoadState("networkidle");
    const result = await page.evaluate(async () => {
      const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("nav a"));
      const pending: string[] = [];
      const reads: string[] = [];
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        if (init?.signal) reads.push(String(input));
        return fetch(input, init);
      };
      const swaps: string[] = [];
      document.addEventListener("astro:after-swap", () => swaps.push(location.pathname));
      for (let i = 1; i <= 20; i++) {
        const target = links[i % links.length];
        target.click();
        // Yield to the router, without depending on frame timing or GPU speed.
        await new Promise(resolve => setTimeout(resolve, 0));
        if (!target.matches("[data-selected][aria-current=page]") || location.pathname !== target.pathname)
          pending.push(target.pathname);
      }
      return { pending, reads, swaps };
    });
    expect(result.pending).toEqual([]);
    expect(result.reads).toEqual([]);
    expect(result.swaps).toHaveLength(20);
  });

  test("return visits use the current article while a single 30-second recheck is pending", async ({ page }) => {
    // Hold browser time still while the driver talks to the page. Advance
    // only the site's clock, without waiting half a minute on the runner.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const start = new Date("2025-01-01T00:00:00Z");
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 5000));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-site-bound", "");
    let reads = 0;
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(url => url.pathname === "/", async route => {
      reads++;
      await held;
      await route.continue();
    });
    async function visit(path: string) {
      await page.locator(`nav a[href="${path}"]`).evaluate((a: HTMLAnchorElement) => a.click());
      await expect(page.locator("html")).toHaveAttribute("data-page", path === "/" ? "about" : "service");
    }
    await visit("/service/");
    await page.clock.fastForward(29_999);
    await visit("/");
    expect(reads).toBe(0);
    await visit("/service/");
    await page.clock.fastForward(1);
    try {
      await visit("/");
      await expect.poll(() => reads).toBe(1);
      await visit("/service/");
      await visit("/");
      expect(reads).toBe(1);
    } finally {
      release();
    }
  });
});

for (const theme of ["day", "night"]) {
  test(`a phone accepts the next tap after sustained rapid navigation in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForSelector("html[data-touch-sky][data-site-bound]");
    if (theme === "night") {
      await page.locator(".switch").tap();
      await page.waitForSelector('html[data-academic-theme="night"]:not([data-twilight])');
    }
    // Automation can disable the browser's normal history rate limit.
    // Count writes directly so redundant scroll saves also fail in CI.
    const burst = await page.evaluate(async () => {
      const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("nav a"));
      let pushes = 0, saves = 0, missed = 0, mismatches = 0;
      const push = history.pushState.bind(history);
      const save = history.replaceState.bind(history);
      history.pushState = (...args) => { pushes++; push(...args); };
      history.replaceState = (...args) => { saves++; save(...args); };
      document.addEventListener("astro:after-swap", () => {
        if (document.documentElement.dataset.page !== (location.pathname.split("/")[1] || "about") ||
            document.querySelector<HTMLAnchorElement>("nav [aria-current]")?.pathname !== location.pathname) mismatches++;
      });
      const start = performance.now();
      const last = Math.ceil(110 / links.length) * links.length + links.findIndex(link => link.pathname === "/publications/");
      for (let i = 1; i <= last; i++) {
        const link = links[i % links.length];
        link.click();
        if (!link.hasAttribute("data-selected")) missed++;
        await new Promise(resolve => setTimeout(resolve, 15));
      }
      return { pushes, saves, missed, mismatches, elapsed: performance.now() - start };
    });
    expect(burst.missed).toBe(0);
    expect(burst.mismatches).toBe(0);
    expect(burst.saves).toBe(0);
    expect(burst.pushes).toBeLessThanOrEqual(15 + Math.ceil(burst.elapsed / 400));
    await expect(page).toHaveURL(/\/publications\/$/, {timeout: 1800});
    await page.locator('nav a[href="/service/"]').tap();
    await expect(page).toHaveURL(/\/service\/$/, {timeout: 1800});
    await expect(page.locator("nav [aria-current][data-selected]")).toHaveAttribute("href", "/service/");
    await expect(page.locator("main h1")).toContainText("Academic Service");
    await expect(page.locator("nav [aria-busy]")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-academic-theme", theme);
    await page.goBack();
    await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  });
}

async function holdFirstVisit(page: Page) {
  await page.goto("/");
  await page.waitForSelector("html:is([data-rendering],[data-touch-sky])[data-site-bound]");
  await page.locator(".switch").tap();
  await page.waitForFunction(() => document.documentElement.dataset.academicTheme === "night" &&
    !document.documentElement.style.getPropertyValue("--glass-night"));

  return page.evaluateHandle(() => {
    const canvas = document.querySelector("#sky canvas");
    const swaps: string[] = [];
    const visits: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let first: AbortSignal | undefined;
    let done: Promise<void> | undefined;
    document.addEventListener("astro:after-swap", () => swaps.push(location.pathname));
    document.addEventListener("astro:before-preparation", event => {
      if (event.to.pathname !== "/publications/") return;
      visits.push(performance.now());
      if (first) return;
      first = event.signal;
      const load = event.loader;
      event.loader = () => {
        done = load();
        return done;
      };
    });
    // The article transfer outlives its first visit. Only gate the requested
    // article, not a viewport prefetch or a different destination.
    const fetchPage = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (!first || !init?.signal || url.pathname !== "/publications/") return fetchPage(input, init);
      const response = await fetchPage(input, { ...init, signal: null });
      await gate;
      return response;
    };
    return {
      visits,
      release,
      async finish() {
        release();
        await done;
        await new Promise(requestAnimationFrame);
        return {
          swaps, attempts: visits.length, cancelled: first?.aborted,
          sameCanvas: canvas === document.querySelector("#sky canvas"),
          current: document.querySelector("nav [aria-current]")?.getAttribute("href"),
          selected: document.querySelector("nav [data-selected]")?.getAttribute("href"),
          next: sessionStorage.getItem("academic-next"),
        };
      },
    };
  });
}

async function verifyArrival(page: Page, visit: Awaited<ReturnType<typeof holdFirstVisit>>, path: string) {
  await page.waitForURL(path, { timeout: 10000 });
  expect(await visit.evaluate(state => state.finish())).toEqual({
    swaps: [path], attempts: 1, cancelled: path !== "/publications/", sameCanvas: true, current: path, selected: path, next: null,
  });
  await expect(page.locator("nav [aria-busy]")).toHaveCount(0);
  const root = page.locator("html");
  await expect(root).not.toHaveAttribute("data-module-phase");
  await expect(root).not.toHaveAttribute("data-astro-transition");
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator(".academic-module-content")).toHaveCSS("opacity", "1");
}

test("fast and spaced tablet taps share a single pending request", async ({ page }) => {
  const visit = await holdFirstVisit(page);
  const link = page.locator(publications);
  // Dispatch the pair in one task, independent of the renderer's frame rate.
  expect(await visit.evaluate(state => {
    const link = document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!;
    link.click();
    link.click();
    return state.visits.length;
  })).toBe(1);
  await page.waitForFunction(state => performance.now() - state.visits[0] > 520, visit);
  await link.tap();
  await expect(link).toHaveAttribute("aria-busy", "true");
  expect(await visit.evaluate(state => state.visits.length)).toBe(1);
  await visit.evaluate(state => state.release());
  await verifyArrival(page, visit, "/publications/");
});

test("a slow tablet request starts before a header listener and survives the former retry deadline", async ({ page }) => {
  const visit = await holdFirstVisit(page);
  await page.locator(".masthead--glass").evaluate(header => header.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
  }, { once: true }));
  await page.locator(publications).tap();
  await page.waitForFunction(state => performance.now() - state.visits[0] > 2200, visit);
  await expect(page.locator(publications)).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", "/");
  await expect(page.locator(".academic-module-content")).toHaveCSS("opacity", "1");
  expect(await visit.evaluate(state => state.visits.length)).toBe(1);
  await visit.evaluate(state => state.release());
  await verifyArrival(page, visit, "/publications/");
});

test("a newer tablet destination stays selected after the old retry deadline and late response", async ({ page }) => {
  const visit = await holdFirstVisit(page);
  await page.locator(publications).tap();
  await page.waitForFunction(state => state.visits.length > 0, visit);
  await page.locator(service).tap();
  await page.waitForFunction(state => performance.now() - state.visits[0] > 1950, visit);
  await verifyArrival(page, visit, "/service/");
});

test("returning quickly to a tablet article reuses its source and starts a fresh drawing", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("html[data-touch-sky][data-site-bound]");
  const probe = await page.evaluateHandle(() => {
    const loads: string[] = [];
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (init?.signal) loads.push(new URL(input instanceof Request ? input.url : String(input), location.href).pathname);
      return original(input, init);
    };
    return { loads, nav: document.querySelector("nav"), sky: document.querySelector("#sky") };
  });
  const paper = page.locator(publications);
  await page.locator(".switch").tap();
  await paper.tap();
  await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  await page.locator("main").evaluate(article => { article.dataset.oldVisit = ""; });
  await page.locator(service).tap();
  await expect(page.locator("html")).toHaveAttribute("data-page", "service");
  await paper.tap();
  await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  await expect(page.locator("main")).not.toHaveAttribute("data-old-visit");
  await expect(page.locator('[data-heading-object="publications"]')).toHaveAttribute("data-preview", "night");
  expect(await probe.evaluate(value => ({
    loads: value.loads, intact: value.nav === document.querySelector("nav") && value.sky === document.querySelector("#sky"),
  }))).toEqual({ loads: ["/publications/", "/service/"], intact: true });
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("data-page", "service");
  await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", "/service/");
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("[aria-busy], [data-module-phase], [data-twilight]")).toHaveCount(0);
});
