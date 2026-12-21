import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import sharp from "sharp";
const baseURL = "http://127.0.0.1:4173";
const icon = await fetch(baseURL + "/icon.png");
assert.equal(icon.status, 200);
assert.match(icon.headers.get("content-type"), /^image\/png/);
const iconBytes = Buffer.from(await icon.arrayBuffer());
const { width, height } = await sharp(iconBytes).metadata();
assert.equal(width, 192);
assert.equal(height, width);
const png = await fetch(baseURL + "/favicon.png");
assert.deepEqual(Buffer.from(await png.arrayBuffer()), iconBytes);
const ico = Buffer.from(await (await fetch(baseURL + "/favicon.ico")).arrayBuffer());
assert.equal(ico.readUInt16LE(2), 1);
assert.equal(ico.readUInt32LE(14), iconBytes.length);
assert.deepEqual(ico.subarray(ico.readUInt32LE(18)), iconBytes);
const xml = await (await fetch(baseURL + "/sitemap.xml")).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.ok(urls.length >= 34);
assert.ok(!urls.includes("https://pdfghar.in/hi"));
const titles = new Set(),
  descriptions = new Set();
const links = new Map();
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
  if (path === "/word-to-pdf") {
    assert.match(html, /<title>Word to PDF Online – Free DOC &amp; DOCX Converter \| PDF Ghar<\/title>/);
    assert.match(schema.description, /DOC or DOCX file up to 25 MB/);
    assert.match(schema.description, /without signing up/);
    assert.equal(html.match(/name="description" content="([^"]+)/)[1], schema.description);
  }
  titles.add(html.match(/<title>([^<]+)/)[1]);
  descriptions.add(html.match(/name="description" content="([^"]+)/)[1]);
  if (schema["@type"] === "WebApplication") {
    assert.match(html, /<nav[^>]*aria-label="Related tools"[^>]*>\s*<a /, path);
    assert.match(html, /<footer\b[\s\S]*?href="\/blog"/, path);
    assert.ok(html.includes('id="faq-title"'), path);
  }
  links.set(url, []);
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g)) {
    const target = "https://pdfghar.in" + new URL(href, url).pathname;
    assert.ok(urls.includes(target), href);
    links.get(url).push(target);
  }
}
const reached = new Set(["https://pdfghar.in/"]);
for (const url of reached) {
  for (const target of links.get(url)) reached.add(target);
}
assert.deepEqual(urls.filter(url => !reached.has(url)), [], "Unlinked pages");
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
  for (const path of ["/", "/word-to-pdf", "/pdf-to-word", "/blog/compress-pdf-200kb"]) {
    const alias = (path === "/" ? "/index" : path) + ".html";
    await page.goto(alias + "?utm_source=test#content");
    await page.locator("html[data-ready]").waitFor();
    assert.equal(page.url(), baseURL + path + "?utm_source=test#content");
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://pdfghar.in" + path);
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "index, follow");
    assert.ok(titles.has((await page.title()).replaceAll("&", "&amp;")));
  }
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
    "/word-to-pdf",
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
