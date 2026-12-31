// One layout change per toggle. Keep the fixed sky and sticky navigation
// outside the moving reading column and leave scrolling to the reader.
export function installNewsArchive(reduced: MediaQueryList) {
  let running: {
    opening: boolean; scroll: number; view: number;
    start: { opening: boolean; offset: number }; cancel: () => void;
  } | undefined;
  const portrait = matchMedia("(orientation: portrait)");
  const travelTime = (opening: boolean) => opening ? 420 : 320;

  document.addEventListener("click", event => {
    if (event.defaultPrevented || reduced.matches || !(event.target instanceof Element)) return;
    const summary = event.target.closest<HTMLElement>(".news-archive > summary");
    const archive = summary?.parentElement;
    const fold = summary?.nextElementSibling;
    const main = summary?.closest("main");
    if (!main || !summary || !(archive instanceof HTMLDetailsElement) ||
        !(fold instanceof HTMLElement) || !fold.animate) return;
    event.preventDefault();

    // Sample before releasing the old effects. Always animate forward from
    // this pose: a negative playback rate can snap the composited layer to
    // its first frame even while computed opacity is still changing.
    const { clientHeight: view, clientWidth: width } = document.documentElement;
    const previous = running?.scroll === scrollY && running.view === view ? running : undefined;
    const opening = running ? !running.opening : !archive.open;
    const before = summary.getBoundingClientRect().top;
    const opacity = running ? Number(getComputedStyle(fold).opacity) : Number(archive.open);
    running?.cancel();
    archive.open = true;
    archive.toggleAttribute("data-closing", !opening);
    fold.inert = !opening;
    fold.dataset.moving = "";

    // Reveal the first update, not the entire archive. Let the reader
    // scroll to older items without moving More out from under a finger.
    const box = summary.getBoundingClientRect();
    const experience = main.querySelector<HTMLElement>(".experience");
    // In portrait Experience follows the fold. Keep the final layout in
    // place and reveal just as much space as the section has moved.
    const following = portrait.matches ? experience : null;
    const bounds = fold.getBoundingClientRect();
    const { height } = bounds;
    const travel = following ? height : 0;
    // Clip at the next section's divider, not at the top of the text.
    const gap = following ? Math.max(0, following.getBoundingClientRect().top - bounds.bottom - 1) : 0;
    const lift = 6;
    const clip = Math.max(0, height - gap - lift);
    // A reversal keeps the same scroll position and swaps the endpoints.
    let shift = 0;
    if (!previous && opening) {
      const first = fold.querySelector("li") ?? fold;
      const end = Math.min(bounds.bottom, first.getBoundingClientRect().bottom + 12);
      if (end > view) {
        const header = document.querySelector(".masthead--glass")?.getBoundingClientRect().bottom ?? 0;
        shift = Math.min(Math.max(0, box.top - header - 12), end - view);
      }
    } else if (!previous) {
      // A shorter document may no longer support the current scroll position.
      const padding = parseFloat(getComputedStyle(document.body).paddingBottom);
      const minimum = parseFloat(getComputedStyle(archive).minHeight) || 0;
      // Subtract the fold only when Experience moves up with it.
      const otherEnd = (experience?.getBoundingClientRect().bottom ?? 0) - travel;
      const closedEnd = Math.max(box.bottom, box.top + minimum, otherEnd) + padding;
      // Match scrollHeight's rounding before WebKit truncates a fractional
      // scroll target, which otherwise leaves the reader a pixel above it.
      const limit = Math.max(0, Math.round(scrollY + closedEnd) - view);
      shift = Math.min(0, limit - scrollY);
    }
    // Settle the actual scroll once and invert the visual displacement
    // before paint. No animation changes document geometry per frame.
    if (Math.abs(shift) >= 1) window.scrollBy({ top: shift, behavior: "instant" });
    const offset = before - summary.getBoundingClientRect().top;
    const start = previous?.start ?? { opening, offset };
    const to = start.opening === opening ? 0 : start.offset;

    const target = Number(opening);
    // On a remeasurement the fold may be nearly invisible while the
    // column still has a long way to travel. Give both the same clock.
    const distance = Math.min(1, Math.max(Math.abs(target - opacity), Math.abs(offset - to) / Math.max(1, height)));
    // Even a short return needs several readable frames at a low refresh rate.
    const duration = 160 + (travelTime(opening) - 160) * distance;
    const options = { duration, easing: "cubic-bezier(.32,.16,.46,1)", fill: "both" as const };
    const pose = (value: number) => ({
      opacity: value, transform: "translateY(" + (value - 1) * lift + "px)",
      ...(following && { clipPath: "inset(0 0 " + (1 - value) * clip + "px 0)" }),
    });
    const fade = fold.animate([pose(opacity), pose(target)], options);
    const follow = following?.animate([opacity, target].map(value => ({
      transform: "translateY(" + (value - 1) * travel + "px)",
    })), options);
    const slide = Math.abs(start.offset) >= .5
      ? main.animate([offset, to].map(y => ({ transform: "translateY(" + y + "px)" })), options)
      : undefined;
    // The viewport can move More away from the finger before a second
    // tap lands. Keep just that strip of the summary tappable in transit.
    if (slide && event.detail) {
      // Keep the original tap point through repeated reversals without
      // covering an entire multi-year archive on a long return.
      const reach = Math.sign(start.offset) * Math.min(Math.abs(start.offset), box.height * 2);
      summary.style.setProperty("--tap-x", event.clientX - box.left + "px");
      summary.style.setProperty("--tap-shift", reach + "px");
      summary.dataset.sliding = "";
    }

    const scope = new AbortController();
    const cancel = () => {
      scope.abort();
      delete summary.dataset.sliding;
      summary.style.removeProperty("--tap-x");
      summary.style.removeProperty("--tap-shift");
      fade.cancel();
      follow?.cancel();
      slide?.cancel();
      running = undefined;
    };
    const finish = () => {
      if (scope.signal.aborted) return;
      // Exchange the final translation for real scroll in the same paint.
      if (to) window.scrollBy({ top: -to, behavior: "instant" });
      archive.open = opening;
      archive.removeAttribute("data-closing");
      fold.inert = false;
      fold.removeAttribute("data-moving");
      cancel();
      window.academicDial.remeasure();
    };
    if (!distance) return finish();
    running = { opening, scroll: scrollY, view, start, cancel };
    // A press can straddle the last frame. Let the animation reach its
    // endpoint, but retain the hit area and return path through the click.
    let pressed = false;
    const settle = () => {
      if (!pressed && fade.playState === "finished") finish();
    };
    fade.onfinish = settle;
    if (slide) {
      const listen = { signal: scope.signal, capture: true };
      summary.addEventListener("pointerdown", event => {
        if (event.isPrimary && event.button === 0) pressed = true;
      }, listen);
      const release = () => {
        if (!pressed) return;
        pressed = false;
        if (fade.playState === "finished") requestAnimationFrame(settle);
      };
      window.addEventListener("pointerup", release, listen);
      window.addEventListener("pointercancel", release, listen);
      window.addEventListener("blur", release, { signal: scope.signal });
    }
    window.addEventListener("resize", () => {
      if (document.documentElement.clientWidth !== width) finish();
    }, { signal: scope.signal });
    reduced.addEventListener("change", finish, { signal: scope.signal });
    portrait.addEventListener("change", finish, { signal: scope.signal });
    document.addEventListener("astro:before-swap", event => {
      // Cancelling a pending navigation can keep this exact article alive.
      if (event.newDocument !== document) finish();
    }, { signal: scope.signal });
    document.addEventListener("visibilitychange", finish, { signal: scope.signal });
  });
}
