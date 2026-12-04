const academicThemeRoot = document.documentElement;
const academicThemeSwitch = document.querySelector("[data-academic-theme-switch]");
const academicThemeLabel = academicThemeSwitch?.querySelector(".theme-switch-label");
const academicThemeMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let requestedNight = academicThemeRoot.dataset.academicTheme === "night";
let themeRequest = 0;
let themeTransition;

function showAcademicTheme(night) {
  academicThemeRoot.dataset.academicTheme = night ? "night" : "day";
  if (academicThemeSwitch) {
    const action = night ? "Switch to day mode" : "Switch to night mode";
    academicThemeSwitch.setAttribute("aria-label", action);
    academicThemeSwitch.title = action;
    academicThemeLabel.textContent = night ? "Day" : "Night";
  }
  document.dispatchEvent(new Event("academic-theme-change"));
}

function fadeThroughDusk(update) {
  const veil = document.createElement("span");
  veil.className = "academic-theme-veil";
  veil.setAttribute("aria-hidden", "true");
  document.body.append(veil);

  let fade = veil.animate([{ opacity: 0 }, { opacity: 0.94 }], {
    duration: 280,
    easing: "ease-in",
    fill: "forwards",
  });
  const finished = fade.finished.then(() => {
    update();
    fade = veil.animate([{ opacity: 0.94 }, { opacity: 0 }], {
      duration: 370,
      easing: "ease-out",
      fill: "forwards",
    });
    return fade.finished;
  }).catch(() => {}).finally(() => veil.remove());

  return {
    finished,
    skipTransition() {
      fade.cancel();
      veil.remove();
    },
  };
}

function animateAcademicSwitch(update, night) {
  const vortex = night && typeof createThemeVortices === "function" ? createThemeVortices() : null;
  let cancelled = false;
  let scene;
  let incoming;

  const finished = (async () => {
    const swap = () => {
      if (cancelled) return;
      update();
      incoming = vortex?.absorbed.then(() => {
        if (!cancelled) return vortex.release();
      });
    };
    scene = document.startViewTransition ? document.startViewTransition(swap) : fadeThroughDusk(swap);
    scene.ready?.catch(() => {});
    await scene.finished;
    await incoming;
  })().finally(() => vortex?.dispose());

  return {
    finished,
    skipTransition() {
      cancelled = true;
      scene?.skipTransition();
      vortex?.dispose();
    },
  };
}

function switchAcademicTheme(night, animate = false) {
  const request = ++themeRequest;
  requestedNight = night;
  themeTransition?.skipTransition();
  themeTransition = undefined;
  academicThemeRoot.removeAttribute("data-academic-theme-transition");
  if ((academicThemeRoot.dataset.academicTheme === "night") === night) return;

  const update = () => {
    if (request === themeRequest) showAcademicTheme(night);
  };
  if (!animate || academicThemeMotion.matches || document.hidden || !academicThemeRoot.animate) {
    update();
    return;
  }

  academicThemeRoot.setAttribute("data-academic-theme-transition", "");
  themeTransition = animateAcademicSwitch(update, night);
  const finish = () => {
    if (request !== themeRequest) return;
    themeTransition = undefined;
    academicThemeRoot.removeAttribute("data-academic-theme-transition");
  };
  themeTransition.finished.then(finish, finish);
}

if (academicThemeSwitch) {
  showAcademicTheme(requestedNight);
  academicThemeSwitch.hidden = false;

  academicThemeSwitch.addEventListener("click", () => {
    const night = !requestedNight;
    switchAcademicTheme(night, true);
    try {
      localStorage.setItem("academic-theme", night ? "night" : "day");
    } catch {}
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "academic-theme" || event.key === null) {
      switchAcademicTheme(event.newValue === "night", true);
    }
  });

  academicThemeMotion.addEventListener("change", () => {
    if (academicThemeMotion.matches && themeTransition) switchAcademicTheme(requestedNight);
  });

  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    try {
      const saved = localStorage.getItem("academic-theme") ?? "day";
      if (saved !== academicThemeRoot.dataset.academicTheme) {
        switchAcademicTheme(saved === "night");
      }
    } catch {}
  });
}
