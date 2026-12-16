import { installGlass } from "./scene/glass";
import { bindHeadingObjects } from "./scene/heading-objects";
const root = () => document.documentElement;

function entryScripts(doc: Document) {
  return Array.from(doc.querySelectorAll('script[type="module"][src]'),
    script => script.getAttribute("src")).join("\n");
}

export function installSite() {
  // Older tabs already own the canvas but lack the version check below.
  // This runtime-only attribute is carried across swaps, never on fresh HTML.
  if (root().hasAttribute("data-academic-preference")) {
    location.reload();
    return;
  }
  const entries = entryScripts(document);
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
  // The masthead persists across swaps. Move one lens continuously, including
  // when a second navigation interrupts the first one.
  const nav = document.querySelector<HTMLElement>(".glass-nav ul");
  function alignLens() {
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link) {
      nav?.style.removeProperty("--lens-width");
      return;
    }
    nav.style.setProperty("--lens-left", link.offsetLeft + "px");
    nav.style.setProperty("--lens-width", link.offsetWidth + "px");
  }
  if (nav) {
    const sizes = new ResizeObserver(alignLens);
    nav.querySelectorAll("a").forEach(link => sizes.observe(link));
    alignLens();
  }
  const moduleContent = () => document.querySelector<HTMLElement>(".academic-module-content");
  type ModuleExit = { animation: Animation; signal: AbortSignal };
  let moduleExit: ModuleExit | undefined;
  function clearModuleReveal() {
    delete root().dataset.moduleReveal;
  }
  function watchModuleReveal() {
    if (!root().hasAttribute("data-module-reveal")) return;
    const content = moduleContent();
    if (!content) return;
    requestAnimationFrame(() => {
      if (!content.isConnected || !root().hasAttribute("data-module-reveal")) return;
      const fades = content.getAnimations({ subtree: true }).filter(
        animation => animation instanceof CSSAnimation && animation.animationName === "module-reveal",
      );
      void Promise.allSettled(fades.map(animation => animation.finished)).then(() => {
        if (content.isConnected) clearModuleReveal();
      });
    });
  }
  function clearModuleArrival() {
    delete root().dataset.modulePhase;
  }
  async function fadeOutgoingModule(content: HTMLElement, signal: AbortSignal) {
    const { opacity, transform } = getComputedStyle(content);
    moduleExit?.animation.cancel();
    clearModuleArrival();
    const animation = content.animate([{ opacity, transform }, { opacity: 0, transform: "translateY(-5px)" }], {
      duration: 165, easing: "cubic-bezier(.35,0,.55,1)", fill: "both",
    });
    const exit = { animation, signal };
    moduleExit = exit;
    signal.addEventListener("abort", () => {
      if (moduleExit !== exit || !content.isConnected) return;
      animation.reverse();
      void animation.finished.then(() => {
        if (moduleExit !== exit) return;
        animation.cancel();
        moduleExit = undefined;
      }, () => {});
    }, { once: true });
    await animation.finished.catch(() => {});
  }
  document.addEventListener("astro:before-preparation", (event) => {
    const load = event.loader;
    event.loader = async () => {
      await load();
      if (event.signal.aborted || event.defaultPrevented) return;
      // Astro deduplicates modules by URL. A new build would otherwise install
      // another renderer and another set of handlers on the persisted canvas.
      if (entryScripts(event.newDocument) !== entries) {
        event.preventDefault(); // Astro falls back to a full document navigation.
        return;
      }
      if (
        reduced.matches || document.hidden ||
        event.navigationType === "replace" ||
        event.from.pathname === event.to.pathname ||
        event.to.hash ||
        (event.navigationType !== "traverse" && !event.sourceElement?.closest(".glass-nav"))
      ) return;
      const content = moduleContent();
      if (!content || !event.newDocument.querySelector(".academic-module-content")) return;
      // Keep the current page readable while loading. Swap only at zero opacity.
      await fadeOutgoingModule(content, event.signal);
    };
  });
  document.addEventListener("astro:before-swap", (event) => {
    clearModuleReveal();
    void event.viewTransition.ready.catch(() => {});
    event.viewTransition.skipTransition();
    const next = event.newDocument.documentElement;
    if (moduleExit?.signal === event.signal && !reduced.matches && !document.hidden) {
      next.dataset.modulePhase = "pending";
    }
    moduleExit = undefined;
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

  document.addEventListener("focusin", (event) => {
    if ((event.target as Element).closest(".academic-module-content")) {
      clearModuleReveal();
      clearModuleArrival();
    }
  });
  window.addEventListener("scroll", () => {
    if (window.scrollY > 0) {
      clearModuleReveal();
      clearModuleArrival();
    }
  }, { passive: true });
  document.addEventListener("animationend", (event) => {
    if (event.animationName === "module-arrive" && event.target === moduleContent()) clearModuleArrival();
  });

  document.addEventListener("astro:after-swap", () => {
    reflect();
    for (const link of document.querySelectorAll<HTMLAnchorElement>(".glass-nav a")) {
      if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    alignLens();
    if (root().dataset.modulePhase === "pending") {
      const content = moduleContent();
      requestAnimationFrame(() => {
        if (content?.isConnected && root().dataset.modulePhase === "pending") {
          root().dataset.modulePhase = "playing";
        }
      });
    }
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
  watchModuleReveal();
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
    if (document.hidden) {
      clearModuleReveal();
      clearModuleArrival();
      moduleExit?.animation.finish();
    } else if (!initialized) schedule();
  });
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      clearModuleReveal();
      clearModuleArrival();
      moduleExit?.animation.finish();
    } else schedule();
  });
}
