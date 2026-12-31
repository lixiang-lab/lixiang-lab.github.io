// Installed at the start of the body, before the switch is interactive.
// The parser can discover the stylesheet before downloading this block.
(() => {
  if (window.academicDial) return;
  const root = () => document.documentElement;
  const html = root();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // Measure before the article is parsed, including on short documents.
  // Overlay scrollbars take no space. Zoom and monitor changes can alter
  // the width in CSS pixels, but a theme change never needs a layout read.
  let measuredScale;
  function reserveScrollbar() {
    if (measuredScale === devicePixelRatio) return;
    measuredScale = devicePixelRatio;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;contain:strict;overflow:scroll;width:100px;height:100px";
    document.body.append(probe);
    const space = probe.offsetWidth - probe.clientWidth;
    probe.remove();
    if (space) root().style.setProperty("--scrollbar-space", space + "px");
    else root().style.removeProperty("--scrollbar-space");
  }
  reserveScrollbar();
  window.addEventListener("resize", reserveScrollbar);
  // A few slow startup frames are common on a cold GPU. Only merge
  // plates on large touch screens with a persistently slow compositor.
  // Decide between transitions, never halfway through a gesture.
  let mergePlates = false;
  let lightBudget = 690000;
  if (html.hasAttribute("data-touch-sky") && !reduced.matches &&
      Math.min(innerWidth, innerHeight) >= 600) {
    const sample = () => {
      let last, start, count = 0, slow = 0;
      function frame(now) {
        if (document.hidden || reduced.matches) return;
        if (!count) start = now;
        if (last && now - last > 30) slow++;
        last = now;
        if (++count <= 12) requestAnimationFrame(frame);
        else {
          mergePlates = slow >= 7;
          // Only a sustained sub-25 Hz opening needs the lower overlap budget.
          // Lock it for the entire gesture, even on a mid-blend reversal.
          if (mergePlates && now - start > 480) lightBudget = 460000;
        }
      }
      requestAnimationFrame(frame);
    };
    if (html.dataset.moduleReveal === "queued")
      document.addEventListener("visual:entry", sample, { once: true });
    else sample();
  }
  if (html.dataset.moduleReveal === "queued") {
    // Start on a visible frame, even if the first composite took longer
    // than the stylesheets and fonts.
    const begin = () => {
      if (html.dataset.moduleReveal !== "queued") return;
      html.dataset.moduleReveal = "playing";
      document.dispatchEvent(new Event("visual:entry"));
    };
    // The first frame already carries legible ink. A slow portrait never
    // gates the article, and its box has the final size before decode.
    const prepare = () => {
      const photo = document.querySelector(".about-portrait img");
      if (photo && !photo.complete) {
        photo.decode?.().then(() => {
          if (photo.isConnected && !reduced.matches && !document.hidden)
            photo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
        }, () => {});
      }
      requestAnimationFrame(begin);
    };
    if (window.PerformanceObserver?.supportedEntryTypes?.includes("paint")) {
      // An overloaded compositor can miss the watchdog while the page
      // is still waiting for its first visible frame. Give it two more
      // render opportunities and let a real paint win either way.
      let fallback = 0;
      const ready = () => {
        paint.disconnect();
        clearTimeout(timer);
        cancelAnimationFrame(fallback);
        if (html.dataset.moduleReveal === "queued") prepare();
      };
      const paint = new PerformanceObserver(list => {
        if (list.getEntriesByName("first-contentful-paint").length) ready();
      });
      const timer = setTimeout(() => {
        fallback = requestAnimationFrame(() => { fallback = requestAnimationFrame(ready); });
      }, 1400);
      paint.observe({ type: "paint", buffered: true });
    } else {
      requestAnimationFrame(() => requestAnimationFrame(prepare));
    }
    // Keyboard users and readers who scroll can immediately take over
    // even if the rest of the JS is still on its way.
    const reveal = () => {
      const pending = html.dataset.moduleReveal === "queued";
      delete html.dataset.moduleReveal;
      delete html.dataset.morning;
      if (pending) document.dispatchEvent(new Event("visual:entry"));
    };
    document.addEventListener("animationend", event => {
      if (event.animationName === "morning-light") delete html.dataset.morning;
    });
    document.addEventListener("focusin", e => {
      if (e.target.closest?.("main")) reveal();
    }, { once: true });
    window.addEventListener("scroll", () => { if (scrollY > 0) reveal(); }, { once: true, passive: true });
    // Also settle a slow standalone document without truncating a late start.
    document.addEventListener("visual:entry", () => setTimeout(() => {
      if (html.dataset.moduleReveal === "playing") reveal();
    }, 1800), { once: true });
  }
  const getTheme = () =>
    root().dataset.academicTheme === "night" ? "night" : "day";
  let preferred = getTheme();
  const dial = () => document.querySelector("[data-academic-theme-switch]");
  // Keep the current palette on a reversal. Cross to the new light over
  // the first half of the remaining journey, never on the click itself.
  const travelTime = (distance, rising) => 80 + (rising ? 420 : 380) * distance;
  function daylightPath(from, to, current) {
    const dawn = 1 - to;
    if (from === 0 || from === 1 || from === to) return () => dawn;
    return phase => {
      const t = Math.min(1, Math.max(0, 2 * (phase - from) / (to - from)));
      return current + (dawn - current) * t * t * (3 - 2 * t);
    };
  }
  // Dawn lingers in blue hour, then opens into softer diffuse light.
  const exposure = (t, dawn) =>
    t + t * (1 - t) * (.92 * (.5 - t) + dawn * (.13 + .21 * (.5 - t)));
  // Sampled along the zenith of the sky pass. Keep the mobile browser
  // tint in step without asking the GPU to read back a single pixel.
  const zenith = ["#e0e7f2", "#c0cfe8", "#98afd5", "#6a89b5", "#456a94",
    "#34537c", "#223657", "#18253e", "#10192c", "#0b1221"];
  const morningSky = ["#e8eff7", "#c1d6ec", "#93b7da", "#6085b2", "#375982",
    "#213e65", "#162d4d", "#10213b", "#0b172d", "#09101e"];
  function tintBrowser(progress, dawn = 0) {
    const bar = document.querySelector("meta[name=theme-color]");
    if (!bar) return;
    const step = Math.round(progress * (zenith.length + 1));
    const colors = dawn > .5 ? morningSky : zenith;
    const color = step === 0 ? bar.dataset.day : step > colors.length ? bar.dataset.night : colors[step - 1];
    if (color && bar.content !== color) bar.content = color;
  }
  // Share the same ink timing while the sky is still loading. Measure all
  // visible lines together, only when the viewport or article changes.
  let dirty = true, rows = [], dialElevation = 0;
  // Exposure at which dark and light type have the same contrast against
  // the touch gradient, sampled from zenith to horizon at 10% intervals.
  const eveningInk = [.445, .472, .503, .537, .567, .594, .618, .639, .658, .675, .690];
  const morningInk = [.408, .445, .490, .541, .583, .618, .647, .671, .692, .709, .725];
  function atHeight(samples, fraction) {
    const t = Math.max(0, Math.min(10, fraction * 10));
    const i = Math.min(9, Math.floor(t));
    return samples[i] + (samples[i + 1] - samples[i]) * (t - i);
  }
  function measure() {
    const nodes = document.querySelectorAll(
      ".masthead--glass, .about-focus, .about-contact, .about-bio, .biography p, " +
      "#main > p, #main h1, #main h2, .experience-group h3, .service-group h3, .research-summary, .research figcaption, .about-news li, " +
      ".academic-list li, .history summary, .pub-title, .pub-index > *, .pub-authors, .pub-citation, .pub-actions"
    );
    const sky = document.querySelector("#sky");
    const height = sky.clientHeight || innerHeight;
    const aspect = sky.clientWidth / height;
    const live = root().hasAttribute("data-rendering");
    const touch = root().hasAttribute("data-touch-sky");
    const bounds = Array.from(nodes, node => node.getBoundingClientRect());
    rows = [];
    nodes.forEach((row, i) => {
      const box = bounds[i];
      if (!box.height || box.bottom < -50 || box.top > height + 50) {
        if (row.hasAttribute("data-elevation")) clearRow(row);
        return;
      }
      // A single exposure for a reading group, including inline links. A
      // sentence can wrap onto a line shared with the next one. Sampling
      // their individual boxes would split that line into opposing colours.
      const top = Math.max(0, box.top);
      const y = Math.max(0, Math.min(1, (top + Math.min(box.bottom, height)) / (2 * height)));
      const elevation = (.5 - y) * .29;
      if (row.classList.contains("masthead--glass")) dialElevation = elevation;
      const x = (box.left + box.width * .5) / Math.max(1, aspect * height) - .5;
      // Equal-contrast stops fitted to the two light fields at relative
      // luminance .18. The sunrise rim is brighter on the eastern edge.
      // Compute once on layout changes, without reading pixels on the GPU.
      let dusk, dawn;
      if (live) {
        dusk = .411 + .23 * y + .063 * y * y - .11 * x * y ** 4;
        dawn = .371 + .225 * y + .20 * y * y + .17 * x * y ** 3;
      } else if (touch) {
        const level = lightHeight(y);
        dusk = atHeight(eveningInk, level);
        dawn = atHeight(morningInk, level);
      } else {
        // Desktop still sky while the renderer downloads. Its twilight
        // gradients overlap at 39–65% instead of the full shader's range.
        dusk = .465 + .115 * y;
        dawn = .50 + .1 * y;
      }
      row.style.setProperty("--elevation", elevation.toFixed(4));
      if (!row.classList.contains("masthead--glass") && !row.classList.contains("about-contact")) {
        // The two endpoints only depend on position. All frames, including
        // reversals, interpolate them using the sky's existing dawn clock.
        row.style.setProperty("--ink-evening", (100 * dusk).toFixed(3) + "%");
        row.style.setProperty("--ink-offset", (dawn - dusk).toFixed(5));
      }
      rows.push({ row, dusk, offset: dawn - dusk, state: row.dataset.elevation });
    });
    dirty = false;
  }
  function clearRow(row) {
    row.removeAttribute("data-elevation");
    row.style.removeProperty("--elevation");
    row.style.removeProperty("--ink-evening");
    row.style.removeProperty("--ink-offset");
  }
  function remeasure() { dirty = true; }
  window.addEventListener("resize", remeasure);
  document.addEventListener("toggle", remeasure, true);
  window.addEventListener("scroll", remeasure, { passive: true });
  document.fonts?.addEventListener("loadingdone", remeasure);
  // The sky and dial persist. Only the incoming article needs measuring
  // and recolouring here. Leave the next sky paint to the animation clock.
  document.addEventListener("astro:after-swap", () => {
    remeasure();
    const progress = parseFloat(root().style.getPropertyValue("--glass-night"));
    if (Number.isFinite(progress))
      updateInk(progress / 100, parseFloat(root().style.getPropertyValue("--dawn")) / 100 || 0);
  });
  function updateInk(progress, dawn) {
    if (dirty) measure();
    for (const group of rows) {
      const state = progress >= group.dusk + dawn * group.offset ? "light" : "dark";
      if (group.state !== state) {
        group.row.dataset.elevation = group.state = state;
      }
    }
  }
  function setExposure(progress, dawn = 0) {
    if (root().hasAttribute("data-touch-sky")) paintTouchLight(progress, dawn);
    if (progress === undefined) {
      for (const { row } of rows) clearRow(row);
      rows = [];
      dirty = true;
      tintBrowser(Number(preferred === "night"));
      dial()?.style.removeProperty("--orbit");
      root().style.removeProperty("--glass-night");
      root().style.removeProperty("--sky-wave");
      root().style.removeProperty("--dawn");
      delete root().dataset.twilight;
      return;
    }
    updateInk(progress, dawn);
    if (!root().hasAttribute("data-twilight")) root().dataset.twilight = "";
    const wave = 4 * progress * (1 - progress);
    tintBrowser(progress, dawn);
    const local = progress + wave * dialElevation;
    const t = local < .55 ? local / .55 : (1 - local) / .45;
    dial()?.style.setProperty("--orbit", (52 * t * t * (3 - 2 * t)).toFixed(2) + "deg");
    const morning = (100 * dawn).toFixed(2) + "%";
    if (root().style.getPropertyValue("--dawn") !== morning)
      root().style.setProperty("--dawn", morning);
    root().style.setProperty("--sky-wave", (100 * wave).toFixed(2) + "%");
    root().style.setProperty("--glass-night", (100 * progress).toFixed(2) + "%");
  }
  let fallbackFrame = 0, stillPhase = 0, stillDawn = 0;
  function finishFallback() {
    cancelAnimationFrame(fallbackFrame);
    fallbackFrame = 0;
    delete root().dataset.skyFallback;
    setExposure();
    root().dataset.academicTheme = preferred;
    document.dispatchEvent(new Event("visual:theme"));
  }
  // The preference is usable even before the WebGL module has downloaded.
  // Keep a single owner of the animation if initialization finishes mid-click.
  function fadeStillSky() {
    if (!fallbackFrame) stillPhase = Number(getTheme() === "night");
    cancelAnimationFrame(fallbackFrame);
    const from = stillPhase;
    const to = Number(preferred === "night");
    if (to === from) return finishFallback();
    const travel = travelTime(Math.abs(to - from), !to);
    // Match the live sky's maximum step. A fixed 64 ms jump used to
    // skip most of the contrast handoff on a late phone frame.
    const maxStep = Math.max(32, travel * .07);
    const path = daylightPath(from, to, stillDawn);
    const start = performance.now();
    let last = start, elapsed = 0;
    root().dataset.skyFallback = "";
    function tick(now) {
      // Recover missed frames without waiting for a full second on
      // software compositors. A reversal starts at the displayed phase.
      const dt = Math.max(0, now - last);
      last = now;
      elapsed += Math.max(0, Math.min(now - start - elapsed, dt * 1.25, maxStep));
      if (elapsed >= travel) return finishFallback();
      const t = elapsed / travel;
      stillPhase = from + (to - from) * t * t * (3 - 2 * t);
      stillDawn = path(stillPhase);
      const value = exposure(stillPhase, stillDawn);
      setExposure(value, stillDawn);
      const mode = value >= .55 ? "night" : "day";
      if (getTheme() !== mode) root().dataset.academicTheme = mode;
      fallbackFrame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  function labelDial(button) {
    button.setAttribute("aria-label", preferred === "day" ? "Switch to night mode" : "Switch to day mode");
  }
  // The server emits the day label. On a night reload, repair it as
  // soon as the parser reaches the switch, before deferred modules run.
  if (preferred === "night") {
    const parsed = new MutationObserver(() => {
      const button = dial();
      if (!button) return;
      parsed.disconnect();
      labelDial(button);
    });
    parsed.observe(document.body, { childList: true, subtree: true });
  }
  function reflect() {
    root().dataset.academicPreference = preferred;
    if (reduced.matches && getTheme() !== preferred) root().dataset.academicTheme = preferred;
    root().classList.add("js");
    const button = dial();
    if (button) labelDial(button);
    const current = parseFloat(root().style.getPropertyValue("--glass-night"));
    tintBrowser(Number.isFinite(current) ? current / 100 : Number(getTheme() === "night"),
      parseFloat(root().style.getPropertyValue("--dawn")) / 100);
  }

  document.addEventListener("click", event => {
    if (!event.target.closest?.("[data-academic-theme-switch]")) return;
    // Read all text positions before changing the dial, SVGs or sky.
    // During a reversal keep any resize pending for the touch canvas too.
    if (dirty && !light && html.hasAttribute("data-touch-sky") && !reduced.matches && !document.hidden) measure();
    preferred = preferred === "day" ? "night" : "day";
    try {
      sessionStorage.setItem("academic-theme", preferred);
    } catch {}
    reflect();
    if (!root().hasAttribute("data-rendering") && !reduced.matches) fadeStillSky();
    else document.dispatchEvent(new Event("visual:theme"));
  });
  const settle = () => { if (fallbackFrame) finishFallback(); };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) settle();
  });
  reduced.addEventListener("change", settle);
  window.academicDial = {
    get preferred() { return preferred; },
    reflect, setExposure, travelTime, exposure, daylightPath, remeasure,
    restore(theme) {
      preferred = theme;
      if (!root().hasAttribute("data-rendering")) root().dataset.academicTheme = preferred;
      reflect();
      document.dispatchEvent(new Event("visual:theme"));
    },
  };

  // Spread first light towards the edges at blue hour. The reading area
  // stays on a shallow part of the gradient while a whole paragraph
  // changes polarity. Keep the full blue zenith and warm horizon.
  function lightHeight(t) {
    if (t < .2) return t * 1.9;
    if (t < .6) return .38 + (t - .2) * .1;
    return .42 + (t - .6) * 1.45;
  }
  // Only one of the moving sky plates contributes at a time. Paint it
  // directly into the light field during the overlap, leaving the original
  // CSS animations ticking so navigation and reversals retain their phase.
  let light, plates;
  // Decode the small opposite sky while idle. Leave the much larger
  // illustration films on demand, and respect data saving preferences.
  if (html.hasAttribute("data-touch-sky") && !navigator.connection?.saveData &&
      !navigator.connection?.effectiveType?.includes("2g")) {
    const warmSky = () => {
      if (document.hidden || reduced.matches || fallbackFrame) return;
      const sky = document.querySelector("#sky");
      if (!sky) return;
      const name = preferred === "day" ? "--night-frame" : "--day-frame";
      const url = getComputedStyle(sky).getPropertyValue(name).trim().match(/^url\(["']?(.+?)["']?\)$/)?.[1];
      if (!url) return;
      const image = new Image();
      image.fetchPriority = "low";
      image.src = url;
      image.decode?.().catch(() => {});
    };
    window.addEventListener("load", () => {
      if (window.requestIdleCallback) requestIdleCallback(warmSky, { timeout: 1200 });
      else setTimeout(warmSky, 650);
    }, { once: true });
  }
  // Reuse both decoded plates across rapid reversals and repeated fades.
  // Invalidate the pair together when rotating or resizing the viewport.
  function plate(sky, face) {
    const url = getComputedStyle(sky, face).backgroundImage.match(/^url\(["']?(.+?)["']?\)$/)?.[1];
    if (!url) return;
    const next = new Image();
    next.src = url;
    return next;
  }
  function setCover(cover) {
    if (cover === light.cover) return;
    light.cover = cover;
    light.sky.style.setProperty("--day-cover", cover.toFixed(5));
  }
  function paintTouchLight(progress, dawn) {
    if (progress === undefined) {
      light?.sky.removeAttribute("data-touch-light");
      light?.sky.style.removeProperty("--air");
      light?.sky.style.removeProperty("--day-cover");
      light = undefined;
      return;
    }
    if (!light?.sky.isConnected) {
      const sky = document.querySelector("#sky");
      if (!sky) return;
      light = { sky };
      if (mergePlates && window.DOMMatrixReadOnly) {
        try {
          light.ctx = sky.querySelector("canvas")?.getContext("2d", { alpha: false, willReadFrequently: true });
        } catch { /* Canvas blocked. Keep the CSS gradient. */ }
      }
    }
    const { sky, ctx } = light;
    // Keep both opacity endpoints unitless. Mixing a percentage into the
    // running morning-light keyframes makes Chromium switch discretely.
    const cover = Math.max(0, 1 - progress * 4);
    const lift = Math.max(0, Math.min(1, (progress - .36) / .16, (.82 - progress) / .18));
    const spread = lift * lift * (3 - 2 * lift);
    if (!ctx || ctx.isContextLost?.()) {
      setCover(cover);
      if (sky.hasAttribute("data-touch-light")) sky.removeAttribute("data-touch-light");
      if (spread !== light.spread) {
        light.spread = spread;
        sky.style.setProperty("--air", (100 * spread).toFixed(2) + "%");
      }
      return;
    }
    const canvas = ctx.canvas;
    if (dirty || !sky.hasAttribute("data-touch-light")) {
      const width = sky.clientWidth, height = sky.clientHeight;
      if (!plates || plates.sky !== sky || width !== plates.width || height !== plates.height ||
          !plates.day || !plates.night || (plates.day.complete && !plates.day.naturalWidth) ||
          (plates.night.complete && !plates.night.naturalWidth)) {
        plates = { sky, width, height, day: plate(sky, "::before"), night: plate(sky, "::after") };
        light.resize = true;
      }
    }
    // Read the animated pose before any style or drawing-buffer writes.
    // The merged surface itself supplies opacity except while decoding.
    const day = progress < .25;
    const image = day ? plates.day : progress > .7 ? plates.night : undefined;
    // An early click can precede image decoding, including after a turn.
    // Keep the native plate visible until the canvas has an exact pose.
    const native = (day || progress > .7) &&
      (!image?.complete || !image.naturalWidth || (day && root().hasAttribute("data-morning")));
    let plateRect;
    if (!native && image) {
      const style = getComputedStyle(sky, day ? "::before" : "::after");
      const pose = new DOMMatrixReadOnly(style.transform === "none" ? undefined : style.transform);
      const shift = parseFloat(style.translate) || 0;
      const width = parseFloat(style.width), height = parseFloat(style.height);
      const dx = pose.e + (style.translate.includes("%") ? shift * width / 100 : shift);
      const x = (plates.width - width) / 2 + dx, y = (plates.height - height) / 2 + pose.f;
      plateRect = [x, y, width, height];
    }
    if (native) setCover(cover);
    if (light.resize) {
      light.resize = false;
      const { width, height } = plates;
      const scale = Math.min(1, Math.sqrt(lightBudget / Math.max(1, width * height)));
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    }
    const { width: w, height: h } = canvas;
    // Use the same vertical axis as the CSS sky and text exposure.
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    const warm = Math.min(1, progress * 2);
    const cool = Math.max(0, Math.min(1, (progress - .5) * 2.6));
    const tint = (evening, morning, night) => evening.map((v, i) => {
      const paper = i === 2 ? 251 : 252;
      const sun = v + (morning[i] - v) * dawn;
      const day = paper + (sun - paper) * warm;
      return Math.round(day + (night[i] - day) * cool);
    });
    const zenith = tint([78, 102, 142], [56, 89, 136], [10, 20, 39]);
    const horizon = tint([255, 181, 119], [255, 223, 199], [25, 40, 70]);
    gradient.addColorStop(0, "rgb(" + zenith + ")");
    if (lift) {
      for (const point of [.20, .60]) {
        const f = point + (lightHeight(point) - point) * spread;
        const colour = zenith.map((v, i) => Math.round(v + (horizon[i] - v) * f));
        gradient.addColorStop(point, "rgb(" + colour + ")");
      }
    }
    gradient.addColorStop(1, "rgb(" + horizon + ")");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    if (plateRect) {
      const [x, y, width, height] = plateRect;
      ctx.globalAlpha = day ? cover : (progress - .7) / .3;
      ctx.drawImage(image, x * w / plates.width, y * h / plates.height,
        width * w / plates.width, height * h / plates.height);
      ctx.globalAlpha = 1;
    }
    const mode = native ? "base" : "merged";
    if (sky.dataset.touchLight !== mode) sky.dataset.touchLight = mode;
  }
})();
