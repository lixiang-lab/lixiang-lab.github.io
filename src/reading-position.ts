// News leads in portrait. In landscape the two sections either trade
// places or share a row. Keep a bookmark in both layouts, including tablets.
export function keepReadingPosition() {
  if (!matchMedia("(pointer: coarse)").matches) return;
  const portrait = matchMedia("(orientation: portrait)");
  let wasPortrait = portrait.matches;
  let width = innerWidth;
  let oldEdge = 60;
  let column: Element | null = null;
  let lastScroll = scrollY;
  let rows: { node: HTMLElement; top: number }[] = [];
  let pinned: { node: HTMLElement; offset: number; portrait: boolean } | undefined;

  // The opening and More animations translate entire sections. Bookmark
  // the layout position, not a transient frame of either animation.
  function documentTop(node: HTMLElement) {
    let top = node.offsetTop;
    while (node.offsetParent instanceof HTMLElement) {
      node = node.offsetParent;
      top += node.offsetTop + node.clientTop;
    }
    return top;
  }

  // Cache document coordinates on layout changes. Scrolling never measures
  // rows, and resizing the browser toolbar alone never moves the article.
  const layout = new ResizeObserver(([entry]) => {
    if (!entry.target.isConnected) return;
    const edge = document.querySelector(".glass-nav")?.getBoundingClientRect().bottom ?? 60;
    if (wasPortrait !== portrait.matches && (pinned || lastScroll > 0)) {
      // Select against the old toolbar. The new bar can still be animating.
      // Education and the first News item share a baseline on tablets.
      // Respect the column the reader touched, defaulting to News in portrait.
      const first = rows.find(item => item.top - lastScroll <= oldEdge + 46);
      const row = first && (rows.find(item => Math.abs(item.top - first.top) <= 1 &&
        (column ? column.contains(item.node) : item.node.closest(".news"))) ?? first);
      // At the very end the browser may clamp the target. Remember the
      // original row for a return turn until the reader actually scrolls.
      if (!pinned && row) pinned = { node: row.node, offset: row.top - lastScroll, portrait: wasPortrait };
      if (pinned?.node.isConnected) {
        // Only move the row clear of the toolbar on the outward turn. On
        // return restore even a partially visible paragraph exactly.
        const offset = pinned.portrait === portrait.matches ? pinned.offset : Math.max(edge + 12, pinned.offset);
        window.scrollTo({ top: documentTop(pinned.node) - offset, behavior: "instant" });
      }
      column = null;
    }
    oldEdge = edge;
    wasPortrait = portrait.matches;
    width = innerWidth;
    lastScroll = scrollY;
    rows = Array.from(entry.target.querySelectorAll<HTMLElement>(
      ".about-bio,.about-contact,.research h2,.research-summary,.about-details :is(h2,h3,li,summary)",
    ))
      .filter(node => !node.closest("details:not([open]) > :not(summary), [inert]") && node.getClientRects().length)
      .map(node => ({ node, top: documentTop(node) }))
      .sort((a, b) => b.top - a.top);
  });
  function observeArticle() {
    layout.disconnect();
    rows = [];
    pinned = undefined;
    column = null;
    const article = document.querySelector(".about-editorial");
    if (article) layout.observe(article);
  }
  function selectColumn(event: Event) {
    if (!(event.target instanceof Element)) return;
    column = event.target.closest(".about-details > section");
    if (column && pinned && !column.contains(pinned.node)) pinned = undefined;
  }
  document.addEventListener("pointerdown", selectColumn, { passive: true });
  document.addEventListener("focusin", selectColumn);
  window.addEventListener("scroll", () => {
    // WebKit can clamp scrollY before notifying media queries of the turn.
    if (rows.length && width === innerWidth && scrollY !== lastScroll) {
      lastScroll = scrollY;
      pinned = undefined;
    }
  }, { passive: true });
  document.addEventListener("astro:after-swap", observeArticle);
  observeArticle();
}
