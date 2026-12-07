import { test, expect } from "@playwright/test";
import fs from "node:fs";
const routes = ["/", "/experience/", "/publications/", "/service/"];
for (const path of routes)
  test("navigation, accessibility and layout " + path, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(path);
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
      await expect(root).toHaveCSS("background-color", theme === "night" ? "rgb(14, 27, 43)" : "rgb(252, 252, 251)");
      await expect(root).toHaveCSS("background-image", "none");
      await expect(page.locator("meta[name=theme-color]")).toHaveAttribute("content", theme === "night" ? "#101a30" : "#fcfcfb");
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

test("soft white returns after a round trip through the live galaxy", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto("/publications/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  expect(requests.some(path => path === "/sky/galaxy-1024.webp")).toBe(true);
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  await expect(page.locator("nav")).toHaveCSS("backdrop-filter", /blur/);
  expect(requests.filter(path => /\/sky\/(?:cloud-volume|day[.-])/.test(path))).toEqual([]);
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
  const lost = await page.evaluate(() => {
    const g = document.querySelector("canvas")?.getContext("webgl2");
    const ext = g?.getExtension("WEBGL_lose_context");
    if (!ext) return false;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 500);
    return true;
  });
  if (lost) {
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-rendering",
      "",
    );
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

test("higher content comes into focus before lower content", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.addEventListener("astro:after-swap", () => {
      const module = document.querySelector(".academic-module-content")!;
      const main = document.getElementById("main")!;
      const focusedRows = module.getAnimations({ subtree: true }).flatMap(animation => {
        const effect = animation.effect;
        if (!(effect instanceof KeyframeEffect) || !effect.target) return [];
        const first = effect.getKeyframes()[0];
        return first.filter === "blur(2px)" && typeof first.transform === "string"
          ? [{ animation, element: effect.target, delay: Number(effect.getTiming().delay),
              offset: new DOMMatrixReadOnly(first.transform).m42 }]
          : [];
      }).sort((a, b) => a.delay - b.delay);
      const upper = focusedRows[0];
      const lower = focusedRows.at(-1);
      const blurAt = (row: NonNullable<typeof upper>, elapsed: number) => {
        const before = row.animation.currentTime;
        row.animation.currentTime = elapsed;
        const blur = parseFloat(getComputedStyle(row.element).filter.slice(5)) || 0;
        row.animation.currentTime = before;
        return blur;
      };
      document.body.dataset.moduleLift = String(Boolean(
        upper && lower && upper.offset > 0 && upper.offset <= 7 &&
        lower.delay > upper.delay &&
        blurAt(upper, upper.delay + 360) < 0.1 &&
        blurAt(lower, upper.delay + 360) > 0.1 &&
        module.contains(main) && module.contains(main.lastElementChild) &&
        module.contains(document.querySelector(".sky-credit")) &&
        !module.contains(document.querySelector(".glass-nav")),
      ));
    });
  });
  for (const path of [...routes.slice(1), "/"]) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", path);
    await expect(page.locator("body")).toHaveAttribute("data-module-lift", "true");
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
