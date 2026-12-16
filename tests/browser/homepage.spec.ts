import { test, expect } from "@playwright/test";
import fs from "node:fs";
const routes = ["/", "/experience/", "/publications/", "/service/"];
for (const path of routes)
  test("navigation, accessibility and layout " + path, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(path);
    await expect(page).toHaveTitle("Xiang Li (李翔)");
    await expect(page.locator("nav [aria-current]")).toHaveAttribute(
      "href",
      path,
    );
    await page.addScriptTag({
      content: fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
    });
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      return (
        await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
      ).violations.map((v) => v.id);
    });
    expect(violations).toEqual([]);
    for (const size of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 320, height: 700 },
    ]) {
      await page.setViewportSize(size);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  });
test("daytime inline links and glass controls keep their own typography", async ({ page }) => {
  await page.goto("/");
  const bio = page.locator(".about-bio");
  const link = bio.locator("a").first();
  const bodyWeight = await bio.evaluate(el => getComputedStyle(el).fontWeight);
  await expect(link).toHaveCSS("font-weight", bodyWeight);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await expect(link).toHaveCSS("text-shadow", "none");

  for (const path of ["/", "/publications/"]) {
    if (path !== "/") await page.goto(path);
    const action = page.locator("main button.glass-control").first();
    const anchor = page.locator("main a.glass-control").first();
    const ink = await action.evaluate(el => getComputedStyle(el).color);
    await expect(anchor).toHaveCSS("color", ink);
    await anchor.hover();
    await expect(anchor).toHaveCSS("color", ink);
  }
});

test("text tones follow the sky in both directions without changing typography", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const selectors = [
    ".about-identity h1", ".about-bio", ".about-bio a", ".about-news time",
    ".about-contact button", ".glass-nav a",
  ];
  const traces = await page.evaluate(async (selectors) => {
    await document.fonts.ready;
    const root = document.documentElement;
    const control = document.querySelector<HTMLButtonElement>(".theme-switch")!;
    const text = selectors.map(selector => document.querySelector(selector)!);
    const sample = () => text.map(element => {
      const style = getComputedStyle(element);
      return {
        color: style.color,
        font: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight].join(" "),
      };
    });
    const result = [];
    for (const mode of ["night", "day"]) {
      const frames = [sample()];
      const progress = new Set<string>();
      control.click();
      const deadline = performance.now() + 5000;
      do {
        await new Promise(requestAnimationFrame);
        const blend = root.style.getPropertyValue("--glass-night");
        if (parseFloat(blend) > 0 && parseFloat(blend) < 100) progress.add(blend);
        frames.push(sample());
      } while (
        performance.now() < deadline &&
        (root.dataset.academicTheme !== mode || root.style.getPropertyValue("--glass-night"))
      );
      result.push({ mode: root.dataset.academicTheme, frames, steps: progress.size });
    }
    return result;
  }, selectors);
  expect(traces.map(trace => trace.mode)).toEqual(["night", "day"]);
  for (const { frames, steps } of traces) {
    expect(steps).toBeGreaterThan(1);
    frames[0].forEach((start, i) => {
      const seen = frames.map(frame => frame[i]);
      expect(new Set(seen.map(sample => sample.font))).toEqual(new Set([start.font]));
      expect(seen.at(-1)?.color).not.toBe(start.color);
      expect(new Set(seen.map(sample => sample.color)).size).toBeGreaterThan(2);
    });
  }

  // Sample the full color ramp in one browser task, between renderer frames.
  const stops = await page.evaluate((selectors) => {
    const root = document.documentElement;
    const text = selectors.map(selector => document.querySelector(selector)!);
    const tones = [0, 44, 49, 54, 59, 64, 100].map(progress => {
      root.style.setProperty("--glass-night", `${progress}%`);
      return text.map(element => getComputedStyle(element).color);
    });
    root.style.removeProperty("--glass-night");
    return tones;
  }, selectors);
  for (let i = 0; i < selectors.length; i++)
    expect(new Set(stops.map(colors => colors[i])).size).toBe(stops.length);
});

test("daytime glass has a continuous outline and fixed reflection", async ({ page }) => {
  await page.goto("/");
  for (const control of [page.locator(".glass-nav"), page.getByRole("button", { name: "Copy email address" })]) {
    const edge = await control.evaluate(el => getComputedStyle(el).borderTopColor);
    await expect(control).toHaveCSS("border-bottom-color", edge);
    await expect(control).toHaveCSS("border-left-color", edge);
    await expect(control).toHaveCSS("border-width", "1px");
    expect(edge).not.toBe("rgba(0, 0, 0, 0)");
    const surface = await control.evaluate(el => getComputedStyle(el).backgroundImage);
    await control.hover({ position: { x: 9, y: 10 } });
    await expect(control).toHaveCSS("background-image", surface);
    const width = (await control.boundingBox())!.width;
    await control.hover({ position: { x: width - 12, y: 10 } });
    await expect(control).toHaveCSS("background-image", surface);
  }
  await page.goto("/publications/");
  await expect(page.locator("nav")).toHaveCSS("backdrop-filter", /blur/);
  await expect(page.locator(".pub-link.glass-control").first()).toHaveCSS("backdrop-filter", "none");
});

test("About centers the transparent portrait in a tighter crop", async ({ page }) => {
  await page.goto("/");
  const portrait = page.locator(".about-identity img");
  await expect(portrait).toHaveAttribute("src", "/images/lx-portrait.png");
  const fit = await portrait.evaluate((img: HTMLImageElement) => {
    const { width, height, left } = img.getBoundingClientRect();
    const frame = img.parentElement!.getBoundingClientRect();
    return {
      loaded: img.naturalWidth === 873 && img.naturalHeight === 800,
      ratioDifference: Math.abs(width / height - 873 / 800),
      enlarged: width > frame.width && height > frame.height,
      centerDifference: Math.abs(left + width / 2 - frame.left - frame.width / 2),
      overflow: getComputedStyle(img.parentElement!).overflow,
    };
  });
  expect(fit.loaded).toBe(true);
  expect(fit.ratioDifference).toBeLessThan(0.01);
  expect(fit.enlarged).toBe(true);
  expect(fit.centerDifference).toBeLessThan(1);
  expect(fit.overflow).toBe("hidden");
});

for (const theme of ["day", "night"] as const) {
  test("reload keeps the " + theme + " background while the sky starts", async ({ page }) => {
    await page.goto("/publications/");
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    if (theme === "night") {
      await page.locator(".switch").click();
      await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
    }

    const requests: string[] = [];
    page.on("request", request => requests.push(new URL(request.url()).pathname));
    let releaseScene!: () => void;
    const held = new Promise<void>(resolve => { releaseScene = resolve; });
    await page.route(/\/_astro\/engine\..*\.js$/, async route => {
      await held;
      await route.continue();
    });
    try {
      await page.reload({waitUntil: "domcontentloaded"});
      const root = page.locator("html");
      await expect(root).toHaveAttribute("data-academic-theme", theme);
      await expect(root).toHaveCSS("background-color", theme === "night" ? "rgb(8, 13, 24)" : "rgb(252, 252, 251)");
      await expect(root).toHaveCSS("background-image", "none");
      await expect(page.locator("meta[name=theme-color]")).toHaveAttribute("content", theme === "night" ? "#080d18" : "#fcfcfb");
      await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
      await expect(page.locator("#sky canvas")).toHaveCSS("opacity", "0");
    } finally {
      releaseScene();
    }
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    await expect(page.locator("#sky canvas")).toHaveCSS("opacity", "1");
    expect(requests).not.toContain("/sky/night.webp");
  });
}

test("a new visit starts in day mode even in a reused tab or dark OS", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await page.locator('nav a[href="/experience/"]').click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await page.goto("about:blank");
  await page.goto("/publications/");
  await expect(root).toHaveAttribute("data-academic-theme", "day");
});

test("soft white returns after a round trip through the procedural sky", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto("/publications/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  await expect(page.locator("nav")).toHaveCSS("backdrop-filter", /blur/);
  expect(requests.filter(path => path.startsWith("/sky/"))).toEqual([]);
});

test("ten BibTeX entries and email copy the original payload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: (s: string) => (document.body.dataset.copied = s) },
    });
  });
  await page.goto("/");
  await page.locator("[data-copy-email]").click();
  expect(await page.locator("body").getAttribute("data-copied")).toBe(
    await page.locator("[data-copy-email]").getAttribute("data-copy-email"),
  );
  await page.locator('nav a[href="/publications/"]').click();
  const buttons = page.locator("[data-copy-bib]");
  await expect(buttons).toHaveCount(10);
  for (const b of await buttons.all()) {
    await b.click();
    const text = await page
      .locator('[id="' + (await b.getAttribute("data-copy-bib")) + '"]')
      .textContent();
    expect(await page.locator("body").getAttribute("data-copied")).toBe(
      text!.trim(),
    );
  }
});
test("renderer and context persist across routes, back and rapid theme reversals", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    Object.assign(window, {
      originalCanvas: c,
      originalContext: c.getContext("webgl2"),
      originalMasthead: document.querySelector(".masthead--glass"),
    });
  });
  for (const path of routes.slice(1)) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await expect(page.locator("nav [aria-current=page]")).toHaveAttribute("href", path);
    await expect(
      page.locator("[data-heading-object] .heading-object-art:visible").first(),
    ).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/publications\/$/);
  const same = await page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    return (
      c === Reflect.get(window, "originalCanvas") &&
      c.getContext("webgl2") === Reflect.get(window, "originalContext") &&
      document.querySelector(".masthead--glass") === Reflect.get(window, "originalMasthead")
    );
  });
  expect(same).toBe(true);
  const b = page.locator(".switch");
  for (let i = 0; i < 3; i++) {
    await b.click();
    await page.waitForTimeout(100);
  }
  await expect(page.locator("html")).toHaveAttribute(
    "data-academic-theme",
    "night",
  );
  await page.locator(".object").focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".object")).toHaveAttribute(
    "aria-label",
    "Spin the Earth",
  );
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const ext = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!canvas || !ext) return false;
    // A slow runner may deliver the loss event after a fixed timer. Wait for
    // the actual context-loss state before explicitly restoring it.
    window.addEventListener("test:restore-webgl", () => ext.restoreContext(), { once: true });
    return new Promise<boolean>(resolve => {
      canvas.addEventListener("webglcontextlost", () => resolve(true), { once: true });
      ext.loseContext();
    });
  });
  if (lost) {
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-rendering",
      "",
    );
    await page.evaluate(() => window.dispatchEvent(new Event("test:restore-webgl")));
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  }
  expect(errors).toEqual([]);
});
test("a night navigation keeps its live sky at the document swap", async ({
  page,
}) => {
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const earth = page.locator(".heading-earth");
  const book = page.locator(".heading-object--book .heading-object-art:not(.heading-night-art)");
  await expect(book).toHaveCSS("opacity", "1");
  const hiddenArt = (el: Element) => {
    const { display, opacity } = getComputedStyle(el);
    return display === "none" || Number(opacity) < .02;
  };
  expect(await earth.evaluate(hiddenArt)).toBe(true);
  await page.locator(".switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await expect(earth).toHaveCSS("opacity", "1");
  expect(await book.evaluate(hiddenArt)).toBe(true);
  await page.evaluate(() => {
    document.addEventListener(
      "astro:after-swap",
      () => {
        const root = document.documentElement;
        document.body.dataset.swapSky = [
          root.dataset.academicTheme,
          root.hasAttribute("data-rendering"),
        ].join("/");
      },
      { once: true },
    );
  });
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-swap-sky",
    "night/true",
  );
});

test("the outgoing content clears before the destination appears", async ({ page }) => {
  await page.goto("/experience/");
  await page.evaluate(() => {
    let outgoing: { title: string; opacity: string; scroll: number };
    document.addEventListener("astro:before-swap", () => {
      const module = document.querySelector(".academic-module-content")!;
      outgoing = {
        title: module.querySelector("h1")!.textContent!.trim(),
        opacity: getComputedStyle(module).opacity,
        scroll: scrollY,
      };
    });
    document.addEventListener("astro:after-swap", () => {
      const module = document.querySelector(".academic-module-content")!;
      document.body.dataset.handoff = JSON.stringify({
        old: outgoing,
        incoming: module.querySelector("h1")!.textContent!.trim(),
        opacity: getComputedStyle(module).opacity,
      });
    });
    document.addEventListener("animationstart", event => {
      if (event.animationName !== "module-arrive") return;
      const module = event.target as HTMLElement;
      const fade = module.getAnimations().find(
        animation => animation instanceof CSSAnimation && animation.animationName === "module-arrive",
      )!;
      const time = fade.currentTime;
      fade.currentTime = 55;
      const early = Number(getComputedStyle(module).opacity);
      fade.currentTime = 150;
      const late = Number(getComputedStyle(module).opacity);
      fade.currentTime = time;
      document.body.dataset.arrivalGradient = String(early > 0 && early < late && late < 1);
    });
  });
  const module = page.locator(".academic-module-content");
  await page.locator('nav a[href="/publications/"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-handoff",
    JSON.stringify({ old: { title: "Experience", opacity: "0", scroll: 0 }, incoming: "Publications", opacity: "0" }));
  await expect(page.locator("body")).toHaveAttribute("data-arrival-gradient", "true");
  await expect(module).toHaveCSS("opacity", "1");
  await page.evaluate(() => scrollTo(0, 450));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(450);
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-handoff",
    JSON.stringify({ old: { title: "Publications", opacity: "0", scroll: 450 }, incoming: "Academic Service", opacity: "0" }));
  await expect(page.locator("body")).toHaveAttribute("data-arrival-gradient", "true");
  await expect(module).toHaveCSS("opacity", "1");
});

test("repeated reloads show the content immediately", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "module-reveal") document.documentElement.dataset.sawReveal = "";
    });
  });
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-saw-reveal", "");
  for (let refresh = 0; refresh < 3; refresh++) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal", "");
    await expect(page.locator("main > h1")).toHaveCSS("opacity", "1");
    await expect(page.locator("html")).not.toHaveAttribute("data-saw-reveal", "");
  }
});

test("closely spaced navigation clicks settle on the latest module", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const visited: string[] = [];
    const tap = (href: string) =>
      document.querySelector<HTMLAnchorElement>('nav a[href="' + href + '"]')!.click();
    document.addEventListener("astro:after-swap", () => {
      visited.push(location.pathname);
      document.body.dataset.visited = visited.join(" ");
      if (location.pathname === "/experience/") {
        setTimeout(() => tap("/publications/"), 25);
        setTimeout(() => tap("/service/"), 50);
      }
    });
  });
  await page.locator('nav a[href="/experience/"]').click();
  await expect(page).toHaveURL(/\/service\/$/);
  await expect(page.locator("body")).toHaveAttribute("data-visited", "/experience/ /service/");
});

test("reduced motion, disabled WebGL and a script-free article", async ({
  browser,
  baseURL,
}) => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const p = await reduced.newPage();
  await p.goto(baseURL + "/publications/");
  await p.waitForTimeout(500);
  expect(await p.locator("[data-rendering]").count()).toBe(0);
  await p.locator(".switch").click();
  await expect(p.locator("html")).toHaveAttribute(
    "data-academic-theme",
    "night",
  );
  await reduced.close();
  const disabled = await browser.newContext({ javaScriptEnabled: false });
  const q = await disabled.newPage();
  await q.goto(baseURL + "/publications/");
  await expect(q.locator(".pub-item")).toHaveCount(10);
  await q.locator("summary").first().click();
  await expect(q.locator("details[open] pre")).toContainText("@article");
  await disabled.close();
  const noGL = await browser.newContext();
  await noGL.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      k: string,
      ...args: unknown[]
    ) {
      return k.startsWith("webgl")
        ? null
        : Reflect.apply(get, this, [k, ...args]);
    } as typeof get;
  });
  const s = await noGL.newPage();
  await s.goto(baseURL + "/experience/");
  await expect(s.locator("html")).toHaveAttribute("data-quality", "static");
  await expect(s.locator("h1")).toContainText("Experience");
  await noGL.close();
});

test("tab title stays consistent during navigation and history traversal", async ({ page }) => {
  const title = "Xiang Li (李翔)";
  await page.goto("/");
  for (const path of routes.slice(1)) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", path);
    await expect(page).toHaveTitle(title);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/publications\/$/);
  await expect(page).toHaveTitle(title);
  await page.goForward();
  await expect(page).toHaveURL(/\/service\/$/);
  await expect(page).toHaveTitle(title);
});
