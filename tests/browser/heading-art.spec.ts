import { test, expect } from "@playwright/test";

const cases = [
  {
    kind: "lamp",
    route: "/",
    day: ".heading-lamp-light",
    dayMs: 1060,
    night: ".heading-night-art .heading-lamp-light",
    nightMs: 1060,
  },
  {
    kind: "newspaper",
    route: "/",
    day: ".heading-news-leaf",
    dayMs: 860,
    night: ".heading-comet-flow",
    nightMs: 3200,
  },
  {
    kind: "clock",
    route: "/experience/",
    day: ".heading-clock-minute",
    dayMs: 3330,
    night: ".heading-galaxy-rotor",
    nightMs: 2730,
  },
  {
    kind: "book",
    route: "/publications/",
    day: ".heading-book-hinge",
    dayMs: 890,
    night: ".heading-earth-globe",
    nightMs: 9000,
  },
  {
    kind: "seal",
    route: "/service/",
    day: ".heading-seal-stamp",
    dayMs: 780,
    night: ".heading-dish-pivot",
    nightMs: 3500,
  },
];
for (const art of cases) {
  test(art.kind + " preserves its two authored actions", async ({ page }) => {
    await page.goto(art.route);
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "", { timeout: 15000 });
    const button = page.locator('[data-heading-object="' + art.kind + '"]');
    await expect(button).toBeEnabled();
    if (art.kind !== "clock")
      await expect(button).toHaveAttribute("aria-pressed", "false");
    // Capture the actual animations in the input event. A busy CI renderer can
    // finish a short transition before the next Playwright round trip.
    const captureDuration = (selector: string) => button.evaluate((node, selector) => {
      const layer = node.querySelector(selector)!;
      node.addEventListener("click", () => {
        const times = layer.getAnimations().map(a => a.effect?.getTiming().duration);
        node.setAttribute("data-test-durations", JSON.stringify(times));
      }, { once: true });
    }, selector);
    await captureDuration(art.day);
    await button.click();
    const dayDurations = await button.getAttribute("data-test-durations");
    expect(JSON.parse(dayDurations ?? "[]")).toContain(art.dayMs);
    await page.locator(".switch").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-academic-theme",
      "night",
    );
    await page.waitForFunction(() => !document.documentElement.style.getPropertyValue("--glass-night"));
    if (art.kind === "lamp") await button.press("Space"); // Extinguish the lamp carried from daylight.
    if (art.kind === "book") {
      const globe = button.locator("canvas");
      await expect(globe).toHaveAttribute("data-earth-ready", "");
      const pixels = () => globe.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
      const before = await pixels();
      await button.press("Space");
      await expect.poll(pixels).not.toBe(before);
    } else {
      await captureDuration(art.night);
      await button.press("Space");
      const nightDurations = await button.getAttribute("data-test-durations");
      expect(JSON.parse(nightDurations ?? "[]")).toContain(art.nightMs);
      if (art.kind === "seal") {
        const delays = await button
          .locator(".heading-dish-waves use")
          .evaluateAll((nodes) =>
            nodes.map((n) => getComputedStyle(n).animationDelay),
          );
        expect(delays).toEqual(["0s", "0.45s", "0.9s", "1.35s", "1.8s"]);
      }
    }
  });

  test(art.kind + " stays still on mouse entry in both themes", async ({ page }) => {
    await page.goto(art.route);
    const button = page.locator('[data-heading-object="' + art.kind + '"]');
    await expect(button).toBeEnabled();
    const hasAnimation = (selector: string, duration: number) =>
      button.locator(selector).first().evaluate((node, ms) =>
        node.getAnimations().some(animation => animation.effect?.getTiming().duration === ms),
      duration);
    await button.hover();
    expect(await hasAnimation(art.day, art.dayMs)).toBe(false);
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    await page.locator(".switch").click();
    await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
    if (art.kind === "book") {
      const globe = button.locator("canvas");
      await expect(globe).toHaveAttribute("data-earth-ready", "");
      const pixels = () => globe.evaluate(el => (el as HTMLCanvasElement).toDataURL());
      const before = await pixels();
      await button.hover();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await pixels()).toBe(before);
    } else {
      await button.hover();
      expect(await hasAnimation(art.night, art.nightMs)).toBe(false);
    }
  });
}
