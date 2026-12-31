import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

type Fault = "stale" | "offline-once" | "late-stale";

async function checkRecovery(page: Page, fault: Fault) {
  await page.goto("/");
  await page.waitForSelector("html[data-touch-sky][data-site-bound]");
  const documents: string[] = [];
  page.on("request", request => {
    if (request.resourceType() === "document") documents.push(request.url());
  });

  const probe = await page.evaluateHandle(fault => {
    const nav = document.querySelector(".glass-nav");
    const sky = document.querySelector("#sky canvas");
    const swaps: string[] = [];
    const requests: string[] = [];
    let signal: AbortSignal | undefined;
    let done: Promise<void> | undefined;
    let startedInTwilight = false;
    let staleResponses = 0;
    let waiting = false;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    document.addEventListener("astro:after-swap", () => swaps.push(location.pathname));
    document.addEventListener("astro:before-preparation", event => {
      if (event.to.pathname !== "/service/" || signal) return;
      signal = event.signal;
      startedInTwilight = document.documentElement.hasAttribute("data-twilight");
      const load = event.loader;
      event.loader = () => (done = load());
    });

    // Only inject faults into the original navigation. A viewport prefetch
    // or another destination must never consume a test response.
    const fetchPage = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (!signal || !init?.signal || url.pathname !== "/service/" ||
          (init.method ?? "GET") !== "GET") return fetchPage(input, init);
      requests.push(init.cache ?? "default");
      if (requests.length === 1 && fault === "offline-once") throw new TypeError("Failed to fetch");
      if (requests.length > 1 && fault !== "late-stale") return fetchPage(input, init);

      const response = await fetchPage(input, init);
      const html = await response.text();
      const old = html.replace(/(<script[^>]+src="[^"]*Site[^"]+\.js)"/, '$1?release=old"');
      if (old === html) throw new Error("Missing Site entry in the test fixture");
      // The bytes have arrived, but a newer navigation can win before the
      // recheck hands this still-incompatible document back to the router.
      if (requests.length === 2) {
        waiting = true;
        await gate;
      }
      const stale = new Response(old, { headers: { "Content-Type": "text/html" } });
      Object.defineProperty(stale, "url", { value: response.url });
      staleResponses++;
      return stale;
    };
    return {
      waiting: () => waiting,
      async start() {
        document.querySelector<HTMLButtonElement>(".switch")!.click();
        await new Promise(requestAnimationFrame);
        document.querySelector<HTMLAnchorElement>('nav a[href="/service/"]')!.click();
      },
      async finish() {
        release();
        await done;
        await new Promise(requestAnimationFrame);
        return {
          requests, swaps, staleResponses, startedInTwilight, aborted: signal?.aborted,
          intact: !!nav && !!sky && nav === document.querySelector(".glass-nav") &&
            sky === document.querySelector("#sky canvas"),
          next: sessionStorage.getItem("academic-next"),
        };
      },
    };
  }, fault);

  await probe.evaluate(state => state.start());
  const superseded = fault === "late-stale";
  if (superseded) {
    await page.waitForFunction(state => state.waiting(), probe, { timeout: 10000 });
    await page.locator('nav a[href="/publications/"]').tap();
  }
  const path = superseded ? "/publications/" : "/service/";
  await page.waitForURL(path, { timeout: 10000 });
  expect(await probe.evaluate(state => state.finish())).toEqual({
    requests: ["default", "reload"], swaps: [path], startedInTwilight: true,
    staleResponses: fault === "offline-once" ? 0 : superseded ? 2 : 1,
    aborted: superseded, intact: true, next: null,
  });
  await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", path);
  await expect(page.locator("nav [data-selected]")).toHaveAttribute("href", path);
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("[aria-busy], [data-twilight], [data-module-phase]")).toHaveCount(0);
  expect(documents).toEqual([]);
}

test("tablet revalidates a stale entry during dusk and keeps the glass and sky", async ({ page }) => {
  await checkRecovery(page, "stale");
});

test("tablet recovers from one failed route request without a document navigation", async ({ page }) => {
  await checkRecovery(page, "offline-once");
});

test("a late incompatible tablet recheck cannot reload over Publications", async ({ page }) => {
  await checkRecovery(page, "late-stale");
});

test("a repeated tablet visit keeps the shell and updates page metadata and history", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("html[data-touch-sky][data-site-bound]");
  const shell = await page.evaluateHandle(() => {
    const canvas = document.querySelector("#sky canvas");
    const router = document.querySelector('script[src*="ClientRouter"]');
    const nav = document.querySelector(".glass-nav");
    return () => canvas === document.querySelector("#sky canvas") &&
      router === document.querySelector('script[src*="ClientRouter"]') && nav === document.querySelector(".glass-nav");
  });
  for (const path of ["/service/", "/publications/", "/", "/service/"]) {
    await page.locator('nav a[href="' + path + '"]').tap();
    await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", path);
    expect(await shell.evaluate(check => check())).toBe(true);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://lixiang-lab.github.io" + path);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://lixiang-lab.github.io" + path);
    await expect(page.locator('meta[name="google-site-verification"]')).toHaveCount(path === "/" ? 2 : 1);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await expect(page.locator('head link[rel="stylesheet"]')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute("data-page", path.split("/")[1] || "about");
  }
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("data-page", "about");
  await page.goForward();
  await expect(page.locator("html")).toHaveAttribute("data-page", "service");
  await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", "/service/");
});

test("a confirmed incompatible tablet build uses one clean document and restores night", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("html[data-touch-sky][data-site-bound]");
  const documents: string[] = [];
  page.on("request", r => { if (r.resourceType() === "document") documents.push(new URL(r.url()).pathname); });
  await page.evaluate(() => {
    const get = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const response = await get(input, init);
      if (!init?.signal || new URL(response.url).pathname !== "/publications/") return response;
      const html = (await response.text()).replace(/(href="[^"]+\.css)"/, '$1?release=new"');
      sessionStorage.setItem("fixture-count", String(Number(sessionStorage.getItem("fixture-count")) + 1));
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    };
    document.querySelector<HTMLButtonElement>(".switch")!.click();
    document.querySelector<HTMLAnchorElement>('nav a[href="/publications/"]')!.click();
  });
  await page.waitForURL("**/publications/");
  await page.waitForSelector("html[data-site-bound][data-academic-theme=night]");
  expect(await page.evaluate(() => sessionStorage.getItem("fixture-count"))).toBe("2");
  expect(documents).toEqual(["/publications/"]);
  await expect(page.locator('nav [aria-current]')).toHaveAttribute("href", "/publications/");
  await page.locator(".switch").tap();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "day");
});
