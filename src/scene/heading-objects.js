import { prepareHeadingEarth } from "./heading-earth";
const headingMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isNight = () =>
  document.documentElement.dataset.academicTheme === "night";
const lampIgnition = [
  { offset: 0.14, opacity: 0.42, easing: "ease-out" },
  { offset: 0.29, opacity: 0.14, easing: "ease-out" },
  { offset: 0.45, opacity: 0.68, easing: "ease-out" },
  { offset: 0.57, opacity: 0.37, easing: "ease-out" },
  { offset: 1, opacity: 1 },
];

function animateHeadingLamp(button, lighting, night) {
  const art = night
    ? ".heading-night-art"
    : ".heading-object-art:not(.heading-night-art)";
  button
    .querySelectorAll(`${art} .heading-lamp-light, .heading-lamp-glow`)
    .forEach((layer) => {
      const brightness = Number(getComputedStyle(layer).opacity);
      layer.getAnimations().forEach((animation) => animation.cancel());
      if (headingMotion.matches) return;

      if (lighting) {
        layer.animate(
          [{ opacity: brightness, easing: "ease-out" }, ...lampIgnition],
          1060,
        );
      } else {
        layer.animate([{ opacity: brightness }, { opacity: 0 }], {
          duration: 650,
          easing: "cubic-bezier(0.38, 0, 0.32, 1)",
        });
      }
    });
}

const clockDuration = 3330;
const clockTimeline = [
  { time: 0, hours: 0, easing: "cubic-bezier(0.68, 0.04, 0.9, 0.6)" },
  { time: 2350, hours: 3, easing: "linear" },
  { time: 2940, hours: 6, easing: "cubic-bezier(0.33, 0.66, 0.67, 1)" },
  { time: clockDuration, hours: 7, easing: "linear" },
];

function rotateHeadingArt(element, frames, duration) {
  const transform = getComputedStyle(element).transform;
  const matrix = new DOMMatrixReadOnly(
    transform === "none" ? undefined : transform,
  );
  const angle = (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
  element.getAnimations().forEach((animation) => animation.cancel());
  element.style.transform = `rotate(${(angle + frames.at(-1).degrees) % 360}deg)`;

  if (!headingMotion.matches) {
    element.animate(
      frames.map(({ degrees, ...frame }) => ({
        ...frame,
        transform: `rotate(${angle + degrees}deg)`,
      })),
      duration,
    );
  }
}

function playHeadingClock(button, night) {
  if (night) {
    rotateHeadingArt(
      button.querySelector(".heading-galaxy-rotor"),
      [
        { degrees: 0, easing: "cubic-bezier(0.62, 0.025, 0.64, 1)" },
        { degrees: 1130 },
      ],
      2730,
    );
    return;
  }

  for (const [selector, degreesPerHour] of [
    [".heading-clock-hour", 30],
    [".heading-clock-minute", 360],
  ]) {
    const frames = clockTimeline.map(({ time, hours, easing }) => ({
      offset: time / clockDuration,
      degrees: hours * degreesPerHour,
      easing,
    }));
    rotateHeadingArt(button.querySelector(selector), frames, clockDuration);
  }
}

function playHeadingObject(heading) {
  const { button, nightMotion, spinEarth } = heading;
  const night = isNight();
  const object = button.dataset.headingObject;
  let earthPlayback;

  if (object === "clock") {
    playHeadingClock(button, night);
  } else if (night && nightMotion) {
    if (spinEarth) {
      earthPlayback = spinEarth();
    } else {
      if (button.hasAttribute("data-night-playing")) {
        button.removeAttribute("data-night-playing");
        // Flush the CSS animation cancellation before restarting it on a click.
        nightMotion.getAnimations();
      }
      button.setAttribute("data-night-playing", "");
    }
  } else {
    const pressed = heading.pressed !== "true";
    if (object === "lamp") animateHeadingLamp(button, pressed, night);
    heading.pressed = String(pressed);
    button.setAttribute("aria-pressed", heading.pressed);
  }

  const animations = button
    .getAnimations({ subtree: true })
    .filter((animation) => {
      const { target } = animation.effect;
      const currentArt =
        target.matches(".heading-lamp-glow") ||
        Boolean(target.closest(".heading-night-art")) === night;
      return (
        currentArt &&
        animation.transitionProperty !== "translate" &&
        Number.isFinite(animation.effect.getComputedTiming().endTime)
      );
    });
  const finished = animations.map((animation) => animation.finished);
  if (earthPlayback) finished.push(earthPlayback);

  const playback = Promise.allSettled(finished);
  heading.playback = playback;
  playback.then(() => {
    if (heading.playback !== playback) return;
    heading.playback = null;
    button.removeAttribute("data-night-playing");
  });
}

let page;
export function bindHeadingObjects() {
  page?.abort();
  page = new AbortController();
  const { signal } = page;
  const headingButtons = Array.from(
    document.querySelectorAll("[data-heading-object]"),
    (button) => ({
      button,
      dayLabel: button.dataset.dayLabel,
      pressed:
        button.dataset.headingObject === "clock"
          ? null
          : (button.getAttribute("aria-pressed") ?? "false"),
      nightMotion: button.querySelector("[data-night-motion]"),
    }),
  );

  function updateHeadingTheme() {
    const night = isNight();
    for (const heading of headingButtons) {
      const { button, dayLabel, pressed, nightMotion } = heading;
      heading.playback = null;
      button.setAttribute(
        "aria-label",
        night && button.dataset.nightLabel
          ? button.dataset.nightLabel
          : dayLabel,
      );
      button.removeAttribute("data-night-playing");
      if (pressed !== null && nightMotion) {
        if (night) button.removeAttribute("aria-pressed");
        else button.setAttribute("aria-pressed", pressed);
      }
      if (button.dataset.nightCredit) {
        if (night) button.title = button.dataset.nightCredit;
        else button.removeAttribute("title");
      }
    }
  }

  updateHeadingTheme();
  document.addEventListener("academic-theme-change", updateHeadingTheme, {
    signal,
  });

  for (const heading of headingButtons) {
    const { button, nightMotion } = heading;
    if (nightMotion?.hasAttribute("data-earth-texture")) {
      heading.spinEarth = prepareHeadingEarth(nightMotion, signal);
    }
    button.disabled = false;

    button.addEventListener("click", () => playHeadingObject(heading), {
      signal,
    });
  }
}
