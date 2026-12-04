const vortexCuts = [
  "0 0, 48% 0, 49% 54%",
  "48% 0, 100% 0, 49% 54%",
  "100% 0, 100% 42%, 49% 54%",
  "100% 42%, 100% 100%, 49% 54%",
  "100% 100%, 54% 100%, 49% 54%",
  "54% 100%, 0 100%, 49% 54%",
  "0 100%, 0 46%, 49% 54%",
  "0 46%, 0 0, 49% 54%",
];
const vortexArtStyles = [
  "display", "visibility", "opacity", "position", "inset", "width", "height", "margin",
  "clip-path", "filter", "mask-image", "overflow", "transform", "transform-origin", "transform-box",
];
let vortexCopy = 0;

function visibleThemeArt(control) {
  return Array.from(control.children).find((child) =>
    child.matches(".heading-object-art") && getComputedStyle(child).display !== "none"
  );
}

function copyVortexCanvases(source, copy) {
  const canvases = source.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((canvas, index) => {
    canvas.getContext("2d")?.drawImage(canvases[index], 0, 0);
  });
}

function captureThemeArt(control, art) {
  const wrapper = document.createElement("span");
  wrapper.classList.add("theme-vortex-visual");
  for (const name of control.classList) {
    if (name.startsWith("heading-object")) wrapper.classList.add(name);
  }
  for (const name of ["data-night-label", "aria-pressed"]) {
    if (control.hasAttribute(name)) wrapper.setAttribute(name, control.getAttribute(name));
  }

  const hidden = control.hasAttribute("data-theme-vortex-source");
  if (hidden) control.removeAttribute("data-theme-vortex-source");
  const copy = art.cloneNode(true);
  const originals = [art, ...art.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];
  // The page can change themes while the outgoing icon is still breaking apart.
  wrapper.style.color = getComputedStyle(art).color;
  wrapper.style.mixBlendMode = getComputedStyle(control).mixBlendMode;
  originals.forEach((element, index) => {
    const style = getComputedStyle(element);
    for (const property of vortexArtStyles) {
      copies[index].style.setProperty(property, style.getPropertyValue(property));
    }
  });
  if (hidden) control.setAttribute("data-theme-vortex-source", "");
  copyVortexCanvases(art, copy);
  wrapper.append(copy);
  return wrapper;
}

function copyThemeArt(snapshot) {
  const copy = snapshot.cloneNode(true);
  const prefix = `theme-vortex-${++vortexCopy}-`;
  const ids = new Map();
  for (const element of copy.querySelectorAll("[id]")) {
    const original = element.id;
    element.id = prefix + original;
    ids.set(original, element.id);
  }
  if (ids.size) {
    for (const element of copy.querySelectorAll("*")) {
      for (const { name, value } of Array.from(element.attributes)) {
        const reference = name === "href" && value.startsWith("#") ? ids.get(value.slice(1)) : null;
        const next = reference ? "#" + reference : value.replace(/url\(["']?#([^)"']+)["']?\)/g, (match, id) =>
          ids.has(id) ? `url(#${ids.get(id)})` : match
        );
        if (next !== value) element.setAttribute(name, next);
      }
    }
  }

  copyVortexCanvases(snapshot, copy);
  return copy;
}

function createThemeVortices() {
  const stages = [];
  const outgoing = [];
  const overlay = document.createElement("div");
  overlay.className = "academic-theme-vortices";
  overlay.setAttribute("aria-hidden", "true");
  const listeners = new AbortController();

  function position(stage, art) {
    const rect = art.getBoundingClientRect();
    const size = getComputedStyle(art);
    stage.style.left = `${rect.left + rect.width / 2}px`;
    stage.style.top = `${rect.top + rect.height / 2}px`;
    stage.style.width = size.width;
    stage.style.height = size.height;
  }

  const winding = "rotate(62deg) scale(0.91)";
  const windupTime = 105;
  for (const control of document.querySelectorAll("[data-heading-object]")) {
    const art = visibleThemeArt(control);
    if (!art) continue;
    const bounds = art.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight || !bounds.width) continue;

    const stage = document.createElement("span");
    stage.className = "theme-vortex-stage";
    position(stage, art);
    const debris = document.createElement("span");
    debris.className = "theme-vortex-debris";
    const snapshot = captureThemeArt(control, art);
    const intact = copyThemeArt(snapshot);
    const hole = document.createElement("span");
    hole.className = "theme-vortex-hole";
    debris.append(intact);
    stage.append(debris, hole);
    overlay.append(stage);
    stages.push({ control, stage, debris, hole });

    intact.animate([
      { transform: "rotate(0deg) scale(1)", opacity: 1 },
      { transform: winding, opacity: 1, offset: 0.99 },
      { transform: winding, opacity: 0 },
    ], { duration: windupTime, easing: "ease-in", fill: "forwards" });

    vortexCuts.forEach((cut, index) => {
      const piece = copyThemeArt(snapshot);
      piece.classList.add("theme-vortex-piece");
      piece.style.clipPath = `polygon(${cut})`;
      debris.append(piece);
      const angle = (index - 1.5) * Math.PI / 4;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const orbit = (rotation, spread, scale) =>
        `rotate(${rotation + index * 4}deg) translate(${x * spread}px, ${y * spread}px) scale(${scale})`;
      outgoing.push(piece.animate([
        { transform: winding, opacity: 1 },
        { transform: orbit(107, 8, 0.89), opacity: 1, offset: 0.29 },
        { transform: orbit(193, 5, 0.53), opacity: 0.94, offset: 0.67 },
        { transform: orbit(296, 0, 0.025), opacity: 0 },
      ], { duration: 245 + index * 5, delay: windupTime, easing: "ease-in", fill: "forwards" }).finished);
    });

    hole.animate([
      { transform: "scale(0.18) rotate(-32deg)", opacity: 0 },
      { transform: "scale(1) rotate(0deg)", opacity: 1 },
    ], { duration: 245, delay: 60, easing: "ease-out", fill: "both" });
  }

  if (!stages.length) return null;
  document.body.append(overlay);
  for (const { control } of stages) control.setAttribute("data-theme-vortex-source", "");

  function reposition() {
    for (const { control, stage } of stages) {
      const art = visibleThemeArt(control);
      if (art) position(stage, art);
    }
  }
  window.addEventListener("scroll", reposition, { passive: true, signal: listeners.signal });
  window.addEventListener("resize", reposition, { signal: listeners.signal });

  return {
    absorbed: Promise.allSettled(outgoing),
    release() {
      const animations = [];
      reposition();
      for (const { control, stage, debris, hole } of stages) {
        debris.remove();
        const art = visibleThemeArt(control);
        if (art) {
          const incoming = copyThemeArt(captureThemeArt(control, art));
          stage.append(incoming);
          animations.push(incoming.animate([
            { transform: "rotate(-96deg) scale(0.025)", filter: "brightness(1.4)" },
            { transform: "rotate(-47deg) scale(0.44)", filter: "brightness(1.23)", offset: 0.32 },
            { transform: "rotate(6deg) scale(1.1)", filter: "brightness(1.07)", offset: 0.72 },
            { transform: "rotate(0deg) scale(1)", filter: "brightness(1)" },
          ], { duration: 365, easing: "cubic-bezier(0.31, 0.1, 0.22, 1)", fill: "both" }).finished);
        }
        hole.animate([
          { transform: "scale(1) rotate(0deg)", opacity: 1 },
          { transform: "scale(1.2) rotate(14deg)", opacity: 0.92, offset: 0.24 },
          { transform: "scale(0.53) rotate(42deg)", opacity: 0 },
        ], { duration: 335, easing: "ease-out", fill: "forwards" });
      }
      return Promise.allSettled(animations);
    },
    dispose() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      for (const { control } of stages) control.removeAttribute("data-theme-vortex-source");
      for (const animation of overlay.getAnimations({ subtree: true })) animation.cancel();
      overlay.remove();
    },
  };
}
