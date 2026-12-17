import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const site = "https://lixiang-lab.github.io/";
const key = "0c93e7ffe9e3450a844a6ef792aca310";
const keyLocation = site + key + ".txt";
const hash = text => createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");
const urls = [...readFileSync("public/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(match => match[1]).filter(url => url.startsWith(site) && url.endsWith("/"));

async function live(url) {
  const response = await fetch(url + "?check=" + Date.now(), {
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(url + " returned " + response.status);
  return response.text();
}

if (process.argv[2] === "compare") {
  const changes = {};
  for (const url of urls) {
    const built = hash(readFileSync("dist" + new URL(url).pathname + "index.html", "utf8"));
    const old = await live(url);
    if (old === null || hash(old) !== built) changes[url] = built;
  }
  console.log("New or changed pages", Object.keys(changes));
  if (process.env.GITHUB_OUTPUT && Object.keys(changes).length) {
    appendFileSync(process.env.GITHUB_OUTPUT, "changes=" + JSON.stringify(changes) + "\n");
  }
} else if (process.argv[2] === "notify") {
  const changes = JSON.parse(process.env.CHANGES);
  const urlList = urls.filter(url => changes[url]);
  if (!urlList.length) process.exit(0);
  // Wait for Pages propagation. Never notify Bing about stale content.
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await wait(10000);
    const published = await Promise.all(urlList.map(live));
    if ((await live(keyLocation))?.trim() === key &&
        published.every((text, i) => text && hash(text) === changes[urlList[i]])) break;
    if (attempt === 4) throw new Error("Published pages or key did not match the build");
  }
  const response = await fetch("https://www.bing.com/indexnow", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(site).hostname, key, keyLocation, urlList }),
  });
  console.log("Bing IndexNow", response.status, urlList);
  if (![200, 202].includes(response.status)) throw new Error("IndexNow request rejected");
} else {
  throw new Error("Expected compare or notify");
}
