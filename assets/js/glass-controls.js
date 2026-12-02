const glassPointer = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);

for (const control of document.querySelectorAll(".glass-control, .masthead--glass .greedy-nav")) {
  control.addEventListener("pointermove", (event) => {
    if (!glassPointer.matches) return;
    const bounds = control.getBoundingClientRect();
    control.style.setProperty("--light-x", `${event.clientX - bounds.left}px`);
    control.style.setProperty("--light-y", `${event.clientY - bounds.top}px`);
  });
}
