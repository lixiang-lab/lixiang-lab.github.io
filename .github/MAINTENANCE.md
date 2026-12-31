# Homepage maintenance

See the [README](../README.md) for local setup and the files to edit.

## Keep content consistent

- **Biography.** For a longer introduction, add a `<Fragment slot="biography">` inside `<Profile>` in [index.astro](../src/pages/index.astro). The expandable section appears only when the slot has content.
- **Research.** Add images or videos to `researchMedia` in [research.ts](../src/data/research.ts). Store files in `public/` and use site paths such as `/images/example.webp`. Include dimensions and alt text for images. For video, supply dimensions, a label and a poster. A captions track is optional.
- **Experience.** Group repeat visits under one role, with the most recent period first. The [former Experience page](../src/pages/experience.astro) still takes readers to `/#experience`.
- **News.** Use `YYYY-MM`. The seven most recent items appear first. **More** reveals the archive, grouped by year when it contains more than seven items. Entries in the same month follow source order.
- **Service.** In [service.ts](../src/data/service.ts), use `groups` for roles with categories, such as Reviewer, and `entries` for a single list. Empty roles and groups stay hidden.

### Publications

Edit [publications.json](../src/data/publications.json). Keep each paper’s `id` and `bibId` stable so existing links and citations continue to work.

- Use `Journal`, `Conference` or `Workshop` for `type`. Set `paperUrl` to the article and `venueUrl` to the journal or event. Include `ccf` only for a known rank of `A`, `B` or `C`.
- Leave out `section` for the main list. Use `"section": "materials"` for **Others**. Both lists show newer years first and preserve file order within each year.
- Preserve the publisher’s BibTeX, including the issue year for articles published online first.

## Add a page

For a new section such as Members or Events, use the same identifier throughout. For example, use `members` for the page key and `/members/` for the public path.

1. Add the key, path, navigation label, Open Graph title, description and structured data to [metadata.ts](../src/data/metadata.ts). The navigation follows the order of these entries.
2. Create `src/pages/members.astro` with the shared [Site layout](../src/layouts/Site.astro). Use `<Layout page="members">` and put the content inside `<main id="main">`. See [service.astro](../src/pages/service.astro) for an example.
3. Add the full canonical URL to [sitemap.xml](../public/sitemap.xml). The [IndexNow script](../tools/indexnow.mjs) reads this list when checking for changed pages.
4. Add a route check in [homepage.spec.ts](../tests/browser/homepage.spec.ts). The shared layout test expects dates on each page, so adapt that assertion if the new page has none. Check direct visits, navigation and the active tab as the menu scrolls on narrow screens.
5. Run the [local checks](../README.md#build-and-review). New files trigger the full browser suite until a narrower rule is defined.

## How deployment selects tests

The [Pages workflow](workflows/astro-pages.yml) runs Astro checks, unit tests and a static build on `master`. The [test selector](../tools/pages-checks.mjs) compares the current files with the last successful Pages deployment. It combines the checks for all changed files.

| Change | Browser checks |
| --- | --- |
| Page content and components | Tests tagged for the affected sections |
| Shared layout in `src/styles/layout.css` | `@layout` across pages and screen sizes |
| Heading artwork and gestures | Heading artwork tests and `@heading` |
| A browser test file | The corresponding spec |
| Only the README, this guide or the license | None |
| Routing, renderer, dependencies, unrecognized files or an unavailable baseline | Full suite |

Tag shared layout tests with `@layout`. When changing the selection rules, update [pages-checks.test.ts](../tests/pages-checks.test.ts) and run `npm test`. Local `npm run test:e2e` runs the full browser suite by default.

## Run or retry browser checks

Small selections run in the build job. Larger selections run in two or four parallel jobs. Each job tests a different subset of the same Pages artifact with one browser worker. The [browser script](../tools/pages-browser.sh) uses Chrome when available and falls back to Playwright Chromium.

- **Retry a failed job.** Open the failed run in [GitHub Actions](https://github.com/lixiang-lab/lixiang-lab.github.io/actions/workflows/astro-pages.yml). Inspect the failing test and its duration. Use **Re-run failed jobs** to retry a failed shard against the existing build.
- **Run every test.** In **Publish reviewed homepage**, choose **Run workflow** on `master` and enable **Run the full browser suite regardless of changed files**. A successful run also deploys the site.
