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

for (const theme of ["day", "night"] as const) {
  test("reload keeps the " + theme + " background while the sky starts", async ({ page }) => {
    await page.goto("/robots.txt");
    await page.evaluate(value => sessionStorage.setItem("academic-theme", value), theme);
    await page.goto("/publications/");
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");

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
      await expect(root).toHaveCSS("background-color", theme === "night" ? "rgb(14, 27, 43)" : "rgb(247, 245, 241)");
      await expect(root).toHaveCSS("background-image", "none");
      await expect(page.locator("meta[name=theme-color]")).toHaveAttribute("content", theme === "night" ? "#101a30" : "#f7f5f1");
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

test("ivory paper returns after a round trip through the live galaxy", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto("/publications/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await expect(root).toHaveCSS("background-color", "rgb(247, 245, 241)");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  expect(requests.some(path => path === "/sky/galaxy-1024.webp")).toBe(true);
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).toHaveCSS("background-color", "rgb(247, 245, 241)");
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
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    Object.assign(window, {
      originalCanvas: c,
      originalContext: c.getContext("webgl2"),
    });
  });
  for (const path of routes.slice(1)) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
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
      c.getContext("webgl2") === Reflect.get(window, "originalContext")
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
});
test("a night navigation keeps its live sky at the document swap", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("academic-theme", "night"),
  );
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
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
