# Xiang Li’s homepage

The four academic pages are static Astro documents. Edit the profile, experience, and service in `src/pages/`. The publication records, original BibTeX, and metadata live in `src/data/`. The project uses Node.js 24 and the checked-in npm lockfile.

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

Three.js loads after the academic content. A persistent WebGL2 renderer adds subtle daylight to a soft white page and renders the Milky Way at night. The glass controls refract their backdrop with a size-matched displacement map where supported. Heading illustrations use inline SVG, and the original Linux Libertine fonts are served locally. Static backgrounds cover reduced motion, unavailable WebGL, and disabled scripts. Source attribution is in `public/sky/CREDITS.txt`.

To publish a reviewed revision of `master`, run the **Publish reviewed homepage** workflow in GitHub Actions. The workflow builds and tests the site, then deploys the contents of `dist/` to GitHub Pages.
