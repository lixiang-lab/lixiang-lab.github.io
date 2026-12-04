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

async function copyToClipboard(text, control) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Some browsers block the clipboard API even when a visitor clicks the button.
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.className = "visually-hidden";
    field.style.position = "fixed";
    document.body.appendChild(field);
    field.select();

    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      control.focus({ preventScroll: true });
    }
  }
}

const copyStatus = document.querySelector("#email-copy-status, #publication-copy-status");
let statusTimer;

for (const control of document.querySelectorAll("[data-copy-email], [data-copy-bib]")) {
  const isEmail = control.hasAttribute("data-copy-email");
  const text = isEmail ? control.dataset.copyEmail : document.getElementById(control.dataset.copyBib)?.textContent.trim();
  if (!text) continue;
  const defaultLabel = control.textContent;
  const subject = isEmail ? "Email address" : "BibTeX citation";
  let feedbackTimer;
  let copying = false;

  control.addEventListener("click", async () => {
    if (copying) return;
    copying = true;
    const copied = await copyToClipboard(text, control);

    copying = false;
    if (!isEmail) {
      window.clearTimeout(feedbackTimer);
      control.textContent = copied ? "Copied!" : "Copy failed";
      feedbackTimer = window.setTimeout(() => {
        control.textContent = defaultLabel;
      }, 1600);
    }
    if (copyStatus) {
      window.clearTimeout(statusTimer);
      copyStatus.textContent = copied ? `${subject} copied to clipboard.` : `Copy failed. ${subject} could not be copied.`;
      statusTimer = window.setTimeout(() => {
        copyStatus.textContent = "";
      }, 1600);
    }
  });
}
