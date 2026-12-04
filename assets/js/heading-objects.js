const headingMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isNight = () => document.documentElement.dataset.academicTheme === "night";
const headingButtons = Array.from(document.querySelectorAll("[data-heading-object]"), (button) => ({
  button,
  dayLabel: button.getAttribute("aria-label"),
  pressed: button.getAttribute("aria-pressed"),
  nightMotion: button.querySelector("[data-night-motion]"),
}));

function updateHeadingTheme() {
  const night = isNight();
  for (const { button, dayLabel, pressed, nightMotion } of headingButtons) {
    button.setAttribute("aria-label", night && button.dataset.nightLabel ? button.dataset.nightLabel : dayLabel);
    if (nightMotion) {
      button.removeAttribute("data-night-playing");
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
document.addEventListener("academic-theme-change", updateHeadingTheme);

const lampIgnition = [
  { offset: 0.14, opacity: 0.42, easing: "ease-out" },
  { offset: 0.29, opacity: 0.14, easing: "ease-out" },
  { offset: 0.45, opacity: 0.68, easing: "ease-out" },
  { offset: 0.57, opacity: 0.37, easing: "ease-out" },
  { offset: 1, opacity: 1 },
];

function animateHeadingLamp(button, lighting) {
  button.querySelectorAll(".heading-lamp-light").forEach((layer) => {
    const brightness = Number(getComputedStyle(layer).opacity);
    layer.getAnimations().forEach((animation) => animation.cancel());
    if (headingMotion.matches) return;

    if (lighting) {
      layer.animate([{ opacity: brightness, easing: "ease-out" }, ...lampIgnition], 1060);
    } else {
      layer.animate([{ opacity: brightness }, { opacity: 0 }], {
        duration: 650,
        easing: "cubic-bezier(0.38, 0, 0.32, 1)",
      });
    }
  });
}

for (const heading of headingButtons) {
  if (heading.pressed === null) continue;
  const { button, nightMotion } = heading;
  const earth = nightMotion?.hasAttribute("data-earth-texture");
  const spinEarth = earth && typeof prepareHeadingEarth === "function" ? prepareHeadingEarth(nightMotion) : null;
  button.disabled = false;
  if (nightMotion && !earth) {
    nightMotion.addEventListener("animationend", (event) => {
      if (event.target === nightMotion) button.removeAttribute("data-night-playing");
    });
  }

  button.addEventListener("click", () => {
    if (isNight() && nightMotion) {
      if (earth) spinEarth?.();
      else button.setAttribute("data-night-playing", "");
      return;
    }
    const pressed = heading.pressed !== "true";
    if (button.dataset.headingObject === "lamp") animateHeadingLamp(button, pressed);
    heading.pressed = String(pressed);
    button.setAttribute("aria-pressed", heading.pressed);
  });
}

const headingClock = document.querySelector('[data-heading-object="clock"]');

if (headingClock) {
  const timeline = [
    { time: 0, hours: 0, easing: "cubic-bezier(0.68, 0.04, 0.9, 0.6)" },
    { time: 2350, hours: 3, easing: "linear" },
    { time: 2940, hours: 6, easing: "cubic-bezier(0.33, 0.66, 0.67, 1)" },
    { time: 3330, hours: 7, easing: "linear" },
  ];
  const end = timeline.at(-1);
  const hands = [
    { element: headingClock.querySelector(".heading-clock-hour"), angle: 0, degreesPerHour: 30 },
    { element: headingClock.querySelector(".heading-clock-minute"), angle: 0, degreesPerHour: 360 },
  ];
  const galaxy = headingClock.querySelector(".heading-galaxy-rotor");
  let running = false;
  let spinningGalaxy = false;
  let galaxyAngle = 0;

  async function spinHeadingGalaxy() {
    if (spinningGalaxy) return;
    spinningGalaxy = true;
    try {
      if (!headingMotion.matches && galaxy.animate) {
        const spin = galaxy.animate([
          { transform: `rotate(${galaxyAngle}deg)` },
          { transform: `rotate(${galaxyAngle + 1130}deg)` },
        ], {
          duration: 2730,
          easing: "cubic-bezier(0.62, 0.025, 0.64, 1)",
          fill: "forwards",
        });
        await spin.finished;
        spin.cancel();
      }
      galaxyAngle = (galaxyAngle + 50) % 360;
      galaxy.style.transform = `rotate(${galaxyAngle}deg)`;
    } finally {
      spinningGalaxy = false;
    }
  }

  headingClock.disabled = false;
  headingClock.addEventListener("click", async () => {
    if (isNight() && headingClock.dataset.nightLabel && galaxy) return spinHeadingGalaxy();
    if (running) return;
    running = true;

    try {
      if (!headingMotion.matches) {
        const animations = hands.map(({ element, angle, degreesPerHour }) =>
          element.animate(
            timeline.map(({ time, hours, easing }) => ({
              offset: time / end.time,
              transform: `rotate(${angle + hours * degreesPerHour}deg)`,
              easing,
            })),
            { duration: end.time, fill: "forwards" }
          )
        );
        await Promise.all(animations.map((animation) => animation.finished));
        animations.forEach((animation) => animation.cancel());
      }

      hands.forEach((hand) => {
        hand.angle = (hand.angle + end.hours * hand.degreesPerHour) % 360;
        hand.element.style.transform = `rotate(${hand.angle}deg)`;
      });
    } finally {
      running = false;
    }
  });
}
