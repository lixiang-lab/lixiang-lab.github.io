import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("touch controls return to their resting pose after a tap @layout", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async () => undefined },
  }));
  await page.goto("/");
  await page.waitForSelector("html[data-site-bound]:not([data-module-reveal])");
  const checkTap = async (selector: string) => {
    const button = page.locator(selector).first();
    const pose = () => button.evaluate(node => {
      const css = getComputedStyle(node);
      return [css.transform, css.getPropertyValue("--glass-lift"), css.textDecorationLine];
    });
    const initial = await pose();
    await button.tap();
    await button.evaluate(async node => {
      await new Promise(requestAnimationFrame);
      await Promise.allSettled(node.getAnimations().map(a => a.finished));
    });
    await expect.poll(pose).toEqual(initial);
  };
  await checkTap("[data-copy-email]");
  await checkTap(".switch");
  await page.waitForSelector('html[data-academic-theme="night"]:not([data-twilight])');
  await page.locator('nav a[href="/publications/"]').tap();
  await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  await checkTap("[data-copy-bib]");
});

test("touch glass keeps its tint across scroll thresholds and turns @layout", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/publications/");
  await page.waitForSelector("html[data-site-bound]");
  await page.evaluate(() => document.fonts.ready);
  for (const mode of ["day", "night"]) {
    if (mode === "night") await page.locator(".switch").tap();
    await expect(page.locator("html")).toHaveAttribute("data-academic-theme", mode);
    const colors = await page.locator(".glass-nav,.theme-switch").evaluateAll(nodes =>
      nodes.map(node => getComputedStyle(node).backgroundColor));
    for (const [width, height, y] of [[390, 844, 16], [390, 844, 17], [390, 844, 260], [844, 390, 260], [390, 844, 0]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(offset => window.scrollTo(0, offset), y);
      await expect.poll(() => page.evaluate(() => {
        const article = document.querySelector(".academic-module-content")!;
        const buttons = Array.from(document.querySelectorAll(".glass-nav,.theme-switch"));
        const fallback = !CSS.supports("backdrop-filter", "blur(1px)") ||
          (CSS.supports("-webkit-backdrop-filter", "blur(1px)") && !CSS.supports("-webkit-touch-callout", "none"));
        const clear = !fallback || buttons.every(button => {
          const box = button.getBoundingClientRect();
          return !document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)
            .some(node => article.contains(node));
        });
        return { y: scrollY, clear, colors: buttons.map(node => getComputedStyle(node).backgroundColor) };
      })).toEqual({ y, clear: true, colors });
    }
  }
});
