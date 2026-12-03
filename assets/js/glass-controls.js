const glassPointer = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);

for (const control of document.querySelectorAll(".glass-control, .masthead--glass .greedy-nav")) {
  const restingX = control.matches(".greedy-nav") ? 23 : 24;
  const light = { x: restingX, y: 0 };
  const target = { ...light };
  let frame = 0;
  let lastPaint = -Infinity;

  function scheduleLight() {
    if (!frame) frame = requestAnimationFrame(paintLight);
  }

  function paintLight(now) {
    frame = 0;
    const elapsed = now - lastPaint;
    const step = elapsed > 80 ? 1 / 60 : elapsed / 1000;
    const easing = glassPointer.matches ? 1 - Math.exp(-16 * step) : 1;
    lastPaint = now;

    light.x += (target.x - light.x) * easing;
    light.y += (target.y - light.y) * easing;
    if (Math.abs(target.x - light.x) + Math.abs(target.y - light.y) > 0.12) {
      scheduleLight();
    } else {
      Object.assign(light, target);
    }
    control.style.setProperty("--light-x", `${light.x}%`);
    control.style.setProperty("--light-y", `${light.y}%`);
  }

  function resetLight() {
    target.x = restingX;
    target.y = 0;
    scheduleLight();
  }

  control.addEventListener("pointermove", (event) => {
    if (!glassPointer.matches || event.pointerType === "touch") return;
    const bounds = control.getBoundingClientRect();
    target.x = 100 * (event.clientX - bounds.left) / bounds.width;
    target.y = 100 * (event.clientY - bounds.top) / bounds.height;
    scheduleLight();
  });
  control.addEventListener("pointerleave", resetLight);
  glassPointer.addEventListener("change", resetLight);
}

const emailButton = document.querySelector("[data-copy-email]");
if (emailButton) {
  const emailStatus = document.getElementById("email-copy-status");
  const defaultLabel = emailButton.textContent;
  let feedbackTimer;
  let copying = false;

  emailButton.addEventListener("click", async () => {
    if (copying) return;
    copying = true;
    let copied = false;

    try {
      await navigator.clipboard.writeText(emailButton.dataset.copyEmail);
      copied = true;
    } catch {
      // Some browsers block the clipboard API even when a visitor clicks the button.
      const field = document.createElement("textarea");
      field.value = emailButton.dataset.copyEmail;
      field.readOnly = true;
      field.className = "visually-hidden";
      field.style.position = "fixed";
      document.body.appendChild(field);
      field.select();

      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      } finally {
        field.remove();
        emailButton.focus({ preventScroll: true });
      }
    }

    copying = false;
    window.clearTimeout(feedbackTimer);
    emailButton.textContent = copied ? "Copied!" : "Copy failed";
    emailStatus.textContent = copied ? "Email address copied to clipboard." : "Could not copy the email address.";
    feedbackTimer = window.setTimeout(() => {
      emailButton.textContent = defaultLabel;
      emailStatus.textContent = "";
    }, 1600);
  });
}
