# Xiang Li (李翔) · Academic homepage

Astro builds this site as three static pages. [About](https://lixiang-lab.github.io/) covers my research, experience and news. [Publications](https://lixiang-lab.github.io/publications/) lists papers, BibTeX citations and available code. [Academic Service](https://lixiang-lab.github.io/service/) covers conference and journal reviewing.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

## Build and review

```sh
npm run check
npm test
npm run build
npm run preview
```

To run the browser tests after building, install Chromium once with `npx playwright install chromium`, then run `npm run test:e2e`.

## Update the site

| Content | Where to edit |
| --- | --- |
| Biography and contact links | [Profile.astro](src/components/Profile.astro) |
| Research interests and media | [Research.astro](src/components/Research.astro) and [research.ts](src/data/research.ts) |
| Education and visits | [experience.ts](src/data/experience.ts) |
| News | [news.ts](src/data/news.ts) using `YYYY-MM` dates |
| Papers and BibTeX | [publications.json](src/data/publications.json) |
| Reviewing and other roles | [service.ts](src/data/service.ts) |

## Publish

Pushes to `master` trigger [GitHub Actions](.github/workflows/astro-pages.yml). GitHub Pages publishes the site after the checks pass. See the [maintenance guide](.github/MAINTENANCE.md) for content conventions, new pages and test runs.

## Credits and copyright

Three.js renders daylight and the Milky Way behind the glass controls. See the [artwork credits](public/sky/CREDITS.txt).

**Fonts** · [Source Serif 4](public/assets/fonts/source-serif-4-OFL.txt) and [Source Sans 3](public/assets/fonts/source-sans-3-OFL.txt) are both licensed under the SIL Open Font License 1.1.

**Logo sources** · [Nanjing University](https://ndbgs.nju.edu.cn/zlxz/bsbz/20231012/i251602.html) · [Nanchang University](https://xcb.ncu.edu.cn/docs/2022-06/f1e50ee2c0b64d599bd9076f5e55d23a.zip) · [Institute of Science Tokyo](https://www.isct.ac.jp/assets/img/logo.svg)

Original content and design © 2026 Xiang Li (李翔). The site code is available under the [MIT License](LICENSE). Third-party materials belong to their respective owners.
