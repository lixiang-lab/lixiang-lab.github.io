import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { matchesGlob } from "node:path/posix";

// Playwright matches both spec names and test tags. Select the union for
// multi-page edits. Unrecognised changes always run the full suite.
const full = ".*";
const groups = [
  ["@about", ["src/pages/index.astro", "src/components/{Profile,Research,News,NewsList}.astro", "src/data/{research,news}.ts", "src/data/portrait.ts", "public/images/lx-portrait*"]],
  ["@experience", ["src/pages/experience.astro", "src/components/Experience.astro", "src/data/experience.ts", "public/images/institutions/*"]],
  ["@service", ["src/pages/service.astro", "src/components/ServiceList.astro", "src/data/service.ts"]],
  ["@publications", ["src/pages/publications.astro", "src/data/publications.json", "src/components/Papers.astro", "src/styles/publications.css"]],
  ["@about|@experience|@service", ["src/components/InlineIcon.astro"]],
  // Layout includes type, links, the sticky nav and all page grids.
  // Rendering, routing and theme logic still fall back to the full suite.
  ["@layout", ["src/styles/layout.css"]],
  ["heading-art\\.spec\\.ts|@heading", [
    "src/components/HeadingMark.astro", "src/components/artwork/*", "src/styles/heading-art.css",
    "src/scene/{day-gestures,night-gestures,observatory-night,review-day,heading-objects}.js",
  ]],
  ["(sky-motion|touch-sky|homepage|module-continuity)\\.spec\\.ts", [
    "src/scene/daylight*.webp", "src/scene/starlight*.webp", "src/styles/{sky-still,touch-sky}.css",
  ]],
  // These changes don't touch a rendered page or its interaction logic.
  ["", [
    "README.md", "LICENSE", ".gitignore", ".github/**", "tools/*", "tests/*.test.ts",
    "public/sky/CREDITS.txt", "public/*.txt", "public/*.xml", "src/data/metadata.ts",
    "public/images/LX*", "public/images/manifest.json",
  ]],
  ["@layout", ["public/images/*"]],
];

export function browserChecks(files) {
  if (!files) return full;
  const checks = new Set();
  for (const path of files) {
    const spec = /^tests\/browser\/([\w-]+)\.spec\.ts$/.exec(path);
    if (spec) {
      checks.add(spec[1] + "\\.spec\\.ts");
      continue;
    }
    const group = groups.find(([, paths]) => paths.some(glob => matchesGlob(path, glob)));
    if (!group) return full;
    if (group[0]) checks.add(group[0]);
  }
  return [...checks].join("|");
}

// Keep short page checks in the build job. Give rendering-heavy suites
// separate runners so software WebGL contexts don't compete for frames.
export function parallelShards(grep) {
  const specs = grep.split("\\.spec").length - 1;
  if (grep === full || grep.includes("homepage") || specs > 1)
    return ["1/4", "2/4", "3/4", "4/4"];
  if (grep.includes("@layout") || specs === 1) return ["1/2", "2/2"];
  return [];
}

function changedFiles() {
  const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" });
  const api = path => JSON.parse(run("gh", "api", "repos/" + process.env.GITHUB_REPOSITORY + "/deployments" + path));
  // master may contain several commits or a failed publish. Compare trees
  // against the last successful GitHub Pages deployment, never just HEAD^.
  const deployments = api("?environment=github-pages&per_page=10");
  for (const { id, sha } of deployments) {
    if (api("/" + id + "/statuses?per_page=1")[0]?.state !== "success") continue;
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Invalid deployment revision");
    const local = run("git", "rev-list", "-2", "HEAD").trim().split("\n");
    if (!local.includes(sha)) run("git", "fetch", "--no-tags", "--depth=1", "origin", sha);
    const files = run("git", "diff", "--no-renames", "--name-only", "-z", sha, "HEAD", "--")
      .split("\0").filter(Boolean);
    console.log("Published baseline:", sha, "Changed files:", files);
    return files;
  }
  return null;
}

if (import.meta.main) {
  let grep = full;
  if (process.env.FULL_TESTS !== "true") {
    try {
      grep = browserChecks(changedFiles());
    } catch (error) {
      console.warn("Cannot verify the deployment baseline. Running all checks.", error.message);
    }
  }
  const shards = parallelShards(grep);
  console.log("Browser checks:", grep || "none", "Shards:", shards);
  appendFileSync(process.env.GITHUB_OUTPUT, `grep=${grep}\nshards=${JSON.stringify(shards)}\n`);
}
