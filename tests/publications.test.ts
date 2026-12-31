import { expect, test } from "vitest";
import papers from "../src/data/publications.json";

test("publication anchors and BibTeX references are unique", () => {
  expect(papers.length).toBeGreaterThan(0);
  const anchors = papers.flatMap(({ id, bibId }) => [id, bibId, `title-${id}`]);
  expect(new Set(anchors).size).toBe(anchors.length);
  for (const anchor of anchors) expect(anchor).toMatch(/^[a-z0-9][a-z0-9-]*$/i);
});

test("the three materials collaborations stay in the final section in editorial order", () => {
  const collaborations = [
    "iontronic-reservoir",
    "organic-liquid-crystal-phototransistors",
    "cascaded-duplex-organic-memory",
  ];
  const materials = papers.filter(p => p.section === "materials" && collaborations.includes(p.id));
  expect(materials.sort((a, b) => b.year - a.year).map(p => p.id)).toEqual(collaborations);
});

test.each(papers)("catalogue fields and BibTeX agree for $id", paper => {
  for (const field of [paper.title, paper.badge, paper.venue, ...paper.authors]) {
    expect(field.trim().length).toBeGreaterThan(0);
  }
  expect(paper.authors.length).toBeGreaterThan(0);
  expect(["Journal", "Conference", "Workshop"]).toContain(paper.type);
  if (paper.section !== undefined) expect(paper.section).toBe("materials");
  if (paper.ccf !== undefined) expect(paper.ccf).toMatch(/^[ABC]$/);
  expect(new URL(paper.paperUrl).protocol).toBe("https:");
  if (paper.venueUrl) {
    expect(new URL(paper.venueUrl).protocol).toBe("https:");
    expect(paper.venueUrl).not.toBe(paper.paperUrl);
  }
  if (paper.codeUrl !== undefined) expect(new URL(paper.codeUrl).protocol).toBe("https:");

  expect(paper.bib).toMatch(paper.type === "Journal" ? /^@article\{/i : /^@inproceedings\{/i);
  const year = paper.bib.match(/^\s*year\s*=\s*[{"]?(\d{4})[}"]?\s*(?:,|$)/mi)?.[1];
  expect(year).toBeDefined();
  expect(Number.isInteger(paper.year) && paper.year >= 1000 && paper.year <= 9999).toBe(true);
  // A named online-first release can precede the printed issue in the BibTeX.
  if (/\b(published online|online[- ]first)\b/i.test(paper.details ?? "")) {
    expect(paper.year).toBeLessThanOrEqual(Number(year));
  } else {
    expect(paper.year).toBe(Number(year));
  }
});
