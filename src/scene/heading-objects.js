import { animateDay } from "./day-gestures";
import { animateReview } from "./review-day";
import { animateSky, prepareFilm } from "./night-gestures";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const theme = () => document.documentElement.dataset.academicTheme === "night" ? "night" : "day";
const glide = "cubic-bezier(.4,0,.2,1)";
const settle = "cubic-bezier(.22,.72,.23,1)";
// The last few frames are already settling back into the still drawing.
const hasMotionLeft = track => track.effect.getComputedTiming().endTime - track.currentTime > 320;

// Sample the short SVG curve once. Line, pen tip, and passing light use the
// same distance at each instant, including through corners and acceleration.
const paths = new WeakMap();
function pathSamples(path) {
  if (!paths.has(path)) {
    const length = path.getTotalLength();
    const points = Array.from({ length: 49 }, (_, index) => {
      const t = index / 48;
      const distance = t * t * (3 - 2 * t);
      const { x, y } = path.getPointAtLength(distance * length);
      return { x, y, distance, offset: t };
    });
    paths.set(path, points);
  }
  return paths.get(path);
}

// Click animations stay inside the drawing. The theme only changes the
// opacity and position of the outer SVG, so neither restarts the other.
function draw(button) {
  const night = theme() === "night";
  const art = button.querySelector(night ? ".heading-night-art" : ".heading-day-art");
  const kind = button.dataset.headingObject;
  const tracks = [];
  function play(target, frames, duration, delay = 0, easing = "linear") {
    const layer = typeof target === "string" ? art.querySelector(target) : target;
    const track = layer.animate(frames, { duration, delay, easing, fill: "both" });
    tracks.push(track);
  }
  if (night) animateSky(art, kind, play);
  else if (kind === "service") animateReview(art, play, pathSamples);
  else animateDay(art, kind, play, pathSamples);
  return tracks;
}

function bindDrawing(button, signal) {
  prepareFilm(button, signal, reduced);
  let tracks = [];
  const blends = [];
  let timer;
  let observer;
  let settling;
  let filmTime;
  let waiting = false;
  let waitForFilm = true;
  function unschedule() {
    waiting = false;
    observer?.disconnect();
    observer = undefined;
    settling?.disconnect();
    settling = undefined;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", preview);
  }
  function stop() {
    unschedule();
    delete button.dataset.preview;
    for (const track of tracks) track.cancel();
    for (const blend of blends.splice(0)) blend.cancel();
    filmTime = undefined;
    tracks = [];
  }
  function reset() {
    stop();
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", theme() === "night" ? button.dataset.nightLabel : button.dataset.dayLabel);
  }

  function release() {
    // Fade the trail in place. Follow the original hinge on the return
    // journey rather than decomposing a flipped page into a rotation.
    unschedule();
    delete button.dataset.preview;
    button.setAttribute("aria-pressed", "false");
    if (reduced.matches) return stop();
    const poses = tracks.map(track => {
      const node = track.effect.target;
      const { opacity, transform, strokeDashoffset, fill } = getComputedStyle(node);
      return { track, node, opacity, transform, strokeDashoffset, fill };
    });
    for (const blend of blends.splice(0)) blend.cancel();
    tracks = [];
    for (const pose of poses) {
      const { track, node, opacity, transform, strokeDashoffset, fill } = pose;
      if (node.matches(".heading-day-art .leaf") && track.currentTime > 0) {
        track.playbackRate = -1.45;
        track.play();
        tracks.push(track);
        continue;
      }
      if (node.matches(".film-strip") && hasMotionLeft(track)) filmTime ??= track.currentTime;
      track.cancel();
      if (node.matches(".still-sky")) {
        // Restore the black hole beneath its frozen frame before fading the
        // frame away. The two layers must never both go dark mid-release.
        tracks.push(node.animate([{ opacity }, { opacity: 1 }], { duration: 160, easing: settle }));
      } else if (node.matches(".film-strip")) {
        if (Number(opacity) > 0) tracks.push(node.animate(
          [{ transform, opacity }, { transform, opacity: 0 }], { duration: 220, easing: "ease-in" }));
      } else if (node.matches(".trace")) {
        tracks.push(node.animate([{ opacity, strokeDashoffset }, { opacity: 0, strokeDashoffset }],
          { duration: 465, easing: "ease-out" }));
      } else if (node.getAttribute("opacity") === "0") {
        if (Number(opacity) > 0) tracks.push(node.animate(
          [{ transform, opacity, strokeDashoffset }, { transform, opacity: 0, strokeDashoffset }], { duration: 220, easing: settle }));
      } else {
        // Let the browser interpolate back to the underlying SVG attributes.
        tracks.push(node.animate([{ transform, opacity, fill }, {}],
          { duration: 530, easing: glide }));
      }
    }
    const returning = tracks;
    Promise.allSettled(returning.map(track => track.finished)).then(() => {
      if (tracks === returning) stop();
    });
  }
  function startDrawing() {
    tracks = draw(button);
    const playing = tracks;
    // All night drawings, including the accretion film and its fallback,
    // end on their resting pose. Release the button with the last frame.
    const oneShot = theme() === "night";
    if (!oneShot && !button.dataset.preview) return;
    Promise.allSettled(playing.map(track => track.finished)).then(() => {
      if (tracks !== playing) return;
      if (oneShot) {
        // The old drawing may finish before the sky reaches its midpoint.
        // Keep the press until the new face takes over or the dial reverses.
        if (!settling) reset();
      } else if (button.dataset.preview) timer = setTimeout(release, 235);
    });
  }
  function begin(replay = false) {
    // A third press can land during the return. Keep that exact pose for a
    // short blend and let the next gesture start underneath it.
    const face = button.querySelector(".heading-" + theme() + "-art");
    const interrupted = tracks.filter(track =>
      (replay || track.playState === "running" || track.playState === "paused") &&
      face.contains(track.effect.target)
    ).map(track => {
      const node = track.effect.target;
      const { transform, opacity, strokeDashoffset, fill } = getComputedStyle(node);
      // Never tween an atlas transform across neighbouring cells.
      if (node.matches(".film-strip, .still-sky")) return { node, from: { opacity } };
      return { node, from: { transform, opacity, strokeDashoffset, fill } };
    });
    const resume = interrupted.some(({ node }) => node.matches(".film-strip")) && filmTime;
    stop();
    if (reduced.matches) return;
    startDrawing();
    if (resume) for (const track of tracks) track.currentTime = resume;
    for (const { node, from } of interrupted) {
      const easing = node.matches(".film-strip") ? settle : "ease-in-out";
      blends.push(node.animate([from, {}], { duration: 180, easing }));
    }
  }
  // A press made during a dissolve belongs to the final drawing. React to
  // the visible face immediately, and transfer the gesture if it changes.
  function followExposure() {
    const root = document.documentElement;
    const initial = theme();
    const changing = () => root.hasAttribute("data-twilight") || root.dataset.academicPreference !== theme();
    if (reduced.matches || !changing()) return;
    settling = new MutationObserver(() => {
      if (changing() || initial !== theme()) return;
      settling.disconnect();
      settling = undefined;
      // A reversal that never crossed the midpoint has no theme-change
      // event. Honour the press here if its original gesture has run out.
      if (initial === "night" && !tracks.some(hasMotionLeft)) begin(true);
    });
    settling.observe(root, { attributes: true, attributeFilter: ["data-twilight", "data-academic-preference", "data-academic-theme"] });
  }
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") {
      // The previous face may still be pressed when the dial turns.
      if (!settling && !reduced.matches && document.documentElement.dataset.academicPreference !== theme()) {
        followExposure();
        return;
      }
      release();
      return;
    }
    unschedule();
    // Keep an active preview, but replay if only the resting pose remains.
    const previewing = !!button.dataset.preview;
    const active = previewing && tracks.some(hasMotionLeft);
    if (active) delete button.dataset.preview;
    else begin(previewing);
    button.setAttribute("aria-pressed", "true");
    followExposure();
  }, { signal });

  reset();
  button.disabled = false;
  // The page controller retires pending previews only when the old article
  // is actually detached. A cancelled navigation retains its observers.
  document.addEventListener("academic-theme-change", () => {
    button.setAttribute("aria-label", theme() === "night" ? button.dataset.nightLabel : button.dataset.dayLabel);
    if (waiting) {
      // The arriving page still owns its one shot, even if the final
      // drawing changes several times before the sky finishes blending.
      return;
    }
    if (settling) {
      begin();
      followExposure();
      return;
    }
    if (!tracks.length || reduced.matches) return reset();
    // The outgoing pen or page can still be visible at the midpoint.
    // Let it settle in place while its ink fades.
    release();
  }, { signal });
  reduced.addEventListener("change", reset, { signal });
  signal.addEventListener("abort", stop, { once: true });

  function preview() {
    if (!waiting || signal.aborted || reduced.matches || !button.isConnected) return;
    if (document.hidden) {
      document.addEventListener("visibilitychange", preview, { once: true, signal });
      return;
    }
    const root = document.documentElement;
    if (root.style.getPropertyValue("--glass-night") || root.dataset.academicPreference !== theme()) {
      // Wait for the final exposure, including a reversal or a late WebGL
      // handoff. Only observe the root while a drawing is actually pending.
      settling ??= new MutationObserver(() => {
        if (!waiting || root.style.getPropertyValue("--glass-night") ||
            root.dataset.academicPreference !== theme()) return;
        settling.disconnect();
        settling = undefined;
        timer = setTimeout(preview, 70);
      });
      settling.observe(root, { attributes: true, attributeFilter: ["style", "data-academic-theme", "data-academic-preference"] });
      return;
    }
    const rect = button.getBoundingClientRect();
    if ((rect.top < -1 || rect.bottom > innerHeight + 1) && "IntersectionObserver" in window) {
      // The News column stacks below Research on a phone. Save its single
      // arrival gesture for when the reader can actually see the heading.
      if (!observer) {
        observer = new IntersectionObserver(([entry]) => {
          if (!waiting || entry.intersectionRatio < .98) return;
          observer?.disconnect();
          observer = undefined;
          timer = setTimeout(preview, 120);
        }, { threshold: .98 });
        observer.observe(button);
      }
      return;
    }
    const film = theme() === "night" && button.querySelector(".film-strip:not([data-decoded])");
    if (film && waitForFilm) {
      // Give a pending image a little time on a cold connection. This only
      // defers the automatic preview, never a click or article navigation.
      waitForFilm = false;
      const resume = () => {
        clearTimeout(timer);
        observer?.disconnect();
        observer = undefined;
        if (waiting) preview();
      };
      observer = new MutationObserver(resume);
      observer.observe(film, {attributes: true, attributeFilter: ["data-decoded"]});
      timer = setTimeout(resume, 380);
      return;
    }
    waiting = false;
    button.dataset.preview = theme();
    startDrawing();
  }
  return {
    cue(delay) {
      waiting = true;
      if (document.documentElement.dataset.moduleReveal === "queued") {
        document.addEventListener("visual:entry", () => {
          if (waiting) timer = setTimeout(preview, delay);
        }, { signal, once: true });
      } else timer = setTimeout(preview, delay);
    },
  };
}

let page;
export function bindHeadingObjects(preview = false, delay = 220) {
  page?.abort();
  page = new AbortController();
  const { signal } = page;
  const buttons = Array.from(document.querySelectorAll("[data-heading-object]"));
  // Follow the portrait reading order without measuring the page at startup.
  if (matchMedia("(orientation: portrait)").matches) {
    const experience = buttons.find(button => button.dataset.headingObject === "experience");
    if (experience) buttons.push(...buttons.splice(buttons.indexOf(experience), 1));
  }
  const drawings = buttons.map(button => bindDrawing(button, signal));
  if (!preview || reduced.matches) return;
  // The curves are already in the document. No extra network request.
  drawings.forEach((drawing, i) => drawing.cue(delay + i * 540));
  // Keep old drawings in motion through the content fade. The next binding
  // aborts this page and its observers after the old content is detached.
}
