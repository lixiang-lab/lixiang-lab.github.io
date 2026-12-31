import { defineConfig } from "astro/config";
export default defineConfig({
  site: "https://lixiang-lab.github.io",
  output: "static",
  trailingSlash: "always",
  prefetch: { prefetchAll: true },
  devToolbar: { enabled: false },
  // Skip the native document snapshot *before* Astro asks the browser to
  // capture our live canvas. Calling skipTransition at before-swap is too
  // late for WebKit. Use Astro's own non-snapshot path for this router only.
  vite: {
    plugins: [{
      name: "persistent-scene-router",
      enforce: "pre",
      transform(code, id, options) {
        if (options?.ssr || !/\/astro\/dist\/transitions\/router\.js$/.test(id.split("?")[0].replaceAll("\\", "/"))) return;
        const probe = "const supportsViewTransitions = inBrowser && !!document.startViewTransition;";
        // Astro saves the scroll position before and after every loader,
        // even for cancelled requests. Avoid two redundant history writes
        // per tap without changing how scrolling or Back/Forward work.
        const scroll = "const updateScrollPosition = (positions) => {";
        if (!code.includes(probe) || !code.includes(scroll))
          this.error("Check the scene router against the installed Astro version.");
        return {
          code: code.replace(probe, "const supportsViewTransitions = false;")
            .replace(scroll, scroll + `
              if (history.state?.scrollX === positions.scrollX && history.state?.scrollY === positions.scrollY) return;`),
          map: null,
        };
      },
    }],
  },
});
