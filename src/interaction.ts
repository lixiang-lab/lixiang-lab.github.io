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
  document
    .querySelector("[name=theme-color]")
    ?.setAttribute("content", preferred === "day" ? "#f7f5f1" : "#101a30");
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
let lit: HTMLElement | null = null;
document.addEventListener(
  "pointermove",
  (ev) => {
    if (ev.pointerType !== "mouse" || reduced.matches) return;
    const control = (ev.target as Element).closest<HTMLElement>(
      ".glass-control,.glass-nav",
    );
    if (lit !== control) {
      lit?.style.removeProperty("--light-x");
      lit?.style.removeProperty("--light-y");
      lit = control;
    }
    if (!control) return;
    const rect = control.getBoundingClientRect();
    control.style.setProperty(
      "--light-x",
      ((ev.clientX - rect.left) / rect.width) * 78 + 11 + "%",
    );
    control.style.setProperty(
      "--light-y",
      ((ev.clientY - rect.top) / rect.height) * 24 + "%",
    );
  },
  { passive: true },
);
let navigation = false;
document.addEventListener("astro:before-preparation", () => {
  navigation = true;
  if (!reduced.matches)
    document
      .querySelector("main")
      ?.animate(
        [{ opacity: 1 }, { opacity: 0.94, transform: "translateY(-1px)" }],
        { duration: 150 },
      );
});
// Astro replaces <html> attributes while the existing WebGL canvas persists.
document.addEventListener("astro:before-swap", (event) => {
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
document.addEventListener("astro:after-swap", reflect);
document.addEventListener("astro:page-load", () => {
  reflect();
  bindHeadingObjects();
  if (navigation && !reduced.matches) {
    const content = document.querySelector("main");
    content?.querySelector("h1")?.animate(
      [
        { opacity: 0.9, transform: "translateY(2px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 370 },
    );
    const items = content?.querySelectorAll(
      "article,.academic-section,.about-section,.about-bio",
    );
    items?.forEach((el, i) =>
      el.animate(
        [
          {
            opacity: 0.93,
            transform: "translateY(3px)",
          },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 410,
          delay: Math.min(4, i) * 40 + 70,
          fill: "backwards",
          easing: "ease-out",
        },
      ),
    );
  }
  navigation = false;
});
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
  if (!reduced.matches) schedule();
});
