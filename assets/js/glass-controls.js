const glassPointer = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);

for (const link of document.querySelectorAll(".glass-control")) {
  link.addEventListener("pointermove", (event) => {
    if (!glassPointer.matches) return;
    const bounds = link.getBoundingClientRect();
    link.style.setProperty("--light-x", `${event.clientX - bounds.left}px`);
    link.style.setProperty("--light-y", `${event.clientY - bounds.top}px`);
  });
}
