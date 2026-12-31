import { test, expect, type Page } from "@playwright/test";

async function checkSingleThemeHandler(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    let count = 0;
    document.addEventListener("visual:theme", () => {
      document.body.dataset.toggleCount = String(++count);
    });
  });
  await page.locator(".switch").click();
  await expect(page.locator("body")).toHaveAttribute("data-toggle-count", "1");
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
}

test("a different entry module forces a clean destination document", async ({ page }) => {
  await page.route("**/service/", async route => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(/(<script[^>]+src="[^"]*Site[^"]+\.js)"/, '$1?release=other"');
    expect(body).not.toBe(html);
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => Reflect.set(window, "previousDocument", true));
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator("main h1")).toContainText("Academic Service");
  expect(await page.evaluate(() => Reflect.has(window, "previousDocument"))).toBe(false);
  await checkSingleThemeHandler(page);
});

test("the former Experience URL opens the visible section on About", { tag: "@experience" }, async ({ page }) => {
  await page.goto("/experience/", { waitUntil: "commit" });
  await expect(page).toHaveURL("/#experience");
  await expect(page.locator('nav [aria-current="page"]')).toHaveAttribute("href", "/");
  await expect(page.locator('[data-heading-object="experience"]')).toBeInViewport();
  await expect(page.locator("#experience")).toContainText("Experience");
});

test("an existing tab receiving a second bootstrap recovers once", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = document.querySelector<HTMLScriptElement>('body script[type="module"][src]')!.src + "?release=new";
    document.body.append(script);
  });
  await expect.poll(() => page.evaluate(() =>
    (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type
  ).catch(() => "")).toBe("reload");
  await checkSingleThemeHandler(page);
});
