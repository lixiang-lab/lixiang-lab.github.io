import { navigate, swapFunctions } from "astro:transitions/client";
import { prefetch } from "astro:prefetch";
import { installGlass } from "./scene/glass";
import { bindHeadingObjects } from "./scene/heading-objects";
import { installNewsArchive } from "./news-archive";
import { keepReadingPosition } from "./reading-position";
const root = () => document.documentElement;

// Only the static navbar routes share this shell.
// Astro immediately falls back to location.href on an invalid response.
// Validate before handing it a document so a stale edge cache or a single
// failed fetch has a chance to recover without losing the running scene.
function siteAssets(doc: Document) {
  return Array.from(doc.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]'),
    el => new URL((el.getAttribute("src") ?? el.getAttribute("href"))!, location.href))
    .filter(url => url.origin === location.origin && url.pathname.startsWith("/_astro/"))
    .map(url => url.href).sort().join("\n");
}

const articleMeta = [
  "title", 'meta[name="description"]', 'meta[name="google-site-verification"]',
  'meta[property="og:url"]', 'meta[property="og:title"]', 'meta[property="og:description"]',
  'link[rel="canonical"]', 'link[rel="preload"][as="image"]', 'script[type="application/ld+json"]',
].join(",");

// Only these head tags vary between the static routes. Keep the live
// shell, including the already running scripts, out of the clone and swap.
const articles = new WeakSet<Document>();
function copyArticle(source: Document) {
  const copy = source.cloneNode(true) as Document;
  articles.add(copy);
  return copy;
}

async function readArticle(url: string, signal: AbortSignal, assets: string, cache: RequestCache) {
  try {
    const response = await fetch(url, { signal, cache, mode: "same-origin" });
    if (signal.aborted) return "cancelled";
    if (response.redirected) return "redirect";
    if (!response.ok) return "http-" + response.status;
    if (response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "text/html")
      return "content-type";
    const html = await response.text();
    if (signal.aborted) return "cancelled";
    const doc = new DOMParser().parseFromString(html, "text/html");
    const target = doc.querySelector('.glass-nav a[aria-current="page"]')?.getAttribute("href");
    const article = doc.querySelector(".academic-module-content");
    if (target !== new URL(url).pathname || !doc.querySelector('[name="astro-view-transitions-enabled"]') ||
        !article?.querySelector("main")) return "incomplete";
    if (siteAssets(doc) !== assets) return "version";
    doc.querySelectorAll("noscript").forEach(node => node.remove());
    doc.head.replaceChildren(...doc.head.querySelectorAll(articleMeta));
    doc.body.replaceChildren(article);
    return doc;
  } catch {
    return signal.aborted ? "cancelled" : "network";
  }
}

declare global {
  interface Window {
    academicDial: {
      readonly preferred: "day" | "night";
      travelTime(distance: number, rising: boolean): number;
      daylightPath(from: number, to: number, current: number): (phase: number) => number;
      exposure(phase: number, dawn: number): number;
      reflect(): void;
      remeasure(): void;
      setExposure(progress?: number, dawn?: number): void;
      restore(theme: "day" | "night"): void;
    };
  }
}

export function installSite() {
  // An early tap may already have set the theme. Only the site-bound
  // marker identifies a second bootstrap on an existing application.
  if (!window.academicDial || root().hasAttribute("data-site-bound")) {
    location.reload();
    return;
  }
  root().dataset.siteBound = "";
  const entries = siteAssets(document);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  installNewsArchive(reduced);
  keepReadingPosition();
  const dial = window.academicDial;
  const getTheme = () => root().dataset.academicTheme === "night" ? "night" : "day";
  const copyFeedback = new WeakMap<HTMLButtonElement, number>();
  let copyRequest = 0;
  async function copy(button: HTMLButtonElement, text: string) {
    const request = ++copyRequest;
    // A clipboard permission prompt can outlive the article or a newer copy.
    const active = () => request === copyRequest && button.isConnected;
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
    } catch {
      if (!active()) return;
      const input = document.createElement("textarea");
      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      let ok = false;
      try { ok = document.execCommand("copy"); }
      catch { /* Offer the original text for manual selection below. */ }
      finally { input.remove(); }
      if (!active()) return;
      button.focus({ preventScroll: true });
      if (!ok) {
        const source = button.dataset.copyBib
          ? document.getElementById(button.dataset.copyBib)
          : null;
        if (source) source.hidden = false;
        else prompt(button.dataset.copyBib ? "BibTeX" : "Email address", text);
        return;
      }
    }
    if (!active()) return;
    const original = button.dataset.label ?? button.textContent ?? "Copy";
    button.dataset.label = original;
    button.textContent = "Copied";
    const status = document.querySelector("#status");
    if (status)
      status.textContent = button.hasAttribute("data-copy-bib")
        ? "BibTeX copied"
        : "Email address copied";
    clearTimeout(copyFeedback.get(button));
    copyFeedback.set(button, window.setTimeout(() => {
      if (button.isConnected) button.textContent = original;
      copyFeedback.delete(button);
    }, 1300));
  }
  document.addEventListener("click", (ev) => {
    const b = (ev.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.dataset.copyEmail) {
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
  const slots = Array.from(nav?.querySelectorAll("a") ?? []);
  function rememberDestination(link?: HTMLAnchorElement) {
    try {
      if (link && link.pathname !== location.pathname)
        sessionStorage.setItem("academic-next", link.pathname);
      else sessionStorage.removeItem("academic-next");
    } catch {}
  }
  let pendingLink: HTMLAnchorElement | undefined;
  let pendingSignal: AbortSignal | undefined;
  function destination(event: MouseEvent | KeyboardEvent) {
    if (event.defaultPrevented || ("button" in event && event.button !== 0) ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a");
    if (!link || !slots.includes(link) || link.origin !== location.origin ||
        link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    return link;
  }
  // Handle a genuine activation here, once. A touch still has to resolve to
  // a click (scrolls, long presses and cancelled gestures do not navigate).
  nav?.addEventListener("click", event => {
    const link = destination(event);
    if (!link) return;
    if (link.hasAttribute("data-astro-reload")) {
      rememberDestination(link);
      return;
    }
    event.preventDefault();
    // Repeated taps share the original load, even on a slow connection.
    // Only choosing a different destination should abort it.
    if (link === pendingLink && !pendingSignal?.aborted) return;
    if (!pendingSignal && link.pathname === location.pathname && !location.hash) {
      window.scrollTo({ top: 0, behavior: reduced.matches ? "instant" : "smooth" });
      return;
    }
    void navigate(link.href, { sourceElement: link, history: link.dataset.astroHistory === "replace" ? "replace" : "auto" });
  });
  const geometry = new Map<HTMLElement, { left: number; width: number; height: number }>();
  function alignLens(animate = false) {
    const link = pendingLink ?? nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link) {
      nav?.style.removeProperty("--lens-scale");
      return;
    }
    const selected = nav.querySelector<HTMLElement>("[data-selected]");
    if (animate && selected === link) return;
    // On a tap, aria-busy may already have invalidated the layout.
    // Read all slots together on resize (including a font swap).
    if (!animate || !geometry.has(link)) {
      const measurements = slots.map(slot => ({
        slot, left: slot.offsetLeft, width: slot.offsetWidth, height: slot.offsetHeight,
        regular: slot.querySelector<HTMLElement>(".nav-regular")?.offsetWidth,
        bold: slot.querySelector<HTMLElement>(".nav-bold")?.offsetWidth,
      }));
      for (const entry of measurements) {
        const { slot, regular, bold } = entry;
        geometry.set(slot, entry);
        if (!regular || !bold) continue;
        slot.style.setProperty("--regular-ratio", (regular / bold).toFixed(4));
        slot.style.setProperty("--bold-ratio", (bold / regular).toFixed(4));
      }
    }
    const box = geometry.get(link);
    if (!box?.width) return;
    const { left, width, height } = box;
    if (slots.length > 3 && nav.scrollWidth > nav.clientWidth &&
        (left < nav.scrollLeft || left + width > nav.scrollLeft + nav.clientWidth)) {
      nav.scrollTo({ left: left + (width - nav.clientWidth) / 2,
        behavior: animate && !reduced.matches ? "smooth" : "instant" });
    }
    const scale = width / 96;
    const radius = (height - 2) / (2 * scale);
    const distance = selected ? Math.abs(left - (geometry.get(selected)?.left ?? left)) : 0;
    const travel = Math.min(242, 175 + distance * .26);
    nav.toggleAttribute("data-glide", animate);
    nav.toggleAttribute("data-target", true);
    nav.style.setProperty("--travel", travel + "ms");
    for (const slot of slots) slot.toggleAttribute("data-selected", slot === link);
    nav.style.setProperty("--lens-left", left + "px");
    nav.style.setProperty("--lens-scale", String(scale));
    nav.style.setProperty("--lens-radius", radius + "px");
  }
  if (nav) {
    const sizes = new ResizeObserver(() => alignLens());
    // The initial delivery runs before first paint. Watch the full clickable
    // box so the lens also follows padding after the font reaches its cap.
    slots.forEach(link => sizes.observe(link, { box: "border-box" }));
    sizes.observe(nav, { box: "border-box" });
  }
  const moduleContent = () => document.querySelector<HTMLElement>(".academic-module-content");
  let moduleExit: Animation | undefined;
  let opening: Promise<void> | undefined;
  function clearModuleReveal() {
    delete root().dataset.moduleReveal;
    delete root().dataset.morning;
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
      opening = Promise.allSettled(fades.map(animation => animation.finished)).then(() => {
        if (content.isConnected) clearModuleReveal();
        opening = undefined;
      });
    });
  }
  function clearModuleArrival() {
    delete root().dataset.modulePhase;
  }
  const changingTheme = () => getTheme() !== dial.preferred || !!root().style.getPropertyValue("--glass-night");
  // A warm click can replace the article before the next paint. Borrow the
  // press for the outgoing half, without starting a route on pointerdown.
  // The return leg also restores the page on a long press or a slow fetch.
  const rapidWindow = 270;
  const soften = 82;
  let handoffAt = -Infinity;
  function primeDeparture(event: PointerEvent | KeyboardEvent) {
    if (reduced.matches || document.hidden || pendingSignal ||
        changingTheme() || root().dataset.modulePhase || root().hasAttribute("data-module-reveal") ||
        performance.now() - lastTurn < rapidWindow) return;
    const link = destination(event);
    if (!link || link.pathname === location.pathname || link.hasAttribute("data-astro-reload")) return;
    const content = moduleContent();
    if (!content || moduleExit?.playState === "running") return;
    // Only a tap shorter than four 60 Hz frames needs any more time.
    // A confirmed click moves the lens and starts the read immediately.
    handoffAt = performance.now() + 66;
    moduleExit = content.animate([
      { opacity: 1, easing: "cubic-bezier(.32,.14,.42,1)" },
      { opacity: .36, offset: soften / 320 },
      { opacity: .36, offset: .4, easing: "cubic-bezier(.22,.55,.3,1)" },
      { opacity: 1 },
    ], { duration: 320, id: "module-press" });
  }
  nav?.addEventListener("pointerdown", event => {
    if (event.isPrimary) primeDeparture(event);
  });
  nav?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.repeat) primeDeparture(event);
  });
  nav?.addEventListener("pointercancel", () => {
    handoffAt = -Infinity;
    if (moduleExit?.id !== "module-press") return;
    const elapsed = Number(moduleExit.currentTime);
    if (!elapsed) moduleExit.cancel();
    else if (elapsed <= soften) moduleExit.reverse();
  });
  function beginDeparture() {
    const content = moduleContent();
    if (!content || moduleExit?.playState === "running") return;
    // Lift the active page alongside the lens and the fetch. Individual
    // translate leaves any running arrival transform intact. A cancelled or
    // slow request settles naturally, with the existing article still legible.
    const lift = changingTheme() ? 282 : 142;
    const duration = lift + 180;
    moduleExit = content.animate([
      { translate: "0 0", easing: "cubic-bezier(.32,.18,.64,.58)" },
      { translate: "0 -2px", offset: lift / duration, easing: "cubic-bezier(.22,.72,.3,1)" },
      { translate: "0 0" },
    ], { duration });
  }
  // When the sky starts changing during an arrival, finish bringing up
  // the current ink before the sky reaches its low-contrast midpoint.
  document.querySelector(".switch")?.addEventListener("click", () => {
    if (root().dataset.modulePhase) {
      for (const track of moduleContent()?.getAnimations() ?? []) {
        if (track instanceof CSSAnimation && track.animationName === "module-arrive")
          track.updatePlaybackRate(2.5);
      }
    }
    if (moduleExit?.id === "module-press" && moduleExit.playState === "running") {
      handoffAt = -Infinity;
      moduleExit.updatePlaybackRate(3);
    }
  });
  // Capture the landing article before binding any buttons or drawings.
  // Desktop and touch visits use the same small set of immutable templates.
  const recent = new Map<string, { at: number; template: Document }>();
  const initial = moduleContent();
  const landing = slots.find(link => link.pathname === location.pathname);
  if (import.meta.env.PROD && initial && landing) {
    const template = document.implementation.createHTMLDocument();
    template.documentElement.dataset.page = root().dataset.page;
    template.head.replaceChildren(...Array.from(document.head.querySelectorAll(articleMeta), el => el.cloneNode(true)));
    template.body.className = document.body.className;
    template.body.append(initial.cloneNode(true));
    template.body.querySelectorAll("noscript").forEach(node => node.remove());
    recent.set(landing.href, { at: performance.now(), template });
  }
  // A -> B -> A should join the first read of A. The router cancels the
  // previous *visit*, not the transfer. Only its latest owner may swap.
  const reads = new Map<string, { controller: AbortController; result: Promise<Document | string> }>();
  const touch = root().hasAttribute("data-touch-sky");
  const refreshAfter = 30_000;
  function loadArticle(url: string, cache: RequestCache) {
    const shared = reads.get(url);
    if (shared) return shared.result;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), touch ? 5000 : 3000);
    const result = readArticle(url, controller.signal, entries, cache).then(article => {
      if (controller.signal.aborted) return "cancelled";
      if (typeof article !== "string")
        recent.set(url, { at: performance.now(), template: article });
      else if (article === "version" || article === "redirect" || article === "http-404")
        recent.delete(url);
      return article;
    }).finally(() => {
      clearTimeout(timeout);
      if (reads.get(url)?.controller === controller) reads.delete(url);
    });
    reads.set(url, { controller, result });
    return result;
  }
  window.addEventListener("pagehide", () => {
    for (const read of reads.values()) read.controller.abort();
    reads.clear();
    recent.clear();
  });
  // Warm the actual validated desktop templates. A browser-only prefetch
  // still leaves the network check and SVG parsing on the first click.
  // Touch devices keep Astro's lighter HTTP prefetch.
  if (import.meta.env.PROD) {
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    const warm = (link: HTMLAnchorElement) => {
      if (document.hidden || !navigator.onLine || connection?.saveData ||
          connection?.effectiveType?.includes("2g") || link.pathname === location.pathname ||
          link.origin !== location.origin || link.hasAttribute("data-astro-reload") ||
          recent.has(link.href) || reads.has(link.href)) return;
      if (touch) prefetch(link.href);
      else void loadArticle(link.href, "default");
    };
    const warmNav = () => slots.forEach(warm);
    const timer = window.setTimeout(warmNav, 320);
    window.addEventListener("pagehide", () => clearTimeout(timer), { once: true });
    if (!touch) {
      for (const link of slots) {
        link.addEventListener("pointerenter", () => warm(link));
        link.addEventListener("focus", () => warm(link));
      }
    }
  }
  // A sustained burst can exhaust the browser's history budget even with
  // one push per page. Let ordinary visits through immediately. Only after
  // a sustained burst, coalesce clicks and reserve six final choices.
  // Desktop allows a longer initial burst with a slower refill, so even
  // 30 seconds of continuous clicking stays below 90 history writes.
  // This deadline follows *commits*, never clicks, so it cannot slide away.
  const turnInterval = touch ? 400 : 520;
  const burst = touch ? 8 : 24;
  const turnReserve = 6 * turnInterval;
  let nextTurn = -Infinity;
  let lastTurn = -Infinity;
  document.addEventListener("astro:before-preparation", (event) => {
    // Give immediate feedback, but keep the active link and content valid
    // until the destination has actually loaded. A new request owns its lens.
    const link = slots.find(a => a.pathname === event.to.pathname);
    rememberDestination(link);
    pendingLink?.removeAttribute("aria-busy");
    pendingSignal = event.signal;
    pendingLink = link;
    alignLens(true);
    function revertLens() {
      if (pendingSignal !== event.signal) return;
      pendingLink?.removeAttribute("aria-busy");
      pendingSignal = undefined;
      pendingLink = undefined;
      alignLens(true);
    }
    event.signal.addEventListener("abort", () => {
      if (pendingSignal === event.signal) rememberDestination();
      // A newer click acquires the existing lens in this same task.
      queueMicrotask(revertLens);
    }, { once: true });
    // Re-selecting the current article cancels an in-flight departure.
    // Astro already aborted the previous request. Keep the live document
    // (including focused controls, pressed drawings and expanded citations).
    if (event.navigationType === "push" && event.from.pathname === event.to.pathname &&
        !event.to.hash && link) {
      // A campaign parameter belongs to the current document. Retaining
      // it also keeps Astro from creating a duplicate history entry.
      if (!event.from.hash) event.to = new URL(event.from);
      event.loader = async () => { event.newDocument = document; };
      return;
    }
    if (link && event.from.pathname !== event.to.pathname && !event.to.hash) {
      link.setAttribute("aria-busy", "true");
      if (!reduced.matches && !document.hidden && event.navigationType !== "replace") {
        beginDeparture();
        document.dispatchEvent(new Event("visual:departure"));
      }
    }
    const load = event.loader;
    // A history traversal has already moved the browser's URL. Reuse the
    // validated copy immediately, leaving scroll restoration to Astro.
    const historyVisit = event.navigationType === "traverse";
    const reusable = import.meta.env.PROD && link && !link.hasAttribute("data-astro-reload") &&
      ((event.navigationType === "push" && event.sourceElement === link) || historyVisit) &&
      !event.formData && event.to.href === link.href &&
      !event.to.hash && !event.to.search && event.to.origin === location.origin;
    const url = event.to.href;
    const selectedAt = performance.now();
    const pressEnd = reduced.matches || document.hidden || changingTheme() ? -Infinity : handoffAt;
    handoffAt = -Infinity;
    event.loader = async () => {
      if (reusable) {
        const saved = recent.get(url);
        // Never block a return visit on a network recheck. The new copy is
        // only used on a subsequent visit, leaving the current reader alone.
        if (saved && performance.now() - saved.at >= refreshAfter)
          void loadArticle(url, "default");
        let result = saved?.template ?? await loadArticle(url, "default");
        if (event.signal.aborted || event.defaultPrevented) return revertLens();
        if (typeof result === "string" && result !== "cancelled" &&
            result !== "redirect" && result !== "http-404") {
          // Recheck once, but never let a late reply overtake a newer tap.
          document.dispatchEvent(new CustomEvent("visual:route-recheck", { detail: result }));
          result = await loadArticle(url, "reload");
          if (event.signal.aborted || event.defaultPrevented) return revertLens();
        }
        if (typeof result === "string") {
          recent.clear();
          revertLens();
          document.dispatchEvent(new CustomEvent("visual:route-fallback", { detail: result }));
          event.preventDefault();
          return;
        }
        // Overlap transfer time with the history budget. A new click
        // replaces the waiting destination without restarting the deadline.
        const quiet = Math.min(lastTurn + turnInterval, selectedAt + 64);
        const due = Math.min(nextTurn, Math.max(quiet, nextTurn - turnReserve));
        const wait = historyVisit ? 0 : Math.max(due, pressEnd) - performance.now();
        if (wait > 0) {
          await new Promise<void>(resolve => {
            const timer = window.setTimeout(resolve, wait);
            event.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
          });
          if (event.signal.aborted || event.defaultPrevented) return revertLens();
        }
        event.newDocument = copyArticle(result);
        return;
      }
      try {
        await load();
      } catch (error) {
        revertLens();
        throw error;
      }
      if (event.signal.aborted || event.defaultPrevented) return revertLens();
      // A truly different build needs its own renderer and handlers.
      if (siteAssets(event.newDocument) !== entries) {
        revertLens();
        recent.clear();
        event.preventDefault();
      }
    };
  });
  let previewHeading = false;
  let retained = false;
  document.addEventListener("astro:before-swap", (event) => {
    void event.viewTransition.ready.catch(() => {});
    event.viewTransition.skipTransition();
    retained = event.newDocument === document;
    if (retained) {
      event.swap = () => {
        document.querySelectorAll(".astro-route-announcer").forEach(node => node.remove());
      };
      return;
    }
    clearModuleReveal();
    const next = event.newDocument.documentElement;
    const rapid = performance.now() - lastTurn < rapidWindow;
    if (event.navigationType === "push" && event.to.pathname !== event.from.pathname) {
      lastTurn = performance.now();
      nextTurn = Math.max(nextTurn, lastTurn - (burst - 1) * turnInterval) + turnInterval;
    }
    previewHeading = event.from.pathname !== event.to.pathname && !event.to.hash &&
      slots.some(link => link.pathname === event.to.pathname);
    // Astro's default body replacement detaches even persisted nodes for
    // one tick, which cancels CSS transitions on the moving lens. Only
    // replace the route-specific subtree when the site shell is identical.
    const current = moduleContent();
    const incoming = next.querySelector<HTMLElement>(".academic-module-content");
    if (previewHeading && current && incoming && event.navigationType !== "replace" &&
        !reduced.matches && !document.hidden) {
      // A burst can straddle the last sky frame. Keep the text fully
      // opaque until that continuous navigation gesture has ended.
      const steadyInk = changingTheme() || (rapid && root().dataset.modulePhase === "sky");
      next.dataset.modulePhase = steadyInk ? "sky" : rapid ? "rapid" : "playing";
      if (!steadyInk) {
        // A second tap may interrupt the previous arrival at any point.
        // Carry its actual ink across the swap. Once it has reached full
        // contrast, rapid turns can continue with just the small lift.
        const fading = root().hasAttribute("data-module-phase") ||
          (moduleExit?.id === "module-press" && moduleExit.playState === "running");
        const ink = fading ? Number(getComputedStyle(current).opacity) : 1;
        incoming.style.setProperty("--arrival-opacity", String(Math.max(.36, Math.min(rapid ? 1 : .96, ink))));
      }
    }
    const articleOnly = articles.has(event.newDocument);
    if (current && incoming && nav && (articleOnly || next.querySelector(".glass-nav"))) {
      event.swap = () => {
        const doc = event.newDocument;
        if (!articleOnly) swapFunctions.deselectScripts(doc);
        // The pages share this shell. Keep its live exposure, viewport
        // and canvas untouched, even for the duration of the swap itself.
        root().dataset.page = next.dataset.page;
        if (next.dataset.modulePhase) root().dataset.modulePhase = next.dataset.modulePhase;
        else clearModuleArrival();
        if (articleOnly) {
          document.head.querySelectorAll(articleMeta).forEach(el => el.remove());
          document.head.append(...doc.head.children);
        } else swapFunctions.swapHeadElements(doc);
        if (document.body.className !== doc.body.className) document.body.className = doc.body.className;
        document.querySelectorAll(".astro-route-announcer").forEach(node => node.remove());
        const status = document.getElementById("status");
        if (status) status.textContent = "";
        current.replaceWith(incoming);
      };
      return;
    }
    for (const property of ["--glass-night", "--sky-wave", "--dawn", "--scrollbar-space"]) {
      const value = root().style.getPropertyValue(property);
      if (value) next.style.setProperty(property, value);
    }
    for (const key of [
      "academicTheme",
      "academicPreference",
      "siteBound",
      "quality",
      "touchSky",
      "rendering",
      "skyFallback",
      "twilight",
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
    if ((event.animationName === "module-arrive" || event.animationName === "module-arrive-sky") &&
        event.target === moduleContent()) clearModuleArrival();
  });

  document.addEventListener("astro:after-swap", () => {
    if (!retained) {
      moduleExit?.cancel();
      moduleExit = undefined;
    }
    rememberDestination();
    if (!root().hasAttribute("data-academic-preference") || !nav?.isConnected) dial.reflect();
    pendingLink?.removeAttribute("aria-busy");
    pendingSignal = undefined;
    pendingLink = undefined;
    for (const link of document.querySelectorAll<HTMLAnchorElement>(".glass-nav a")) {
      if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    alignLens(true);
    if (!retained) bindHeadingObjects(previewHeading);
    retained = false;
    previewHeading = false;
  });
  let initialized = false;
  let queuedScene = false;
  // The static sky already handles input while the live renderer boots.
  // Yield between expensive steps when a tap, a page turn or a colour
  // reversal starts. Remove the input observers once startup is complete.
  const sceneBoot = new AbortController();
  let inputUntil = 0;
  if (!touch) {
    // On synchronous drivers the first context can block the final paint
    // of dusk. Count quiet time from its completion, not just pointerup.
    const quietTime = "requestIdleCallback" in window ? 350 : 565;
    const noteInput = () => { inputUntil = performance.now() + quietTime; };
    for (const type of ["pointerdown", "pointerup", "keydown", "scroll", "astro:after-swap", "visual:theme"])
      document.addEventListener(type, noteInput, { passive: true, signal: sceneBoot.signal });
  }
  async function waitUntilQuiet() {
    while (!document.hidden && !reduced.matches) {
      const remaining = inputUntil - performance.now();
      if (remaining <= 0 && !root().hasAttribute("data-sky-fallback") &&
          !root().hasAttribute("data-module-phase")) return;
      await new Promise(resolve => window.setTimeout(resolve, Math.max(48, remaining)));
    }
  }
  async function finishOpeningGestures() {
    // Some WebKit ports block the main thread when a GL context is first
    // created. Use the actual drawing timelines, including a late News cue.
    const drawings = document.querySelectorAll(".heading-object[data-preview]");
    const playing = Array.from(drawings).flatMap(drawing =>
      drawing.getAnimations({ subtree: true }).filter(a => a.playState === "running"));
    if (!playing.length) return;
    await Promise.race([
      Promise.allSettled(playing.map(a => a.finished)),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]);
  }
  async function enableScene() {
    queuedScene = false;
    if (initialized || reduced.matches || document.hidden) {
      if (reduced.matches) root().dataset.quality = "static";
      return;
    }
    // Never compile shaders in the middle of an early still-sky animation.
    if (root().hasAttribute("data-sky-fallback")) {
      document.addEventListener("visual:theme", schedule, { once: true });
      return;
    }
    initialized = true;
    try {
      const { start } = await import("./scene/engine");
      // Download alongside the entrance, but avoid allocating a WebGL
      // context while the last paragraph is still moving. Interrupted
      // entrances settle this same promise as soon as they are cancelled.
      if (opening) await opening;
      if (!("requestIdleCallback" in window)) await finishOpeningGestures();
      await waitUntilQuiet();
      if (document.hidden || reduced.matches) {
        initialized = false;
        return;
      }
      await start(document.querySelector("#sky canvas")!, dial.setExposure, waitUntilQuiet);
    } catch (error) {
      root().dataset.quality = "static";
      console.warn("Using the static theme background.", error);
    } finally {
      if (initialized) sceneBoot.abort();
    }
  }
  dial.reflect();
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    // An older document restored from the back/forward cache can predate a
    // choice made in another module. Rejoin the same tab's latest theme.
    try {
      const saved = sessionStorage.getItem("academic-theme");
      if ((saved === "day" || saved === "night") && saved !== dial.preferred) {
        dial.restore(saved);
      }
    } catch {}
    bindHeadingObjects(!location.hash);
  });
  const arrival = root().hasAttribute("data-module-arrival");
  delete root().dataset.moduleArrival;
  const intro = root().hasAttribute("data-module-reveal") && root().dataset.page === "about";
  bindHeadingObjects(arrival || intro, intro ? 670 : 220);
  let previousTheme = getTheme();
  new MutationObserver(() => {
    const current = getTheme();
    // Astro replaces root attributes even when the theme hasn't changed.
    if (current === previousTheme) return;
    previousTheme = current;
    document.dispatchEvent(new Event("academic-theme-change"));
  }).observe(root(), {
    attributes: true,
    attributeFilter: ["data-academic-theme"],
  });
  installGlass();
  // The inline bootstrap starts the reveal after a visible, stable frame,
  // independently of when this module downloads.
  if (root().dataset.moduleReveal === "queued") {
    document.addEventListener("visual:entry", watchModuleReveal, { once: true });
  } else watchModuleReveal();
  function schedule() {
    if (root().hasAttribute("data-touch-sky")) {
      root().dataset.quality = reduced.matches ? "static" : "touch";
      return;
    }
    if (initialized || queuedScene) return;
    // A cold graphics driver can still be rasterizing the first compositor
    // surfaces at FCP. Leave those frames for text, glass and input.
    if (reduced.matches) {
      root().dataset.quality = "static";
      return;
    }
    // Leave the opening frames for the portrait and the three text groups.
    queuedScene = true;
    setTimeout(() => {
      if ("requestIdleCallback" in window)
        requestIdleCallback(() => void enableScene(), { timeout: 900 });
      else void enableScene();
    }, root().hasAttribute("data-module-reveal")
      ? ("requestIdleCallback" in window ? 910 : 1330) : 150);
  }
  // Load/idle can run hundreds of milliseconds before the browser presents
  // the first frame. Wait for a real paint before requesting a WebGL context.
  if (root().hasAttribute("data-touch-sky")) {
    // first-light already chose the touch renderer before the opening.
    // No WebGL handoff, second paint observer or watchdog is needed.
    schedule();
  } else if (window.PerformanceObserver?.supportedEntryTypes?.includes("paint")) {
    // Some embedded browsers expose the API but never deliver paint entries.
    const fallback = window.setTimeout(() => {
      painted.disconnect();
      schedule();
    }, 1800);
    const painted = new PerformanceObserver(list => {
      if (!list.getEntriesByName("first-contentful-paint").length) return;
      clearTimeout(fallback);
      painted.disconnect();
      schedule();
    });
    painted.observe({ type: "paint", buffered: true });
  } else requestAnimationFrame(() => requestAnimationFrame(schedule));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearModuleReveal();
      clearModuleArrival();
      moduleExit?.finish();
    } else if (!initialized) schedule();
  });
  reduced.addEventListener("change", () => {
    if (root().hasAttribute("data-touch-sky"))
      root().dataset.quality = reduced.matches ? "static" : "touch";
    if (reduced.matches) {
      clearModuleReveal();
      clearModuleArrival();
      moduleExit?.finish();
    } else schedule();
  });
}
