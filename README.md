# Xiang Li’s homepage

About, Publications and Academic Service are static Astro pages. Experience lives at `/#experience`. Old links to `/experience/` still open the relevant section. The project uses Node.js 24 and the checked-in npm lockfile.

```sh
npm ci
npm run dev
```

Build and review the deployable site locally with the following commands.

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

Three.js loads after the academic content. A persistent WebGL2 renderer adds subtle daylight to a soft white page and renders the Milky Way at night. The glass controls refract their backdrop with a size-matched displacement map where supported. Heading illustrations use inline SVG. Static backgrounds cover reduced motion, unavailable WebGL, and disabled scripts. Source attribution is in `public/sky/CREDITS.txt`.

## Local fonts

Source Serif 4 uses the Latin upright variable WOFF2 from `@fontsource-variable/source-serif-4@6.0.2`. Source Sans 3 uses the Latin upright 400, 500, 600 and 700 WOFF2 files from `@fontsource/source-sans-3@6.0.2`. Keep each package's fonts and `LICENSE` together in `public/assets/fonts/`. The licenses are stored as `source-serif-4-OFL.txt` and `source-sans-3-OFL.txt` with the original copyright notices.

`src/layouts/Site.astro` declares both families and preloads the regular faces for fine pointers. `src/scene/first-frame.js` requests the regular faces on touch devices. Heavier weights load on demand. Keep these names and the expected asset paths in `tests/browser/touch-sky.spec.ts` in sync.

## Institution logos

The logos in `public/images/institutions/` share one display width. Keep the original aspect ratio and trim any horizontal padding when updating a file.

- Nanjing University uses the horizontal lockup exported from the [official Illustrator artwork](https://ndbgs.nju.edu.cn/zlxz/bsbz/20231012/i251602.html).
- Nanchang University uses the transparent 640 × 180 PNG. The [university’s logo package](https://xcb.ncu.edu.cn/docs/2022-06/f1e50ee2c0b64d599bd9076f5e55d23a.zip) contains raster artwork.
- Institute of Science Tokyo uses the [university’s SVG](https://www.isct.ac.jp/assets/img/logo.svg).

## Updating the site

- Edit the short introduction and profile links in `src/components/Profile.astro`. For a longer biography, put a `<Fragment slot="biography">` with additional paragraphs inside `<Profile>` in `src/pages/index.astro`. The disclosure appears only when this slot has content.
- Edit the research paragraph in `src/components/Research.astro`. Add optional illustrations to `researchMedia` in `src/data/research.ts`. Each entry takes dimensions, an optional caption and either an image with alt text or a video with a poster and an accessible label. Videos support playback controls and a captions track. Keep clips and posters in `public/` and reference them by site path.
- Add education and visits to `src/data/experience.ts`. Group repeat visits under one role, keeping the most recent period first.
- Add news to `src/data/news.ts` using zero-padded `YYYY-MM` dates. Seven items are visible. More opens the archive, which gets year groups once it exceeds seven items. Equal months retain source order.
- Edit `src/data/publications.json`. Keep each paper’s `id` and `bibId` stable. Set `type` to `Journal`, `Conference` or `Workshop`. Use `venueUrl` for the journal or event website and `paperUrl` for the article. Only add `ccf` when a rank is known. The accepted values are `A`, `B` and `C`. Preserve the publisher’s BibTeX, including the issue year for online-first work.
  - Omit `section` for the main archive, which groups papers by `year`. Set `"section": "materials"` for papers in the final **Others** section. Each paper there shows its own year.
  - Both lists show the newest years first. To order papers within a year, arrange their entries in the JSON file.
- Edit `serviceRoles` in `src/data/service.ts`. Each role gets a section. Use `groups` for categories such as Conference and Journal under Reviewer, or `entries` for a single list under Chair or Associate Editor. Empty roles and groups are hidden.
- For a future section such as Members or Events, create a page in `src/pages/` using the shared `Site` layout. Register its path, label and metadata in `src/data/metadata.ts` and add its canonical URL to `public/sitemap.xml`. Add a route check before release. The menu uses metadata order and can scroll horizontally on small screens.

## Publishing

Every push to `master` automatically starts **Publish reviewed homepage** in GitHub Actions. Other branches do not publish. Every release runs Astro checks, unit tests and a static build. The workflow compares the entire tree with the last successful Pages deployment, then uses `tools/pages-checks.mjs` to select Playwright tests. Page edits run the corresponding page checks. Artwork edits cover heading interactions. Documentation-only changes skip the browser.

Changes to `src/styles/layout.css` run the `@layout` checks across the site, including narrow phone widths, text, controls and heading positions. Tag new layout tests with `@layout`. Routing, renderer, dependency and unrecognized changes, or a missing deployment baseline, trigger the full suite. For an optional manual run on `master`, select **Run the full browser suite regardless of changed files** to force it. Local `npm run test:e2e` still runs all tests.

Small page checks run in the build job. Larger selections use two or four independent runners, each testing a slice of the same Pages artifact with one browser worker. The workflow uses the runner's Chrome installation when available and falls back to Playwright Chromium. Deployment waits for every selected check. If a shard fails, inspect the named test and its duration in that job. GitHub's **Re-run failed jobs** can repeat the failed shard without rebuilding the site.
