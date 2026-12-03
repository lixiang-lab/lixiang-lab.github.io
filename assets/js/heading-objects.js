const headingMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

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

document.querySelectorAll("[data-heading-object][aria-pressed]").forEach((button) => {
  button.disabled = false;
  button.addEventListener("click", () => {
    const pressed = button.getAttribute("aria-pressed") !== "true";
    if (button.dataset.headingObject === "lamp") animateHeadingLamp(button, pressed);
    button.setAttribute("aria-pressed", String(pressed));
  });
});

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
  let running = false;

  headingClock.disabled = false;
  headingClock.addEventListener("click", async () => {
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
