import { test, expect } from "@playwright/test";
import fs from "node:fs";
import papers from "../../src/data/publications.json" with { type: "json" };
const routes = ["/", "/publications/", "/service/"];

test("touch targets suppress the rectangular highlight and preserve keyboard focus", { tag: "@layout" }, async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    const page = await context.newPage();
    for (const route of routes) {
      await page.goto(route);
      const targets = page.locator("a, button, a img, .nav-faces, button svg, summary");
      const highlighted = await targets.evaluateAll(nodes =>
        nodes.filter(node => getComputedStyle(node).getPropertyValue("-webkit-tap-highlight-color") !== "rgba(0, 0, 0, 0)")
          .map(node => node.tagName + " " + node.textContent?.slice(0, 40)));
      expect(highlighted).toEqual([]);
      if (route === "/publications/") {
        // Only the venue gets glass. All text actions still need a real tap target.
        const actions = page.locator(".pub-actions > .pub-link");
        await expect(actions).toHaveCount(papers.reduce((n, paper) => n + (paper.codeUrl ? 3 : 2), 0));
        expect(await actions.evaluateAll(nodes => nodes.every(node => {
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return !node.classList.contains("glass-control") && style.backgroundImage === "none" &&
            style.backdropFilter === "none" && rect.width >= 24 && rect.height >= 24;
        }))).toBe(true);
        await page.locator(".pub-actions a.pub-link").first().focus();
        await page.keyboard.press("Tab");
        const bib = page.locator(".pub-actions button[data-copy-bib]").first();
        await expect(bib).toBeFocused();
        await expect(bib).not.toHaveCSS("outline-style", "none");
      }
    }
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.locator(".switch")).toBeFocused();
    await expect(page.locator(".switch")).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Tab");
    await expect(page.locator("nav a").first()).toHaveCSS("outline-style", "solid");
  } finally {
    await context.close();
  }
});

for (const path of routes)
  test("navigation, accessibility and layout " + path, {
    tag: ["@layout", path === "/" ? "@about" : `@${path.slice(1, -1)}`],
  }, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(path);
    await expect(page).toHaveTitle("Xiang Li (李翔)");
    await expect(page.locator("nav [aria-current]")).toHaveAttribute(
      "href",
      path,
    );
    // Check the settled palette after the entry poses have finished.
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    await page.addScriptTag({
      content: fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
    });
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      return (
        await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
      ).violations.map((v) => v.id);
    });
    expect(violations).toEqual([]);
    await page.evaluate(() => document.fonts.ready);
    for (const size of [
      { width: 1440, height: 900 },
      { width: 2560, height: 1440 },
      { width: 1080, height: 1920 },
      { width: 960, height: 720 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 320, height: 700 },
    ]) {
      await page.setViewportSize(size);
      const layout = await page.evaluate(async () => {
        // WebKit can report the previous root font size until the resized page paints.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        // Express sizes in the 16px base scale even when a large screen scales the root.
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const font = (el: Element) => 16 * parseFloat(getComputedStyle(el).fontSize) / rem;
        const sourceSans = (el: Element) => /^"?Source Sans 3\b/.test(getComputedStyle(el).fontFamily);
        const dates = Array.from(document.querySelectorAll("main time, .academic-row-meta"));
        const papers = Array.from(document.querySelectorAll(".pub-item"));
        const news = document.querySelector(".news");
        const wide = matchMedia("(min-width: 961px) and (orientation: landscape)").matches;
        const alignedNews = !news || !wide || Array.from(news.querySelectorAll(":scope > ul li")).every(item => {
          const date = item.querySelector("time")!.getBoundingClientRect();
          const text = item.querySelector("p")!.getBoundingClientRect();
          return Math.abs(date.right - news.getBoundingClientRect().right) < 1 && text.right < date.left;
        });
        return {
          alignedNews,
          fits: document.documentElement.scrollWidth <= innerWidth,
          headings: Array.from(document.querySelectorAll("main h1, main h2, .experience-group h3, .service-group h3"))
            .every(el => /^"?Source Serif 4\b/.test(getComputedStyle(el).fontFamily)),
          body: Array.from(document.querySelectorAll("main, .about-bio, .research-summary, .research-summary strong, .service-list li"))
            .every(el => sourceSans(el) && Math.abs(font(el) - 16) < .1),
          emphasis: Array.from(document.querySelectorAll(".about-bio strong, .research-summary strong, .pub-authors strong"))
            .every(el => sourceSans(el) && getComputedStyle(el).fontWeight === "700"),
          semibold: Array.from(document.querySelectorAll(".affiliation strong, .about-news b"))
            .every(el => sourceSans(el) && getComputedStyle(el).fontWeight === "600"),
          regular: Array.from(document.querySelectorAll(".about-native-name [lang], .about-news p"))
            .every(el => getComputedStyle(el).fontWeight === "400"),
          readableDates: dates.length > 0 && dates.every(date => date.closest(".pub-year")
            ? font(date) >= 16
            : font(date) >= 12.99 && font(date) <= (date.closest(".service-list") ? 16 : 14) + .01),
          paperTitles: papers.every(paper => {
            const title = paper.querySelector("h3.pub-title")!;
            const box = title.getBoundingClientRect(), row = paper.getBoundingClientRect();
            const heading = paper.closest(".pub-group")!.querySelector(".pub-heading")!.getBoundingClientRect();
            const authors = paper.querySelector(".pub-authors")!.getBoundingClientRect();
            const citation = paper.querySelector(".pub-citation")!.getBoundingClientRect();
            return sourceSans(title) && getComputedStyle(title).fontWeight === "500" && !title.querySelector("a") &&
              font(title) >= (innerWidth <= 700 ? 17 : 18) && font(title) <= 19 &&
              Math.abs(row.left - heading.left) < 1 && Math.abs(row.right - heading.right) < 1 &&
              Math.abs(authors.left - row.left) < 1 && Math.abs(citation.left - row.left) < 1 &&
              Math.abs(box.left - row.left) < 1 && Math.abs(box.right - row.right) < 1;
          }),
          paperMeta: papers.every(paper => {
            const citation = paper.querySelector(".pub-citation")!;
            const badge = citation.querySelector(".pub-badge")!.getBoundingClientRect();
            const actions = paper.querySelector(".pub-actions")!.getBoundingClientRect();
            const box = citation.getBoundingClientRect();
            return Math.abs(badge.left - box.left) < 1 && Math.abs(font(citation) - 14) < .1 &&
              (innerWidth <= 700 ? actions.top >= box.bottom && Math.abs(actions.left - box.left) < 1 :
                actions.left > box.right && Math.abs(actions.right - paper.getBoundingClientRect().right) < 1);
          }),
          compactPapers: papers.every(paper => {
            const style = getComputedStyle(paper);
            const before = paper.previousElementSibling;
            const gap = before?.matches(".pub-item")
              ? paper.getBoundingClientRect().top - before.getBoundingClientRect().bottom : 0;
            return parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + gap <= 1.26 * rem;
          }),
        };
      });
      expect(layout, path + " at " + size.width).toEqual({
        alignedNews: true, fits: true, headings: true, body: true, emphasis: true, semibold: true, regular: true,
        readableDates: true, paperTitles: true, paperMeta: true, compactPapers: true,
      });
    }
    expect(errors).toEqual([]);
  });
test("rotating the screen keeps the selected label inside its lens and the reading order intact", { tag: "@layout" }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const widths = new Map<number, number>();
  for (const path of routes) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[3840, 2160], [2160, 3840], [2560, 1440], [1440, 2560], [1024, 1366], [820, 1180],
      [390, 844], [320, 700], [844, 390], [960, 700], [961, 700], [1440, 900], [2560, 1440]]) {
      await page.setViewportSize({ width, height });
      const { columnWidth, ...result } = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const list = document.querySelector(".glass-nav ul")!;
        const nav = list.getBoundingClientRect();
        const labels = Array.from(list.querySelectorAll("a"), a =>
          a.querySelector(a.hasAttribute("aria-current") ? ".nav-bold" : ".nav-regular")!);
        const boxes = labels.map(label => label.getBoundingClientRect());
        const current = list.querySelector("a[aria-current]")!.getBoundingClientRect();
        const lens = new DOMMatrix(getComputedStyle(list, "::before").transform);
        const news = document.querySelector(".news > .about-news");
        const experience = document.querySelector(".experience");
        const summary = document.querySelector(".research-summary")?.getBoundingClientRect();
        const left = experience?.getBoundingClientRect(), right = news?.parentElement?.getBoundingClientRect();
        const newsRows = news && news.children.length > 0 && Array.from(news.children).every(item => {
          const date = item.querySelector("time");
          const glyph = item.querySelector("svg.news-glyph")?.getBoundingClientRect();
          const text = item.querySelector("p");
          return getComputedStyle(item).listStyleType === "none" &&
            ["::before", "::after"].every(pseudo => getComputedStyle(item, pseudo).content === "none") &&
            date && date.offsetWidth > 0 && date.textContent?.trim() === date.dateTime.replace("-", ".") &&
            glyph && glyph.width > 0 && glyph.height > 0 && text?.innerText.trim() &&
            glyph.right <= text.getBoundingClientRect().left;
        });
        // The root viewport includes the reserved scrollbar gutter in Chrome.
        const body = document.body.getBoundingClientRect();
        const article = document.querySelector("main")!;
        const main = article.getBoundingClientRect(), style = getComputedStyle(article);
        const columnWidth = main.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const measure = columnWidth / parseFloat(getComputedStyle(document.documentElement).fontSize);
        const service = article.querySelector(".academic-section")?.getBoundingClientRect();
        const venues = Array.from(article.querySelectorAll(".service-list li > span"), el => el.getBoundingClientRect());
        // A centered outer frame alone can leave the whole list stranded at its left edge.
        const serviceCentered = service && venues.length ? (
          Math.abs(service.left + service.right - main.left - main.right) < 2 &&
          (service.width >= columnWidth - 1 || Math.abs(service.right - Math.max(...venues.map(box => box.right))) < 2)
        ) : null;
        return {
          columnWidth,
          serviceCentered,
          centered: Math.abs((main.left - body.left) - (body.right - main.right)) < 2 &&
            style.paddingLeft === style.paddingRight && measure <= 61.3 && (innerWidth < 1200 || measure >= 61.2),
          fits: document.documentElement.scrollWidth <= innerWidth &&
            boxes.every((box, i) => box.left >= nav.left - .5 && box.right <= nav.right + .5 &&
              (!i || box.left - boxes[i - 1].right > 1)),
          font: labels.every(l => getComputedStyle(l).fontSize === getComputedStyle(list).fontSize),
          aligned: Math.abs(nav.left + lens.e - current.left) < 1 &&
            Math.abs(96 * lens.a - current.width) < 1,
          researchFirst: summary && left && right ?
            summary.height > 0 && summary.bottom <= Math.min(left.top, right.top) : null,
          detailColumns: left && right ? Math.abs(left.width - right.width) < 1 &&
            Math.abs(left.top - right.top) < 1 && left.right <= right.left : null,
          newsRows,
          stacked: left && right ? Math.abs(left.left - right.left) < 1 &&
            (innerHeight >= innerWidth ? left.top >= right.bottom : right.top >= left.bottom) : null,
        };
      });
      if (!widths.has(width)) widths.set(width, columnWidth);
      expect(columnWidth, path + " at " + width).toBeCloseTo(widths.get(width)!, 1);
      const landscape = width >= 961 && width > height;
      expect(result, path + " at " + width).toEqual({
        serviceCentered: path === "/service/" ? true : null,
        researchFirst: path === "/" ? true : null,
        detailColumns: path === "/" ? landscape : null,
        newsRows: path === "/" ? true : null,
        fits: true, centered: true, font: true, aligned: true, stacked: path === "/" ? !landscape : null,
      });
    }
  }
});

test("About keeps contacts in a single row and research interests in one paragraph", {
  tag: ["@about", "@layout"],
}, async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".about-name h1")).toHaveText("Xiang Li (李翔)");
    await expect(page.locator(".about-name")).not.toContainText("Ph.D. Student");
    await expect(page.locator(".about-focus")).toContainText(/GPU Parallel Computing.*High-Performance Computing/s);
    await expect(page.locator(".about-profile > .about-intro .about-bio")).toContainText("fifth-year Ph.D. student");
    for (const venue of ["TACO", "GPGPU ’25", "JPDC"]) {
      await expect(page.locator(".about-news b").filter({ hasText: venue }).first()).toHaveText(venue);
    }
    await expect(page.locator(".about-news b").filter({ hasText: "Miyazaki Lab" })).toHaveCount(0);
    const research = page.locator(".research > p.research-summary");
    await expect(page.locator(".research p")).toHaveCount(1);
    await expect(page.locator(".research-directions, .research :is(ul, ol, br)")).toHaveCount(0);
    await expect(research).toContainText("designing and optimizing parallel algorithms for GPUs and embedded platforms.");
    await expect(research.locator("strong")).toHaveText(["high-performance computing"]);
    await expect(research).toContainText("My research interests include computer vision and image processing, graph algorithms and large-scale nearest neighbor search, and high-performance and embodied AI systems.");
    for (const [width, height] of [
      [320, 568], [360, 800], [375, 667], [390, 844], [430, 932], [550, 900],
      [767, 1024], [768, 1024], [820, 1180], [844, 390], [1440, 2560],
    ]) {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate((count) => {
        const boxes = (selector: string) =>
          Array.from(document.querySelectorAll(selector), node => node.getBoundingClientRect());
        const row = (selector: string, count: number) => {
          const controls = boxes(selector);
          return controls.length === count && controls.every((box, i) =>
            box.left >= 0 && box.right <= innerWidth && Math.abs(box.top - controls[0].top) < 1 &&
            (!i || box.left >= controls[i - 1].right));
        };
        const summary = document.querySelector(".research-summary")!;
        const paragraph = summary.getBoundingClientRect();
        const inline = Array.from(summary.querySelectorAll("strong")).every(term => {
          const style = getComputedStyle(term);
          return style.display === "inline" && Number(style.fontWeight) > Number(getComputedStyle(summary).fontWeight);
        });
        const contacts = boxes(".about-contact .glass-control");
        const [column] = boxes(".about-profile");
        const [bio] = boxes(".about-bio");
        const [focus] = boxes(".about-focus");
        const heading = document.querySelector(".about-name h1")!;
        const [photo] = boxes(".about-portrait");
        const [name] = boxes(".about-name");
        const alignedHeader = innerWidth >= 768 || (
          Math.abs(photo.left - column.left) < 1 &&
          Math.abs(bio.left - column.left) < 1 && Math.abs(bio.right - column.right) < 1 &&
          Math.max(photo.bottom, name.bottom) <= bio.top && photo.right < name.left &&
          Math.min(photo.bottom, name.bottom) > Math.max(photo.top, name.top) &&
          Math.abs(contacts[0].left + contacts[4].right - column.left - column.right) < 2
        );
        const biographyFlows = Math.abs(bio.right - column.right) < 1 &&
          Array.from(document.querySelectorAll(".about-bio :is(strong, a)"))
            .every(el => getComputedStyle(el).whiteSpace !== "nowrap");
        const gaps = contacts.slice(1).map((box, i) => box.left - contacts[i].right);
        const compact = Math.min(...gaps) >= 3 && Math.max(...gaps) <= 12;
        return {
          navigation: row("nav a", count),
          profile: alignedHeader && biographyFlows && heading.getBoundingClientRect().height < parseFloat(getComputedStyle(heading).lineHeight) * 1.5 &&
            focus.height <= parseFloat(getComputedStyle(document.querySelector(".about-focus")!).lineHeight) * 2.1,
          contacts: row(".about-contact .glass-control", 5) && contacts[0].top >= bio.bottom && compact,
          aligned: inline && Math.abs(paragraph.left - column.left) < 1 && paragraph.right <= column.right + 1,
          fits: document.documentElement.scrollWidth <= innerWidth,
        };
      }, routes.length);
      expect(layout, `About at ${width}px`).toEqual({
        navigation: true, profile: true, contacts: true, aligned: true, fits: true,
      });
    }
  } finally {
    await page.close();
  }
});

test("phone copy fills the reading column before wrapping", {
  tag: ["@about", "@experience", "@layout"],
}, async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const copy = page.locator(".about-bio, .research-summary, .news > .about-news p, .academic-row .affiliation");
    for (const width of [390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      // A short line can be legitimate if the next unbroken word cannot fit.
      // Measure actual fragments across links without counting the entire inline box.
      const shortLines = await copy.evaluateAll(nodes => nodes.flatMap(node => {
        const box = node.getBoundingClientRect();
        const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
        const range = document.createRange();
        const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        const lines: { top: number; right: number; first: number }[] = [];
        while (text.nextNode()) {
          const part = text.currentNode;
          for (const match of part.textContent!.matchAll(/[^ \t\n\r]+/g)) {
            range.setStart(part, match.index);
            range.setEnd(part, match.index + match[0].length);
            for (const rect of range.getClientRects()) {
              if (!rect.width) continue;
              const last = lines.at(-1);
              if (last && rect.top - last.top < lineHeight / 2) last.right = rect.right;
              else lines.push({ top: rect.top, right: rect.right, first: rect.width });
            }
          }
        }
        if (node.closest(".about-news") && lines.length > 2)
          return [node.textContent];
        return lines.slice(0, -1).filter((line, i) =>
          (line.right - box.left) / box.width < .7 && box.right - line.right > lines[i + 1].first + 5)
          .map(line => node.textContent?.trim().slice(0, 40) + " at " + Math.round(line.right - box.left));
      }));
      expect(shortLines, "About at " + width + "px").toEqual([]);
    }
  } finally {
    await page.close();
  }
});

test("roles and affiliations share two lines and service links stay next to their venues", {
  tag: ["@experience", "@service", "@layout"],
}, async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    for (const route of ["/", "/service/"]) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const labels = route === "/"
        ? page.locator(".academic-row .affiliation > span")
        : page.locator(".service-list .service-short");
      if (route === "/") {
        await expect(labels).toHaveCount(await page.locator(".academic-row--institution").count());
        await expect(labels.filter({ hasText: /Nanchang|Science Tokyo/ })).toHaveCount(2);
        await expect(page.locator(".affiliation > strong")).toHaveText([
          "Ph.D. Student,", "B.Eng.,", "Visiting Junior Fellow,",
        ]);
      } else {
        const reviewer = page.getByRole("region", { name: "Reviewer", exact: true });
        await expect(reviewer.getByRole("heading", { level: 2 })).toHaveText("Reviewer");
        await expect(reviewer.getByRole("heading", { level: 3 })).toHaveText(["Conference", "Journal"]);
        await expect(reviewer.locator("#conferences + ul")).toContainText("ICRA");
        await expect(reviewer.locator("#journals + ul")).toContainText("TACO");
        await expect(labels.locator("a").filter({ hasText: "TOPC" })).toHaveCount(1);
      }
      for (const width of [320, 360, 365, 375, 390, 430, 1024, 1440, 2560]) {
        await page.setViewportSize({ width, height: 740 });
        const broken = await labels.evaluateAll(nodes => nodes.filter(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const label = range.getBoundingClientRect();
          const row = el.closest("li")!.getBoundingClientRect();
          const em = parseFloat(getComputedStyle(el).fontSize);
          if (!label.width || label.right > row.right + 1) return true;
          if (el.closest(".affiliation")) {
            const affiliation = el.parentElement!;
            const dates = el.closest("li")!.querySelector(".academic-row-meta")!;
            if (dates.getBoundingClientRect().bottom > affiliation.getBoundingClientRect().top ||
                !dates.children.length || Array.from(dates.children).some(date =>
                  getComputedStyle(date, "::before").content === "none")) return true;
            const leading = parseFloat(getComputedStyle(affiliation).lineHeight);
            // Check the last university word and country as one fragment.
            // A single line's glyph bounds can exceed its CSS line-height.
            const name = el.firstChild!;
            const text = name.textContent!;
            range.setStart(name, text.lastIndexOf(" ", text.lastIndexOf(",")) + 1);
            return affiliation.getBoundingClientRect().height > 2 * leading + 1 ||
              range.getClientRects().length !== 1;
          }
          if (label.height > 1.6 * em) return true;
          // Allow the parenthesized abbreviation to wrap only if it does not fit.
          range.selectNodeContents(el.parentElement!);
          range.setEndBefore(el);
          const venue = Array.from(range.getClientRects()).filter(r => r.width).at(-1)!;
          return !/^\(.+\)$/.test(el.textContent!.trim()) ||
            (label.top < venue.bottom ? label.left - venue.right > em : row.right - venue.right > label.width + em);
        }).map(el => el.textContent));
        expect(broken, route + " at " + width).toEqual([]);
      }
    }
  } finally {
    await page.close();
  }
});

test("larger screens align name, focus, biography and contacts beside the portrait", {
  tag: ["@about", "@layout"],
}, async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
  for (const [width, height] of [[768, 1024], [820, 1180], [1026, 1497], [1440, 2560], [1440, 900], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    const offsets = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const portrait = box(".about-portrait");
      const name = box(".about-name h1");
      const focus = box(".about-focus");
      const bio = box(".about-bio");
      const contacts = box(".about-contact button");
      return {
        name: name.left - bio.left,
        focus: focus.left - bio.left,
        firstButton: contacts.left - bio.left,
        portrait: portrait.left - box(".about-profile").left,
        beside: portrait.right < name.left && portrait.bottom > name.top && portrait.top < contacts.bottom,
        order: name.top < focus.top && focus.bottom <= bio.top && bio.bottom <= contacts.top,
      };
    });
    expect(offsets, "profile at " + width).toMatchObject({ beside: true, order: true });
    for (const key of ["name", "focus", "firstButton", "portrait"] as const)
      expect(Math.abs(offsets[key]), key + " at " + width + "px").toBeLessThan(1);
  }
});

test("daytime inline links and glass controls keep their own typography", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/");
  const bio = page.locator(".about-bio");
  const link = bio.locator("a").first();
  const bodyWeight = await bio.evaluate(el => getComputedStyle(el).fontWeight);
  await expect(link).toHaveCSS("font-weight", bodyWeight);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await expect(link).toHaveCSS("text-shadow", "none");

  const ink = await page.locator(".about-contact button").evaluate(el => getComputedStyle(el).color);
  const checkGlassInk = async (selector: string) => {
    const glass = page.locator(selector).first();
    await expect(glass).toHaveCSS("color", ink);
    await glass.hover();
    await expect(glass).toHaveCSS("color", ink);
  };
  await checkGlassInk(".about-contact a.glass-control");
  await page.goto("/publications/");
  await checkGlassInk(".pub-citation a.pub-badge.glass-control");
  const bib = page.locator(".pub-actions button.pub-link").first();
  const paper = page.locator(".pub-actions a.pub-link").first();
  const actionInk = await bib.evaluate(el => getComputedStyle(el).color);
  expect(actionInk).not.toBe(ink);
  await expect(paper).toHaveCSS("color", actionInk);
  for (const action of [paper, bib]) {
    await action.hover();
    await expect(action).toHaveCSS("text-decoration-line", "underline");
    await expect(action).not.toHaveCSS("color", actionInk);
  }
});

test("text tones follow the sky in both directions without changing typography", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const selectors = [
    ".about-identity h1", ".about-bio", ".about-bio a", ".about-news time",
    ".about-contact button", ".glass-nav a",
  ];
  const traces = await page.evaluate(async (selectors) => {
    await document.fonts.ready;
    const root = document.documentElement;
    const control = document.querySelector<HTMLButtonElement>(".theme-switch")!;
    const text = selectors.map(selector => document.querySelector(selector)!);
    const sample = () => text.map(element => {
      const style = getComputedStyle(element);
      return {
        color: style.color,
        font: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight].join(" "),
      };
    });
    const result = [];
    for (const mode of ["night", "day"]) {
      const frames = [sample()];
      const progress = new Set<string>();
      control.click();
      const deadline = performance.now() + 5000;
      do {
        await new Promise(requestAnimationFrame);
        const blend = root.style.getPropertyValue("--glass-night");
        if (parseFloat(blend) > 0 && parseFloat(blend) < 100) progress.add(blend);
        frames.push(sample());
      } while (
        performance.now() < deadline &&
        (root.dataset.academicTheme !== mode || root.style.getPropertyValue("--glass-night"))
      );
      result.push({ mode: root.dataset.academicTheme, frames, steps: progress.size });
    }
    return result;
  }, selectors);
  expect(traces.map(trace => trace.mode)).toEqual(["night", "day"]);
  for (const { frames, steps } of traces) {
    expect(steps).toBeGreaterThan(1);
    frames[0].forEach((start, i) => {
      const seen = frames.map(frame => frame[i]);
      expect(new Set(seen.map(sample => sample.font))).toEqual(new Set([start.font]));
      expect(seen.at(-1)?.color).not.toBe(start.color);
      expect(new Set(seen.map(sample => sample.color)).size).toBeGreaterThan(2);
    });
  }

  // The glass varies continuously but narrow strokes must never pass
  // through a mid-grey against the blue hour. Exercise the real dial.
  const stops = await page.evaluate((selectors) => {
    const text = selectors.map(selector => document.querySelector(selector)!);
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const dial = window.academicDial;
    const tones = [];
    for (const dawn of [0, 1]) {
      for (let n = 0; n <= 100; n++) {
        dial.setExposure(n / 100, dawn);
        tones.push(text.map(element => {
          const style = getComputedStyle(element);
          ctx.fillStyle = style.color;
          ctx.fillRect(0, 0, 1, 1);
          return {
            rgb: [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)],
            shadow: style.textShadow, decoration: style.textDecorationLine,
          };
        }));
      }
    }
    dial.setExposure();
    return tones;
  }, selectors);
  for (const stop of stops) {
    expect(stop.every(({ rgb }) => Math.max(...rgb) < 135 || Math.min(...rgb) > 155)).toBe(true);
    expect(stop.every(({ shadow }) => shadow === "none")).toBe(true);
    expect(stop[2].decoration).toBe("underline");
    expect(stop[2].rgb).not.toEqual(stop[1].rgb);
  }
  await expect(page.locator(".about-bio")).toHaveCSS("text-shadow", "none");
});

test("the dawn ink reaches lower reading groups first and leaves no masks after a reversal", { tag: "@layout" }, async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  await page.waitForSelector("html[data-rendering]:not([data-module-reveal])");
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const dial = window.academicDial;
    const sentences = Array.from(document.querySelectorAll<HTMLElement>(
      ".about-bio, .research-summary, #education + .academic-list > li:first-child",
    ));
    const link = document.querySelector(".about-bio a")!;
    const crossings: number[] = [];
    const visible: boolean[] = [];
    const before = sentences.map(el => el.offsetHeight);
    dial.remeasure();
    for (let n = 100; n >= 0; n--) {
      dial.setExposure(n / 100, 1);
      sentences.forEach((el, i) => {
        if (!el.hasAttribute("data-elevation")) return;
        if (el.dataset.elevation === "dark") crossings[i] ??= n;
        const style = getComputedStyle(el);
        visible.push(style.backgroundImage === "none" && style.webkitTextFillColor === style.color);
      });
    }
    dial.setExposure(.52, .45);
    dial.setExposure(.87, 0);
    dial.setExposure();
    return {
      crossings, directInk: visible.length > 0 && visible.every(Boolean),
      fixed: sentences.every((el, i) => el.offsetHeight === before[i]),
      underline: getComputedStyle(link).textDecorationLine,
      residue: !!document.querySelector(
        '[data-elevation], [style*="--ink-ramp"], [style*="--ink-edge"], [style*="--daybreak"], [style*="--elevation"]',
      ),
    };
  });
  expect(result.crossings).toHaveLength(3);
  expect(result.crossings[1]).toBeGreaterThan(result.crossings[0]);
  expect(result.crossings[2]).toBeGreaterThan(result.crossings[1]);
  expect(result).toMatchObject({ directInk: true, fixed: true, underline: "underline", residue: false });
});

test("a first click dissolves the still sky while the renderer is downloading", async ({ page }) => {
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  await page.route(/\/_astro\/engine\..*\.js$/, async route => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  const html = page.locator("html");
  try {
    await page.locator(".switch").click();
    await page.waitForFunction(() => {
      const sky = document.querySelector("#sky")!;
      const opacity = Number(getComputedStyle(sky, "::after").opacity);
      return opacity > .02 && opacity < .85;
    });
    await expect(html).toHaveAttribute("data-sky-fallback", "");
    await expect(html).not.toHaveAttribute("data-rendering", "");
  } finally {
    resume();
  }
  await expect(html).toHaveAttribute("data-rendering", "");
  await expect(html).toHaveAttribute("data-academic-theme", "night");
  await expect(html).not.toHaveAttribute("data-sky-fallback", "");
  await expect(page.locator(".theme-switch-sun")).toHaveCSS("opacity", "1");
  await expect(page.locator(".theme-switch-moon")).toHaveCSS("opacity", "0");
});

test("the first route announcement does not fetch a full fallback typeface", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", request => {
    if (request.resourceType() === "font") fonts.push(new URL(request.url()).pathname);
  });
  await page.goto("/");
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator(".astro-route-announcer")).toContainText("李翔");
  await page.evaluate(() => document.fonts.ready);
  expect(fonts.some(path => path.endsWith(".woff2"))).toBe(true);
  expect(fonts.filter(path => path.endsWith(".otf"))).toEqual([]);
});

test("dusk moves down the page, then clears all temporary poses", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const sampled = await page.evaluate(async () => {
    const root = document.documentElement;
    const button = document.querySelector<HTMLButtonElement>(".theme-switch")!;
    const icon = button.querySelector(".theme-switch-sun")!;
    const top = document.querySelector("nav a")!;
    const bottom = document.querySelector(".about-news li:last-child")!;
    const bar = document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!;
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    function channel(node: Element) {
      ctx.fillStyle = getComputedStyle(node).color;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data[0];
    }
    const samples = [];
    for (const end of ["night", "day"]) {
      button.click();
      let rotating = false, separate = false, twilight = false;
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        const progress = parseFloat(root.style.getPropertyValue("--glass-night"));
        if (progress > 43 && progress < 62) {
          twilight ||= parseFloat(root.style.getPropertyValue("--sky-wave")) > 99 &&
            bar.content !== bar.dataset.day && bar.content !== bar.dataset.night;
          rotating ||= Math.abs(parseFloat(getComputedStyle(icon).rotate)) > 1;
          separate ||= channel(top) > 220 && channel(bottom) < 35;
        }
      } while (performance.now() - start < 5000 &&
          (root.dataset.academicTheme !== end || root.style.getPropertyValue("--glass-night")));
      const cleared = !document.querySelector("[data-elevation],[data-folding]") &&
        !button.style.getPropertyValue("--orbit") && !root.style.getPropertyValue("--sky-wave");
      samples.push({ rotating, separate, twilight, cleared, tint: bar.content === bar.dataset[end] });
    }
    return samples;
  });
  for (const sample of sampled)
    expect(sample).toEqual({ rotating: true, separate: true, twilight: true, cleared: true, tint: true });
});

test("the lens moves before the document arrives and labels never shift", { tag: "@layout" }, async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/publications/", async route => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const slots = () => page.locator("nav a").evaluateAll(links =>
    links.map(link => [(link as HTMLElement).offsetLeft, (link as HTMLElement).offsetWidth]));
  const before = await slots();
  const destination = await page.locator('nav a[href="/publications/"]').evaluate(el => (el as HTMLElement).offsetLeft);
  const current = page.locator("nav [aria-current]");
  try {
    await page.locator('nav a[href="/publications/"]').click({ noWaitAfter: true });
    await expect.poll(() => page.locator("nav ul").evaluate(el =>
      parseFloat(getComputedStyle(el).getPropertyValue("--lens-left")))).toBe(destination);
    await expect(current).toHaveAttribute("href", "/");
    await expect(page.locator(".academic-module-content")).toHaveCSS("opacity", "1");
  } finally {
    release();
  }
  await expect(current).toHaveAttribute("href", "/publications/");
  expect(await slots()).toEqual(before);
});

test("the same glass and both font weights animate through the content swap", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("nav ul[data-target]");
  const result = await page.evaluate(async () => {
    const nav = document.querySelector("nav ul")!;
    const link = nav.querySelector<HTMLAnchorElement>('a[href="/service/"]')!;
    const bold = link.querySelector(".nav-bold")!;
    const record = new Promise<Animation[]>(resolve => {
      document.addEventListener("astro:before-preparation", () => {
        const tracks = nav.getAnimations({ subtree: true }).filter(animation =>
          animation instanceof CSSTransition &&
          (animation.effect as KeyframeEffect).target === nav &&
          animation.transitionProperty === "transform");
        const ink = bold.getAnimations().filter(animation =>
          animation instanceof CSSTransition && animation.transitionProperty === "opacity");
        for (const track of [...tracks, ...ink]) track.pause();
        resolve([...tracks, ...ink]);
      }, { once: true });
    });
    const swapped = new Promise(resolve =>
      document.addEventListener("astro:after-swap", resolve, { once: true }));
    link.click();
    const tracks = await record;
    await swapped;
    const durations = tracks.map(track => Number(track.effect!.getTiming().duration));
    tracks.forEach((track, index) => { track.currentTime = durations[index] * .4; });
    const matrix = new DOMMatrix(getComputedStyle(nav, "::before").transform);
    const opacity = Number(getComputedStyle(bold).opacity);
    const intact = tracks.every(track => track.playState === "paused");
    for (const track of tracks) track.play();
    return { count: tracks.length, durations, intact, opacity, x: matrix.e, end: link.offsetLeft };
  });
  expect(result.count).toBe(2);
  for (const duration of result.durations) {
    expect(duration).toBeGreaterThan(120);
    expect(duration).toBeLessThan(280);
  }
  expect(result.intact).toBe(true);
  expect(result.x).toBeGreaterThan(0);
  expect(result.x).toBeLessThan(result.end);
  expect(result.opacity).toBeGreaterThan(0);
  expect(result.opacity).toBeLessThan(1);
});

test("daytime glass has a continuous outline and fixed reflection", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/");
  for (const control of [page.locator(".glass-nav"), page.getByRole("button", { name: "Copy email address" })]) {
    const edge = await control.evaluate(el => getComputedStyle(el).borderTopColor);
    await expect(control).toHaveCSS("border-bottom-color", edge);
    await expect(control).toHaveCSS("border-left-color", edge);
    await expect(control).toHaveCSS("border-width", "1px");
    expect(edge).not.toBe("rgba(0, 0, 0, 0)");
    const surface = await control.evaluate(el => getComputedStyle(el).backgroundImage);
    await control.hover({ position: { x: 9, y: 10 } });
    await expect(control).toHaveCSS("background-image", surface);
    const width = (await control.boundingBox())!.width;
    await control.hover({ position: { x: width - 12, y: 10 } });
    await expect(control).toHaveCSS("background-image", surface);
  }
  await page.goto("/publications/");
  await expect(page.locator("nav")).toHaveCSS("backdrop-filter", /blur/);
  const badge = page.locator(".pub-citation .pub-badge.glass-control").first();
  await expect(badge).toHaveCSS("backdrop-filter", "none");
  await expect(badge).toHaveCSS("background-image", "none");
  await expect(badge).toHaveCSS("box-shadow", /inset.*inset.*inset/);
  await expect(page.locator(".pub-link.glass-control")).toHaveCount(0);
  await expect(page.locator(".pub-actions .pub-link").first()).toHaveCSS("backdrop-filter", "none");
});

test("scrolling on a phone keeps the sky and glass clear above the article", { tag: "@layout" }, async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, isMobile: true, hasTouch: true, reducedMotion: "reduce", viewport: { width: 365, height: 740 },
  });
  try {
    await page.goto("/");
    const mast = page.locator(".masthead--glass");
    const article = page.locator(".academic-module-content");
    for (const theme of ["day", "night"]) {
      if (theme === "night") await page.locator(".theme-switch").click();
      await expect(page.locator("html")).toHaveAttribute("data-academic-theme", theme);
      for (const y of [43, 215, 0]) {
        await page.evaluate(offset => scrollTo(0, offset), y);
        // Wait for the scroll handler before inspecting the overlapping state.
        await expect.poll(() => mast.evaluate(el => [scrollY, el.hasAttribute("data-over-content")]))
          .toEqual([y, y > 0]);
        await expect(article).toHaveCSS("mask-image", "none");
        const clear = await mast.evaluate(el => [null, "::before", "::after"].every(pseudo => {
          const style = getComputedStyle(el, pseudo);
          return style.backgroundImage === "none" && style.backgroundColor === "rgba(0, 0, 0, 0)";
        }));
        expect(clear, `${theme} masthead at scroll ${y}`).toBe(true);
        for (const control of [page.locator("nav"), page.locator(".theme-switch")]) {
          await expect(control).toHaveCSS("backdrop-filter", /blur.*saturate/);
          // Don't stack a near-opaque frost gradient on top of the tint.
          await expect(control).toHaveCSS("background-image", "none");
          const alpha = await control.evaluate(el => {
            const ctx = document.createElement("canvas").getContext("2d")!;
            ctx.fillStyle = getComputedStyle(el).backgroundColor;
            ctx.fillRect(0, 0, 1, 1);
            return ctx.getImageData(0, 0, 1, 1).data[3] / 255;
          });
          expect(alpha).toBeGreaterThan(0);
          expect(alpha).toBeLessThan(.85);
          expect(await control.evaluate(el => getComputedStyle(el, "::after").content)).toBe("none");
        }
      }
    }
  } finally {
    await page.close();
  }
});

test("About centers the transparent portrait in a tighter crop", { tag: ["@about", "@layout"] }, async ({ page }) => {
  const assets: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/images/lx-portrait") || path.endsWith(".otf")) assets.push(path);
  });
  await page.goto("/");
  const portrait = page.locator(".about-identity img");
  await expect(portrait).toHaveAttribute("src", "/images/lx-portrait.png");
  const source = await portrait.evaluate((img: HTMLImageElement) => new URL(img.currentSrc).pathname);
  expect(source).toMatch(/^\/images\/lx-portrait-(144|288|432)\.webp$/);
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  expect(assets).toEqual([source]);
  const fit = await portrait.evaluate((img: HTMLImageElement) => {
    const { width, height, left } = img.getBoundingClientRect();
    const frame = img.parentElement!.getBoundingClientRect();
    return {
      loaded: img.naturalWidth >= width && img.naturalHeight >= height,
      ratioDifference: Math.abs(width / height - 873 / 800),
      enlarged: width > frame.width && height > frame.height,
      centerDifference: Math.abs(left + width / 2 - frame.left - frame.width / 2),
      overflow: getComputedStyle(img.parentElement!).overflow,
    };
  });
  expect(fit.loaded).toBe(true);
  expect(fit.ratioDifference).toBeLessThan(0.01);
  expect(fit.enlarged).toBe(true);
  expect(fit.centerDifference).toBeLessThan(1);
  expect(fit.overflow).toBe("hidden");
});

for (const theme of ["day", "night"] as const) {
  test("reload keeps the " + theme + " background while the sky starts", async ({ page }) => {
    await page.goto("/publications/");
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    if (theme === "night") {
      await page.locator(".switch").click();
      await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
    }

    const requests: string[] = [];
    page.on("request", request => requests.push(new URL(request.url()).pathname));
    let releaseScene!: () => void;
    const held = new Promise<void>(resolve => { releaseScene = resolve; });
    await page.route(/\/_astro\/engine\..*\.js$/, async route => {
      await held;
      await route.continue();
    });
    try {
      await page.reload({waitUntil: "domcontentloaded"});
      const root = page.locator("html");
      await expect(root).toHaveAttribute("data-academic-theme", theme);
      await expect(root).toHaveCSS("background-color", theme === "night" ? "rgb(8, 13, 24)" : "rgb(252, 252, 251)");
      await expect(root).toHaveCSS("background-image", "none");
      await expect(page.locator("meta[name=theme-color]")).toHaveAttribute("content", theme === "night" ? "#080d18" : "#fcfcfb");
      await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
      await expect(page.locator("#sky canvas")).toHaveCSS("opacity", "0");
    } finally {
      releaseScene();
    }
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    await expect(page.locator("#sky canvas")).toHaveCSS("opacity", "1");
    expect(requests).not.toContain("/sky/night.webp");
  });
}

for (const from of ["day", "night"]) {
  test("clicking during the " + from + " sky handoff keeps the same fade", async ({ page }) => {
    // Slow this transition only in the test so a software renderer can also
    // intercept the first paint. Pause it to inspect the exact same instant.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document.querySelector<HTMLElement>("#sky canvas")!.style.transitionDuration = "1s";
        const root = document.documentElement;
        const observer = new MutationObserver(() => {
          if (!root.hasAttribute("data-rendering")) return;
          observer.disconnect();
          const canvas = document.querySelector("#sky canvas")!;
          const fade = canvas.getAnimations().find(a =>
            a instanceof CSSTransition && a.transitionProperty === "opacity");
          if (fade) {
            fade.pause();
            fade.currentTime = 120;
          }
        });
        observer.observe(root, { attributes: true, attributeFilter: ["data-rendering"] });
      });
    });
    if (from === "night") {
      await page.goto("/publications/");
      await page.locator(".switch").click();
      await page.reload({ waitUntil: "domcontentloaded" });
    } else await page.goto("/publications/");
    const result = await page.evaluate(async () => {
      const root = document.documentElement, sky = document.querySelector("#sky")!;
      const canvas = sky.querySelector("canvas")!;
      const deadline = performance.now() + 12000;
      while (!root.hasAttribute("data-rendering") && performance.now() < deadline)
        await new Promise(requestAnimationFrame);
      const fade = canvas.getAnimations().find(a => a instanceof CSSTransition)!;
      const opacity = () => Number(getComputedStyle(canvas).opacity);
      const initial = opacity();
      const underlay = () => getComputedStyle(sky, sky.getAttribute("data-sky-start") === "night"
        ? "::after" : "::before").backgroundImage;
      const image = underlay();
      document.querySelector<HTMLButtonElement>(".switch")!.click();
      while (!root.style.getPropertyValue("--glass-night") && performance.now() < deadline)
        await new Promise(requestAnimationFrame);
      const same = canvas.getAnimations().includes(fade) && opacity() === initial && underlay() === image;
      fade.finish();
      return { initial, same, image };
    });
    expect(result.initial).toBeGreaterThan(0);
    expect(result.initial).toBeLessThan(.5);
    expect(result.same).toBe(true);
    expect(result.image).toContain(from === "night" ? "starlight" : "daylight");
    const end = from === "night" ? "day" : "night";
    await page.waitForFunction(target => document.documentElement.dataset.academicTheme === target &&
      !document.documentElement.style.getPropertyValue("--glass-night"), end);
    await expect(page.locator("[data-sky-start],[data-elevation],[data-sky-fallback]")).toHaveCount(0);
    await expect(page.locator("#sky canvas")).toHaveCount(1);
    expect(await page.locator("#sky").evaluate(sky => ["::before", "::after"].every(pseudo =>
      getComputedStyle(sky, pseudo).backgroundImage === "none" &&
      getComputedStyle(sky, pseudo).visibility === "hidden"))).toBe(true);
  });
}

test("the dial stays visible through both halves of twilight", { tag: "@layout" }, async ({page}) => {
  await page.goto("/service/");
  const sizes = await page.evaluate(() => {
    const root = document.documentElement, mast = document.querySelector(".masthead--glass")!;
    const icons = mast.querySelectorAll(".theme-switch svg");
    const frames = [];
    for (let step = 0; step <= 100; step++) {
      root.style.setProperty("--glass-night", step + "%");
      const settings = Array.from(icons, icon => getComputedStyle(icon));
      frames.push(settings.reduce((sum, css) => sum + Number(css.opacity) * parseFloat(css.scale), 0));
    }
    root.style.removeProperty("--glass-night");
    return frames;
  });
  expect(Math.min(...sizes)).toBeGreaterThan(.75);
});

test("a new visit starts in day mode even in a reused tab or dark OS", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await page.locator('nav a[href="/service/"]').click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await page.goto("about:blank");
  await page.goto("/publications/");
  await expect(root).toHaveAttribute("data-academic-theme", "day");
});

test("soft white returns after a round trip through the procedural sky", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto("/publications/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-rendering", "");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "night");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  await page.locator(".switch").click();
  await expect(root).toHaveAttribute("data-academic-theme", "day");
  await expect(root).toHaveCSS("background-color", "rgb(252, 252, 251)");
  await expect(page.locator("#sky")).toHaveCSS("background-image", "none");
  await expect(page.locator("nav")).toHaveCSS("backdrop-filter", /blur/);
  expect(requests.filter(path => path.startsWith("/sky/"))).toEqual([]);
});

test.describe("copy actions", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: (s: string) => (document.body.dataset.copied = s) },
      });
    });
  });
  test("email copies the original address", { tag: "@about" }, async ({ page }) => {
    await page.goto("/");
    const email = page.locator("[data-copy-email]");
    await email.click();
    expect(await page.locator("body").getAttribute("data-copied")).toBe(await email.getAttribute("data-copy-email"));
  });
  test("another copy restarts the feedback interval", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install();
    await page.goto("/");
    await page.waitForSelector("html[data-site-bound]");
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 5000)));
    const button = page.locator("[data-copy-email]");
    const activate = () => button.evaluate((el: HTMLButtonElement) => el.click());
    await activate();
    await page.clock.fastForward(1100);
    await activate();
    await page.clock.fastForward(300);
    await expect(button).toHaveText("Copied");
    await page.clock.fastForward(1000);
    await expect(button).toHaveText("Email");
  });
  test("each paper copies its own BibTeX", { tag: "@publications" }, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/");
    await page.locator('nav a[href="/publications/"]').click();
    expect(papers.length).toBeGreaterThan(0);
    await expect(page.locator("[data-copy-bib]")).toHaveCount(papers.length);
    const newestFirst = papers.slice().sort((a, b) => b.year - a.year);
    const main = newestFirst.filter(p => !p.section);
    const materials = newestFirst.filter(p => p.section === "materials");
    const years = [...new Set(main.map(p => String(p.year)))];
    await expect(page.locator(".pub-group h2.pub-year time")).toHaveText(years);
    const group = page.locator("section.pub-materials");
    await expect(group).toHaveCount(materials.length ? 1 : 0);
    if (materials.length) {
      await expect(group.locator("h2")).toHaveText("Others");
      await expect(group.locator("article time.pub-date")).toHaveText(materials.map(p => String(p.year)));
      await expect(group.locator(".pub-facts > *")).toHaveText(materials.flatMap(p => [p.type, String(p.year)]));
    }
    const catalogue = await page.locator(".pub-item").evaluateAll(items => items.map(item => {
      const inMaterials = !!item.closest("section.pub-materials");
      const date = inMaterials ? item.querySelector("time.pub-date") : item.closest(".pub-group")?.querySelector("h2.pub-year time");
      return {
        id: item.id,
        year: Number(date?.getAttribute("datetime")),
        inMaterials,
        badge: item.querySelector(".pub-badge.glass-option")?.textContent?.trim(),
        venueUrl: item.querySelector("a.pub-badge.glass-control[target='_blank']")?.getAttribute("href"),
        paperUrl: item.querySelector(".pub-actions a")?.getAttribute("href"),
        type: item.querySelector(".pub-kind")?.textContent?.trim(),
        rank: item.querySelector(".pub-rank")?.textContent?.trim() ?? null,
      };
    }));
    expect(catalogue).toEqual([...main, ...materials].map(({ id, year, section, badge, type, ccf, venueUrl, paperUrl }) => ({
      id, year, inMaterials: section === "materials", badge, venueUrl, paperUrl, type, rank: ccf ? "CCF " + ccf : null,
    })));
    for (const paper of papers) {
      await page.locator(`[data-copy-bib="${paper.bibId}"]`).click();
      await expect(page.locator("body")).toHaveAttribute("data-copied", paper.bib.trim());
    }
  });
});
test("renderer and context persist across routes, back and rapid theme reversals", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  await page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    Object.assign(window, {
      originalCanvas: c,
      originalContext: c.getContext("webgl2"),
      originalMasthead: document.querySelector(".masthead--glass"),
    });
  });
  for (const path of routes.slice(1)) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await expect(page.locator("nav [aria-current=page]")).toHaveAttribute("href", path);
    await expect(
      page.locator("[data-heading-object] .heading-object-art:visible").first(),
    ).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/publications\/$/);
  const same = await page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    return (
      c === Reflect.get(window, "originalCanvas") &&
      c.getContext("webgl2") === Reflect.get(window, "originalContext") &&
      document.querySelector(".masthead--glass") === Reflect.get(window, "originalMasthead")
    );
  });
  expect(same).toBe(true);
  const b = page.locator(".switch");
  for (let i = 0; i < 3; i++) {
    await b.click();
    await page.waitForTimeout(100);
  }
  await expect(page.locator("html")).toHaveAttribute(
    "data-academic-theme",
    "night",
  );
  await page.locator(".object").focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".object")).toHaveAttribute(
    "aria-label",
    "Illuminate the spiral galaxy",
  );
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const ext = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!canvas || !ext) return false;
    // A slow runner may deliver the loss event after a fixed timer. Wait for
    // the actual context-loss state before explicitly restoring it.
    window.addEventListener("test:restore-webgl", () => ext.restoreContext(), { once: true });
    return new Promise<boolean>(resolve => {
      canvas.addEventListener("webglcontextlost", () => resolve(true), { once: true });
      ext.loseContext();
    });
  });
  if (lost) {
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-rendering",
      "",
    );
    await page.evaluate(() => window.dispatchEvent(new Event("test:restore-webgl")));
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  }
  expect(errors).toEqual([]);
});
test("a night navigation keeps its live sky at the document swap", async ({
  page,
}) => {
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const day = page.locator("[data-heading-object] svg.heading-day-art");
  const night = page.locator("[data-heading-object] svg.heading-night-art");
  await expect(day).toBeVisible();
  await expect(day).toHaveCSS("opacity", "1");
  await expect(night).toHaveCSS("display", "none");
  await page.locator(".switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await expect(night).toBeVisible();
  await expect(night).toHaveCSS("opacity", "1");
  await expect(day).toHaveCSS("display", "none");
  await page.evaluate(() => {
    document.addEventListener(
      "astro:after-swap",
      () => {
        const root = document.documentElement;
        document.body.dataset.swapSky = [
          root.dataset.academicTheme,
          root.hasAttribute("data-rendering"),
        ].join("/");
      },
      { once: true },
    );
  });
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-swap-sky",
    "night/true",
  );
  await expect(night).toBeVisible();
  await expect(day).toHaveCSS("display", "none");
});

test("late copy results cannot reach the next article or open an unrelated prompt", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => new Promise<void>((resolve, reject) => {
        Object.assign(window, { completeWrite: resolve, rejectWrite: reject });
      }) },
    });
    document.execCommand = () => false;
    window.prompt = () => { document.body.dataset.prompted = "true"; return null; };
  });
  await page.goto("/");
  await page.locator("[data-copy-email]").click();
  await page.locator('nav a[href="/publications/"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  await page.evaluate(() => Reflect.get(window, "completeWrite")());
  await expect(page.locator("#status")).toHaveText("");
  await page.locator("[data-copy-bib]").first().click();
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-page", "service");
  await page.evaluate(() => Reflect.get(window, "rejectWrite")());
  await expect(page.locator("body")).not.toHaveAttribute("data-prompted");
});

test("a press eases the old article out before activation and a cancelled gesture restores it", async ({ page }) => {
  await page.goto("/service/");
  await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
  const article = page.locator(".academic-module-content");
  const link = page.locator('nav a[href="/publications/"]');
  await link.hover();
  await page.mouse.down();
  const opacity = await article.evaluate(el => {
    const press = el.getAnimations().find(a => a.id === "module-press")!;
    press.pause();
    return [0, 36, 78].map(time => {
      press.currentTime = time;
      return Number(getComputedStyle(el).opacity);
    });
  });
  expect(opacity[0]).toBe(1);
  expect(opacity[1]).toBeLessThan(opacity[0]);
  expect(opacity[2]).toBeLessThan(opacity[1]);
  expect(opacity[2]).toBeGreaterThan(.3);
  await expect(link).not.toHaveAttribute("aria-busy");
  await link.dispatchEvent("pointercancel");
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(article).toHaveCSS("opacity", "1");
  await expect(page).toHaveURL(/\/service\/$/);
  await link.click();
  await expect(page.locator("main h1")).toContainText("Publications");
});

test("the old article stays legible and the new article settles over the full arrival duration", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/service/");
  await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
  await page.evaluate(() => {
    let outgoing: { title: string; opacity: number; scroll: number };
    document.addEventListener("astro:before-swap", () => {
      const module = document.querySelector(".academic-module-content")!;
      outgoing = {
        title: module.querySelector("h1")!.textContent!.trim(),
        opacity: Number(getComputedStyle(module).opacity),
        scroll: scrollY,
      };
    });
    document.addEventListener("astro:after-swap", () => {
      const module = document.querySelector(".academic-module-content")!;
      document.body.dataset.handoff = JSON.stringify({
        old: outgoing,
        incoming: module.querySelector("h1")!.textContent!.trim(),
        opacity: Number(getComputedStyle(module).opacity),
      });
    });
    document.addEventListener("animationstart", event => {
      if (event.animationName !== "module-arrive") return;
      const module = event.target as HTMLElement;
      const fade = module.getAnimations().find(
        animation => animation instanceof CSSAnimation && animation.animationName === "module-arrive",
      )!;
      const time = fade.currentTime;
      const duration = Number(fade.effect!.getTiming().duration);
      fade.currentTime = 0;
      const start = Number(getComputedStyle(module).opacity);
      fade.currentTime = duration * .15;
      const early = Number(getComputedStyle(module).opacity);
      fade.currentTime = duration * .42;
      const late = Number(getComputedStyle(module).opacity);
      fade.currentTime = time;
      document.body.dataset.arrivalGradient = String(duration > 100 && duration <= 320 &&
        start < early && early < late && late < 1);
    });
  });
  const module = page.locator(".academic-module-content");
  await page.locator('nav a[href="/publications/"]').click({ delay: 95 });
  const handoff = () => page.evaluate(() => JSON.parse(document.body.dataset.handoff ?? "null"));
  await expect.poll(handoff).toMatchObject({
    old: { title: "Academic Service", scroll: 0 }, incoming: "Publications",
  });
  const first = await handoff();
  expect(first.old.opacity).toBeGreaterThanOrEqual(.36);
  expect(Math.abs(first.old.opacity - first.opacity)).toBeLessThan(.05);
  await expect(page.locator("body")).toHaveAttribute("data-arrival-gradient", "true");
  await expect(module).toHaveCSS("opacity", "1");
  const scroll = await page.evaluate(() => {
    const target = Math.floor((document.documentElement.scrollHeight - innerHeight) / 2);
    window.scrollTo(0, target);
    return target;
  });
  expect(scroll).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(scroll);
  await page.evaluate(() => { delete document.body.dataset.arrivalGradient; });
  await page.locator('nav a[href="/service/"]').click();
  await expect.poll(handoff).toMatchObject({
    old: { title: "Publications", scroll }, incoming: "Academic Service",
  });
  const returning = await handoff();
  expect(returning.old.opacity).toBeGreaterThanOrEqual(.36);
  expect(Math.abs(returning.old.opacity - returning.opacity)).toBeLessThan(.05);
  await expect(page.locator("body")).toHaveAttribute("data-arrival-gradient", "true");
  await expect(module).toHaveCSS("opacity", "1");
  // A wall-clock delay can end on the penultimate compositor frame.
  // Hold until the outgoing press has actually returned to full opacity.
  await page.locator('nav a[href="/publications/"]').hover();
  await page.mouse.down();
  await module.evaluate(async node => {
    const press = node.getAnimations().find(animation => animation.id === "module-press");
    if (press) await press.finished;
  });
  await expect(module).toHaveCSS("opacity", "1");
  await page.mouse.up();
  await expect.poll(handoff).toMatchObject({ incoming: "Publications", old: { opacity: 1 } });
  expect((await handoff()).opacity).toBeGreaterThan(.94);
  await expect(page.locator("html")).not.toHaveAttribute("data-module-phase");
  await page.locator('nav a[href="/service/"]').press("Enter");
  await expect.poll(handoff).toMatchObject({ incoming: "Academic Service" });
  const keyboard = await handoff();
  expect(Math.abs(keyboard.old.opacity - keyboard.opacity)).toBeLessThan(.05);
});

test("Back restores the validated article even while the network is unavailable", async ({ page }) => {
  await page.goto("/service/");
  await page.locator('nav a[href="/publications/"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-page", "publications");
  let rereads = 0;
  await page.route("**/service/", route => { rereads++; return route.abort(); });
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("data-page", "service");
  await expect(page.locator('nav [aria-current="page"]')).toHaveAttribute("href", "/service/");
  expect(rereads).toBe(0);
});

test("repeated reloads show the content immediately", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "module-reveal") document.documentElement.dataset.sawReveal = "";
    });
  });
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-saw-reveal", "");
  for (let refresh = 0; refresh < 3; refresh++) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    await expect(page.locator("main > h1")).toHaveCSS("opacity", "1");
    await expect(page.locator("html")).not.toHaveAttribute("data-saw-reveal", "");
  }
});

test("closely spaced navigation clicks settle on the latest module", async ({ page }) => {
  // The preloader can start this request even before the first click.
  // Keep it in flight until the final choice supersedes it.
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/publications/", async route => {
    await held;
    await route.continue();
  });
  await page.goto("/service/");
  await page.evaluate(() => {
    const visited: string[] = [];
    const tap = (href: string) =>
      document.querySelector<HTMLAnchorElement>('nav a[href="' + href + '"]')!.click();
    document.addEventListener("astro:after-swap", () => {
      visited.push(location.pathname);
      document.body.dataset.visited = visited.join(" ");
      if (location.pathname === "/") {
        setTimeout(() => tap("/publications/"), 25);
        setTimeout(() => tap("/service/"), 50);
      }
    });
  });
  try {
    await page.locator('nav a[href="/"]').click();
    await expect(page.locator("body")).toHaveAttribute("data-visited", "/ /service/");
    await expect(page).toHaveURL(/\/service\/$/);
  } finally {
    release();
  }
});

test("reduced motion, disabled WebGL and a script-free article", { tag: "@publications" }, async ({
  browser,
  baseURL,
}) => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const p = await reduced.newPage();
  await p.goto(baseURL + "/publications/");
  await p.waitForTimeout(500);
  expect(await p.locator("[data-rendering]").count()).toBe(0);
  await p.locator(".switch").click();
  await expect(p.locator("html")).toHaveAttribute(
    "data-academic-theme",
    "night",
  );
  await reduced.close();
  const disabled = await browser.newContext({ javaScriptEnabled: false });
  const q = await disabled.newPage();
  await q.goto(baseURL + "/publications/");
  await expect(q.locator(".pub-item")).toHaveCount(papers.length);
  await q.locator("summary").first().click();
  await expect(q.locator("details[open] pre")).toContainText("@article");
  await disabled.close();
  const noGL = await browser.newContext();
  await noGL.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      k: string,
      ...args: unknown[]
    ) {
      return k.startsWith("webgl")
        ? null
        : Reflect.apply(get, this, [k, ...args]);
    } as typeof get;
  });
  const s = await noGL.newPage();
  await s.goto(baseURL + "/");
  await expect(s.locator("html")).toHaveAttribute("data-quality", "static");
  await expect(s.locator("#experience")).toContainText("Experience");
  await noGL.close();
});

test("tab title stays consistent during navigation and history traversal", async ({ page }) => {
  const title = "Xiang Li (李翔)";
  await page.goto("/");
  for (const path of routes.slice(1)) {
    await page.locator('nav a[href="' + path + '"]').click();
    await expect(page.locator("nav [aria-current]")).toHaveAttribute("href", path);
    await expect(page).toHaveTitle(title);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/publications\/$/);
  await expect(page).toHaveTitle(title);
  await page.goForward();
  await expect(page).toHaveURL(/\/service\/$/);
  await expect(page).toHaveTitle(title);
});
