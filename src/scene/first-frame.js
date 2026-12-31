// Run before the stylesheet, even when a slow connection splits the head.
// Only restore the initial exposure and start the two text faces here.
(() => {
  const html = document.documentElement;
  if (window.academicDial || html.hasAttribute("data-academic-preference")) return;
  html.classList.add("js");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const navigating = performance.getEntriesByType("navigation")[0]?.type === "navigate";
  const from = document.referrer && new URL(document.referrer);
  const internal = from && from.origin === location.origin;
  let arrival = navigating && internal && from.pathname !== location.pathname;
  try {
    // A same-tab navigation can lack a Referer during a version fallback.
    const destination = sessionStorage.getItem("academic-next");
    if (destination !== null) sessionStorage.removeItem("academic-next");
    if (navigating && destination === location.pathname) arrival = true;
    const saved = sessionStorage.getItem("academic-theme");
    if (navigating && !internal && !arrival) {
      if (saved !== null) sessionStorage.removeItem("academic-theme");
    } else if (saved === "night") {
      html.dataset.academicTheme = "night";
      const bar = document.querySelector("meta[name=theme-color]");
      bar.content = bar.dataset.night;
    }
  } catch {}
  if (!location.hash && !reduced.matches) {
    if (arrival) html.dataset.moduleArrival = "";
    if (navigating && !document.hidden) {
      html.dataset.moduleReveal = "queued";
      if (html.dataset.academicTheme === "day") html.dataset.morning = "";
    }
  }
  // Pick a single renderer for the whole visit. A tablet with a paired
  // trackpad is still a touch device, including after a rotation.
  if (matchMedia("(pointer: coarse)").matches ||
      (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) <= 1100)) {
    html.dataset.touchSky = "";
    html.dataset.quality = reduced.matches ? "static" : "touch";
    // Use the faces defined in the head. A separate preload can fetch the
    // same bytes twice on touch WebKit. Do not block first paint on fonts.
    if (document.fonts?.load) {
      for (const family of ["Source Serif 4", "Source Sans 3"])
        document.fonts.load(`400 16px "${family}"`, 'X').catch(() => {});
    }
  }
})();
