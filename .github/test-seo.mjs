import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import sharp from "sharp";
const baseURL = "http://127.0.0.1:4173";
const icon = await fetch(baseURL + "/icon.png");
assert.equal(icon.status, 200);
assert.match(icon.headers.get("content-type"), /^image\/png/);
const { width, height } = await sharp(Buffer.from(await icon.arrayBuffer())).metadata();
assert.equal(width, 192);
assert.equal(height, width);
const xml = await (await fetch(baseURL + "/sitemap.xml")).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.ok(urls.length >= 34);
assert.ok(!urls.includes("https://pdfghar.in/hi"));
const titles = new Set(),
  descriptions = new Set();
for (const url of urls) {
  const path = new URL(url).pathname;
  const html = await (await fetch(baseURL + path)).text();
  assert.equal(html.match(/<h1\b/g)?.length, 1, path);
  assert.match(html, /<main\b[^>]*\bid="content"/, path);
  assert.ok(html.includes('<link rel="icon" type="image/png" sizes="192x192" href="/icon.png"'), path);
  assert.ok(html.includes('<html lang="en">'), path);
  assert.doesNotMatch(html, /href="\/hi"|lang=hi|[\u0900-\u097f]/, path);
  assert.ok(html.includes('rel="canonical" href="' + url + '"'), path);
  assert.ok(!html.includes("__SEO_") && !html.includes("noindex"), path);
  const schema = JSON.parse(html.match(/ld\+json">([^<]+)/)[1]);
  assert.equal(schema.url, url);
  titles.add(html.match(/<title>([^<]+)/)[1]);
  descriptions.add(html.match(/name="description" content="([^"]+)/)[1]);
  if (schema["@type"] === "WebApplication") {
    assert.match(html, /<nav[^>]*aria-label="Related tools"[^>]*>\s*<a /, path);
    assert.match(html, /<footer\b[\s\S]*?href="\/blog"/, path);
    assert.ok(html.includes('id="faq-title"'), path);
  }
  for (const [, href] of html.matchAll(/href="(\/[^"]*)"/g)) {
    if (!href.includes("."))
      assert.ok(urls.includes("https://pdfghar.in" + href.split("?")[0]), href);
  }
}
assert.equal(titles.size, urls.length);
assert.equal(descriptions.size, urls.length);
console.log(urls.length, "unique static pages");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 360, height: 800 },
    isMobile: true,
  });
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  );
  await page.addInitScript(() => {
    window.shifts = 0;
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => {
        if (!e.hadRecentInput) window.shifts += e.value;
      }),
    ).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver(
      (l) => (window.lcp = l.getEntries().at(-1).startTime),
    ).observe({ type: "largest-contentful-paint", buffered: true });
  });
  for (const path of [
    "/",
    "/compress-pdf",
    "/resize-signature",
    "/blog/compress-pdf-200kb",
  ]) {
    await page.goto(path);
    await page.locator("html[data-ready]").waitFor();
    if (path === "/") {
      assert.equal(await page.title(), "PDF Ghar – Free Online PDF Tools | Merge, Split & Compress");
      const description = await page.locator('meta[name="description"]').getAttribute("content");
      assert.match(description, /Uploaded files are automatically deleted after processing\.$/);
      for (const tag of ['meta[property="og:description"]', 'meta[name="twitter:description"]'])
        assert.equal(await page.locator(tag).getAttribute("content"), description);
    }
    await page.waitForLoadState("networkidle");
    await page
      .waitForFunction(() => window.lcp > 0, null, { timeout: 3000 })
      .catch(() => {});
    const metrics = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      lcp: window.lcp ? Math.round(window.lcp) : null,
      shifts: window.shifts,
    }));
    console.log(path, metrics);
    assert.ok(metrics.width <= 360);
    assert.ok(metrics.shifts < 0.1, path+" shifted unexpectedly");
  }
} finally {
  await browser.close();
}
