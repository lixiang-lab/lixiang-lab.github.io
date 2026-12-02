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
