// Cold mobile lab audit. Event Timing reports the slower menu tap, not field INP.
import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const paths = [
  ...readFileSync("dist/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g),
]
  .map((m) => new URL(m[1]).pathname)
  .filter(
    (p) =>
      p === "/" ||
      readFileSync("dist" + p + ".html", "utf8").includes(
        '"@type":"WebApplication"',
      ),
  );
assert.equal(paths.length, 26);
const live = process.argv.includes("--live");
const server = live
  ? null
  : await preview({
      preview: { host: "127.0.0.1", port: 4186, strictPort: true },
    });
const baseURL = live ? "https://pdfghar.in" : "http://127.0.0.1:4186";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const path of paths) {
    const page = await browser.newPage({
      baseURL,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      viewport: { width: 360, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const session = await page.context().newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.setBlockedURLs", {
      urls: [
        "*google-analytics.com/*",
        ...(live ? [] : ["*googletagmanager.com/*"]),
      ],
    });
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 100,
      downloadThroughput: 200000,
      uploadThroughput: 90000,
    });
    await page.addInitScript(() => {
      const stats = (window.lab = { lcp: 0, cls: 0, tap: 0, blocking: 0 });
      const observe = (type, fn) =>
        new PerformanceObserver((list) =>
          list.getEntries().forEach(fn),
        ).observe({ type, buffered: true, durationThreshold: 16 });
      observe("largest-contentful-paint", (e) => {
        stats.lcp = Math.round(e.startTime);
        stats.element = e.element?.tagName;
      });
      observe("layout-shift", (e) => {
        if (!e.hadRecentInput) stats.cls += e.value;
      });
      observe("longtask", (e) => {
        stats.blocking += Math.max(0, e.duration - 50);
      });
      observe("event", (e) => {
        if (e.interactionId) stats.tap = Math.max(stats.tap, e.duration);
      });
      new MutationObserver(() => {
        if (document.documentElement?.dataset.ready)
          stats.ready ??= Math.round(performance.now());
      }).observe(document, {
        subtree: true,
        attributes: true,
        attributeFilter: ["data-ready"],
      });
    });
    const response = await page.goto(path, { timeout: 45000 });
    assert.equal(response.status(), 200, path);
    await page.waitForSelector("html[data-ready]", { timeout: 15000 });
    await page.waitForTimeout(550);
    assert.equal(await page.locator("#root").getAttribute("data-path"), path);
    const menu = page.getByRole("button", { name: "All Tools", exact: true });
    const headingY = () => page.locator("h1").first().evaluate(e => e.getBoundingClientRect().top);
    const before = await headingY();
    await menu.tap();
    const nav = page.locator("#all-tools-menu");
    await nav.waitFor({ timeout: 4000 });
    assert.equal(await menu.getAttribute("aria-expanded"), "true");
    await page.waitForTimeout(300);
    const links = await nav.locator("a").evaluateAll(nodes => nodes.map(a => a.pathname));
    assert.deepEqual(paths.filter(p => p !== "/" && !links.includes(p)), []);
    assert.equal(await headingY(), before, path);
    await menu.tap();
    await nav.waitFor({state:"hidden",timeout:4000});
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    await page.waitForTimeout(250);
    const result = await page.evaluate(() => ({
      ...window.lab,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bytes: performance
        .getEntriesByType("resource")
        .filter((e) => e.name.startsWith(location.origin + "/assets/"))
        .reduce((s, e) => s + e.encodedBodySize, 0),
    }));
    console.log(JSON.stringify({ path, ...result, errors }));
    if (errors.length || result.overflow > 0 || !result.lcp || result.cls > 0.1)
      process.exitCode = 1;
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
