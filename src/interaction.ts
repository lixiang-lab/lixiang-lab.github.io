import { installGlass } from "./scene/glass";
import { bindHeadingObjects } from "./scene/heading-objects";
const root = () => document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const getTheme = () =>
  root().dataset.academicTheme === "night" ? "night" : "day";
let preferred = getTheme();
function reflect() {
  root().dataset.academicPreference = preferred;
  if (
    (!root().hasAttribute("data-rendering") || reduced.matches) &&
    getTheme() !== preferred
  )
    root().dataset.academicTheme = preferred;
  root().classList.add("js");
  document
    .querySelector("[data-academic-theme-switch]")
    ?.setAttribute(
      "aria-label",
      preferred === "day" ? "Switch to night mode" : "Switch to day mode",
    );
  const browserBar = document.querySelector<HTMLMetaElement>("[name=theme-color]");
  const color = browserBar?.dataset[preferred];
  if (browserBar && color) browserBar.content = color;
}
async function copy(button: HTMLButtonElement, text: string) {
  try {
    if (!navigator.clipboard?.writeText)
      throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(text);
  } catch {
    const input = document.createElement("textarea");
    input.value = text;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    const ok = document.execCommand("copy");
    input.remove();
    button.focus({ preventScroll: true });
    if (!ok) {
      const source = button.dataset.copyBib
        ? document.getElementById(button.dataset.copyBib)
        : null;
      if (source) source.hidden = false;
      else prompt("Email address", text);
      return;
    }
  }
  const original = button.dataset.label ?? button.textContent ?? "Copy";
  button.dataset.label = original;
  button.textContent = "Copied";
  const status = document.querySelector("#status");
  if (status)
    status.textContent = button.hasAttribute("data-copy-bib")
      ? "BibTeX copied"
      : "Email address copied";
  setTimeout(() => {
    if (button.isConnected) button.textContent = original;
  }, 1300);
}
document.addEventListener("click", (ev) => {
  const b = (ev.target as Element).closest<HTMLButtonElement>("button");
  if (!b) return;
  if (b.hasAttribute("data-academic-theme-switch")) {
    preferred = preferred === "day" ? "night" : "day";
    try {
      sessionStorage.setItem("academic-theme", preferred);
    } catch {}
    reflect();
    document.dispatchEvent(new Event("visual:theme"));
  } else if (b.dataset.copyEmail) {
    void copy(b, b.dataset.copyEmail);
  } else if (b.dataset.copyBib) {
    const text = document
      .getElementById(b.dataset.copyBib)
      ?.textContent?.trim();
    if (text) void copy(b, text);
  }
});
let nextModule = false;
let lastModuleSwap = -Infinity;
let moduleEntrance: Animation[] = [];
document.addEventListener("astro:before-preparation", (event) => {
  if (
    event.navigationType !== "push" ||
    event.from.pathname === event.to.pathname ||
    !event.sourceElement?.closest(".glass-nav")
  ) return;
  // Let a quick succession of taps settle on its latest destination instead
  // of painting several full pages while the background starts its move.
  const wait = lastModuleSwap + 140 - performance.now();
  if (wait <= 0) return;
  const load = event.loader;
  event.loader = async () => {
    await new Promise(resolve => setTimeout(resolve, wait));
    if (!event.signal.aborted) await load();
  };
});
document.addEventListener("astro:before-swap", (event) => {
  moduleEntrance.forEach(animation => animation.cancel());
  nextModule = event.from.pathname !== event.to.pathname && !event.to.hash;
  const next = event.newDocument.documentElement;
  const glassNight = root().style.getPropertyValue("--glass-night");
  if (glassNight) next.style.setProperty("--glass-night", glassNight);
  for (const key of [
    "academicTheme",
    "academicPreference",
    "quality",
    "rendering",
  ]) {
    const value = root().dataset[key];
    if (value !== undefined) next.dataset[key] = value;
  }
});

function revealContent() {
  if (reduced.matches || location.hash || document.hidden) return;
  const content = document.querySelector<HTMLElement>(".academic-module-content");
  if (!content) return;
  const rows = Array.from(content.querySelectorAll<HTMLElement>(
    ".about-identity, .about-focus, .about-contact, .about-bio, .about-section > h2, " +
    ".research-summary, .research-directions > li, .about-news > li, " +
    ".academic-page > h1, .academic-page > p, .academic-section > h2, " +
    ".academic-list > li, .pub-item, .sky-credit",
  ), element => ({ element, bounds: element.getBoundingClientRect() }))
    .filter(({ bounds }) => bounds.width > 0 && bounds.height > 0);
  if (!rows.length) return;

  // Time the waves by visual position so neighbouring columns move together.
  const firstTop = Math.max(0, Math.min(...rows.filter(({ bounds }) => bounds.bottom > 0)
    .map(({ bounds }) => bounds.top)));
  const delayAt = (top: number) => Math.min(420, Math.round(Math.max(0, top - firstTop) * 0.48));
  const rules = Array.from(content.querySelectorAll<HTMLElement>(".about-details, .academic-list"));
  const distance = innerWidth < 720 ? 5 : 7;
  content.dataset.moduleEntering = "";
  for (const rule of rules) {
    rule.style.setProperty("--rule-entry-delay", delayAt(rule.getBoundingClientRect().top) + "ms");
    rule.style.setProperty("--rule-entry-distance", distance + "px");
  }
  const entrance = rows.map(({ element, bounds }) => {
    // Focus passes only touch rows near the viewport. Offscreen rows share the lift.
    const soften = bounds.bottom > 0 && bounds.top < innerHeight + 96;
    const start = { transform: `translate3d(0, ${distance}px, 0)` };
    const end = { transform: "translate3d(0, 0, 0)" };
    const frames = soften ? [
      { ...start, filter: "blur(2px)" },
      { transform: `translate3d(0, ${distance * .27}px, 0)`, filter: "blur(0px)", offset: .73 },
      { ...end, filter: "blur(0px)" },
    ] : [start, end];
    return element.animate(frames, {
      delay: delayAt(bounds.top),
      duration: 560,
      easing: "cubic-bezier(.32,.38,.30,1)",
      fill: "backwards",
    });
  });
  moduleEntrance = entrance;
  for (const animation of entrance) {
    animation.pause();
    animation.currentTime = 0;
  }
  const release = () => {
    delete content.dataset.moduleEntering;
    delete content.dataset.modulePlaying;
    for (const rule of rules) {
      rule.style.removeProperty("--rule-entry-delay");
      rule.style.removeProperty("--rule-entry-distance");
    }
    if (moduleEntrance === entrance) moduleEntrance = [];
  };
  void Promise.allSettled(entrance.map(animation => animation.finished))
    .then(() => requestAnimationFrame(release));
  // Let the browser paint newly loaded text, images and icons before moving them.
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (moduleEntrance !== entrance) return;
    if (content.isConnected && !reduced.matches) {
      content.dataset.modulePlaying = "";
      entrance.forEach(animation => animation.play());
    } else entrance.forEach(animation => animation.cancel());
  })));
}

document.addEventListener("astro:after-swap", () => {
  reflect();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(".glass-nav a")) {
    if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (nextModule) {
    lastModuleSwap = performance.now();
    revealContent();
  }
  nextModule = false;
});
document.addEventListener("astro:page-load", bindHeadingObjects);
let initialized = false;
async function enableScene() {
  if (initialized || reduced.matches || document.hidden) {
    if (reduced.matches) root().dataset.quality = "static";
    return;
  }
  initialized = true;
  try {
    const { start } = await import("./scene/engine");
    await start(document.querySelector("#sky canvas")!);
  } catch (error) {
    root().dataset.quality = "static";
    console.warn("Using the static theme background.", error);
  }
}
reflect();
bindHeadingObjects();
revealContent();
new MutationObserver(() =>
  document.dispatchEvent(new Event("academic-theme-change")),
).observe(root(), {
  attributes: true,
  attributeFilter: ["data-academic-theme"],
});
installGlass();
function schedule() {
  if ("requestIdleCallback" in window)
    requestIdleCallback(() => void enableScene(), { timeout: 1200 });
  else setTimeout(() => void enableScene(), 250);
}
if (document.readyState === "complete") schedule();
else window.addEventListener("load", schedule, { once: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !initialized) schedule();
});
reduced.addEventListener("change", () => {
  if (reduced.matches) moduleEntrance.forEach(animation => animation.cancel());
  else schedule();
});
