import { expect, it } from "vitest";
import { browserChecks, parallelShards } from "../tools/pages-checks.mjs";

it("checks only the pages affected by ordinary content edits", () => {
  expect(browserChecks(["src/pages/index.astro"])).toBe("@about");
  expect(browserChecks(["src/components/Research.astro", "src/data/news.ts"])).toBe("@about");
  expect(browserChecks(["src/data/experience.ts"])).toBe("@experience");
  expect(browserChecks(["src/pages/service.astro"])).toBe("@service");
  expect(browserChecks(["src/data/publications.json", "src/components/Papers.astro"])).toBe("@publications");
  expect(browserChecks(["public/images/institutions/nju.png", "src/pages/index.astro"])).toBe("@experience|@about");
});

it("includes interactions for artwork and preserves edits from other commits", () => {
  const pattern = new RegExp(browserChecks(["src/scene/heading-objects.js", "src/pages/service.astro"]));
  expect(pattern.test("heading-art.spec.ts")).toBe(true);
  expect(pattern.test("@heading")).toBe(true);
  expect(pattern.test("@service")).toBe(true);
  expect(pattern.test("navigation-recovery.spec.ts")).toBe(false);
});

it("covers shared layout and page edits without pulling in unrelated renderers", () => {
  const about = ["src/pages/index.astro", "src/styles/layout.css"];
  const grep = browserChecks(about);
  expect(grep).toBe("@about|@layout");
  expect(parallelShards(grep)).toEqual(["1/2", "2/2"]);
  const bell = browserChecks([...about, "src/components/artwork/news.html",
    "src/scene/day-gestures.js", "src/scene/heading-objects.js", "src/styles/heading-art.css"]);
  const checks = new RegExp(bell);
  expect(checks.test("@layout")).toBe(true);
  expect(checks.test("heading-art.spec.ts")).toBe(true);
  expect(checks.test("navigation-recovery.spec.ts")).toBe(false);
  expect(browserChecks([...about, "src/interaction.ts"])).toBe(".*");
});

it("keeps page edits in one job and splits full checks across independent runners", () => {
  expect(parallelShards("")).toEqual([]);
  expect(parallelShards(browserChecks(["src/pages/index.astro"]))).toEqual([]);
  expect(parallelShards(browserChecks(["tests/browser/heading-art.spec.ts"]))).toHaveLength(2);
  expect(parallelShards(browserChecks(null))).toEqual(["1/4", "2/4", "3/4", "4/4"]);
  expect(parallelShards(browserChecks(["src/scene/engine.ts"]))).toHaveLength(4);
});

it("skips browser setup for documentation and unchanged releases", () => {
  expect(browserChecks([])).toBe("");
  expect(browserChecks(["README.md", "public/sky/CREDITS.txt", "public/sitemap.xml"])).toBe("");
});

it("falls back to the complete suite when the baseline or impact is uncertain", () => {
  expect(browserChecks(null)).toBe(".*");
  expect(browserChecks(["src/pages/index.astro", "src/interaction.ts"])).toBe(".*");
  expect(browserChecks(["package-lock.json"])).toBe(".*");
  expect(browserChecks(["src/new-feature.js"])).toBe(".*");
});
