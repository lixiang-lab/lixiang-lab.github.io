// Place the pencil's origin at the graphite point. As the hand crosses
// the page, only the shaft foreshortens; the lead stays on the wet line.
export function animateReview(art, play, pathSamples) {
  const ease = "cubic-bezier(.38,.02,.26,1)";
  const lift = "cubic-bezier(.2,.65,.37,1)";
  const total = 2580;
  const pose = (ms, x, y, angle, length, easing = "linear") => ({
    offset: ms / total,
    transform: `translate(${x}px,${y}px) rotate(${angle}deg) scaleX(${length})`,
    easing,
  });
  const tip = [
    pose(0, 19.6, 35.6, -46, 1, ease),
    pose(255, 11.2, 25.2, -43, .92, lift),
  ];
  function mark(selector, start, duration, check) {
    const path = art.querySelector(selector);
    const ink = [];
    for (const { x, y, distance, offset } of pathSamples(path)) {
      // A slight hesitation where the short downstroke turns upwards.
      const turn = Math.min(1, Math.max(0, (distance - .2) / .24));
      const t = check ? .9 * offset + .1 * turn * turn * (3 - 2 * turn) : offset;
      const angle = check ? -41 - 5 * Math.sin(Math.PI * turn) + 2 * distance : -38 + 3 * distance;
      const length = check ? .94 - .16 * distance : .91 - .12 * distance;
      tip.push(pose(start + duration * t, x, y, angle, length));
      ink.push({ offset: t, strokeDashoffset: 1 - distance, opacity: Math.min(1, t * 10) });
    }
    tip.at(-1).easing = ease;
    play(path, ink, duration, start);
  }
  mark(".review-line", 425, 490, false);
  tip.push(pose(1090, 19.4, 23.1, -42, .86, ease));
  mark(".trace", 1300, 795, true);
  tip.push(pose(2260, 27.2, 21.8, -48, .78, ease), pose(total, 23.1, 35, -48, .94));
  play(".review-pencil", tip, total);
  play(".review-copy", [
    { transform: "none", easing: ease },
    { transform: "translate(-1px, 1.3px) rotate(2deg)", offset: .21, easing: ease },
    { transform: "translate(-.55px, .75px) rotate(1.2deg)", offset: .6, easing: ease },
    { transform: "none" },
  ], total);
}
