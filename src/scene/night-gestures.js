import { animateSpiral, animateTrifid, animateHelix, animateCentaurus } from "./observatory-night";

const columns = 12;
const cell = 44;
let strip;

// Defer film textures until the visitor has actually requested night.
// The vector drawing remains interactive even if the film cannot load.
export function prepareFilm(button, signal, reduced) {
  const aperture = button.querySelector(".sky-film");
  if (!aperture) return;
  function reveal(image) {
    if (!image.isConnected || signal.aborted) return;
    image.setAttribute("data-decoded", "");
  }
  function load() {
    if (reduced.matches || document.documentElement.dataset.academicPreference !== "night") return;
    if (aperture.firstElementChild) {
      if (aperture.firstElementChild.hasAttribute("data-decoded")) return;
      // A navigation can rebind this exact drawing during a pending decode.
      // Attach the new binding to the same image instead of leaving it hidden.
      const existing = aperture.firstElementChild;
      if (existing.decode) existing.decode().then(() => reveal(existing), () => {});
      return;
    }
    const film = document.createElementNS("http://www.w3.org/2000/svg", "image");
    film.setAttribute("width", columns * cell);
    film.setAttribute("height", columns * cell);
    film.setAttribute("opacity", "0");
    film.classList.add("film-strip");
    film.addEventListener("load", () => {
      if (film.decode) film.decode().then(() => reveal(film), () => {});
      else reveal(film);
    }, { once: true, signal });
    film.setAttribute("href", aperture.dataset.film);
    aperture.append(film);
  }
  load();
  document.addEventListener("visual:theme", load, { signal });
  document.addEventListener("academic-theme-change", load, { signal });
  reduced.addEventListener("change", load, { signal });
}

function expose(art, play, duration, replaceStill = true) {
  // Choose one rendering for the whole gesture. Late data may be used
  // on the next press but must never pop into a half-finished exposure.
  const film = art.querySelector(".film-strip[data-decoded]");
  if (!film) return false;
  // Each segment is discrete. Interpolating a row change would expose
  // neighbouring cells. One native animation plays only while selected.
  strip ??= Array.from({ length: columns ** 2 }, (_, i) => {
    const offset = i / (columns ** 2 - 1);
    const mix = Math.min(1, offset / .095, (1 - offset) / .115);
    return {
      offset, transform: `translate(${-cell*(i%columns)}px,${-cell*Math.floor(i/columns)}px)`,
      opacity: mix * mix * (3 - 2 * mix), easing: "steps(1, end)",
    };
  });
  play(film, strip, duration);
  if (!replaceStill) return true;
  play(".still-sky", [
    { opacity: 1 }, { opacity: .94, offset: .04 }, { opacity: 0, offset: .094 },
    { opacity: 0, offset: .885 }, { opacity: .94, offset: .946 }, { opacity: 1 },
  ], duration, 0, "linear");
  return true;
}

export function animateSky(art, kind, play) {
  switch (kind) {
    case "research":
      if (!expose(art, play, 4220)) {
        play(".sky-drawing", [
          { opacity: 1 }, { opacity: .82, offset: .2 }, { opacity: 1, offset: .45 },
          { opacity: .91, offset: .74 }, { opacity: 1 },
        ], 4220, 0, "ease-in-out");
      }
      break;
    case "experience": return animateTrifid(play);
    case "publications": return animateSpiral(art, play);
    case "news": {
      const duration = 4180;
      const echo = expose(art, play, duration, false);
      return animateHelix(play, duration, echo);
    }
    case "service": return animateCentaurus(play);
  }
}
