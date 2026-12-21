import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";

// Serve the local build under the production origin in an isolated browser.
// Intercept every request, including RUM, so the test cannot send real data.
const origin = "https://pdfghar.in";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(12000);
  const doc = await PDFDocument.create();
  doc.addPage().drawText("PDF Ghar fixture");
  const pdf = Buffer.from(await doc.save());
  const events = [],
    routes = [],
    errors = [];
  let fail = false;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (
      [origin, "https://www.pdfghar.in", "https://preview.invalid"].includes(
        url.origin,
      )
    ) {
      const response = await fetch(
        "http://127.0.0.1:" +
          (process.env.PDFGHAR_TEST_PORT || "4173") +
          url.pathname,
      );
      return route.fulfill({
        status: response.status,
        contentType:
          response.headers.get("content-type") || "application/octet-stream",
        body: Buffer.from(await response.arrayBuffer()),
      });
    }
    if (url.hostname === "conversion.invalid") {
      if (url.pathname === "/conversion-ticket") {
        routes.push(req.postDataJSON().route);
        return route.fulfill({ json: { ticket: "a".repeat(64) } });
      }
      if (url.pathname.startsWith("/convert/")) {
        routes.push(url.pathname.slice(1));
        return fail
          ? route.fulfill({ status: 500, json: { error: "PRIVATE_ERROR" } })
          : route.fulfill({ contentType: "application/pdf", body: pdf });
      }
    }
    if (url.hostname.includes("datadog")) {
      assert.equal(url.hostname, "browser-intake-us5-datadoghq.com");
      assert.equal(url.pathname, "/api/v2/rum");
      const payload = req.postDataBuffer()?.toString() ?? "";
      assert.ok(!/PRIVATE_|access_token|blob:|[?]q=|\.docx?/i.test(payload));
      for (const line of payload.trim().split("\n").filter(Boolean))
        events.push(JSON.parse(line));
      return route.fulfill({ status: 202, body: "{}" });
    }
    return route.abort();
  });

  // Stable sampled session for the SDK's 10% session draw.
  const now = Date.now();
  await page
    .context()
    .addCookies([
      {
        name: "_dd_s",
        url: origin,
        value:
          "id=00000000-0000-4000-8000-000000000001&created=" +
          now +
          "&expire=" +
          (now + 900000),
      },
    ]);
  const open = async (url) => {
    console.log("Opening", new URL(url).pathname);
    await page.goto(url);
    if (url.endsWith("/admin"))
      await page.getByText("Admin Access Required").first().waitFor();
    else await page.locator("html[data-ready]").waitFor();
    await page.waitForLoadState("networkidle");
  };
  for (const url of [
    origin + "/admin",
    origin + "/word-to-pdf#access_token=PRIVATE_TOKEN",
    "https://preview.invalid/word-to-pdf",
  ]) {
    await open(url);
    assert.equal(
      await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((e) => e.name.includes("/assets/main-")),
      ),
      false,
    );
  }
  assert.equal(events.length, 0);
  await open(origin + "/word-to-pdf?q=PRIVATE_QUERY#PRIVATE_FRAGMENT");
  const title = await page.title();
  assert.equal(
    title,
    "Word to PDF Online – Free DOC & DOCX Converter | PDF Ghar",
  );
  const description = await page
    .locator('meta[name="description"]')
    .getAttribute("content");
  for (const tag of ["title", "description"]) {
    for (const selector of [
      'meta[property="og:' + tag + '"]',
      'meta[name="twitter:' + tag + '"]',
    ])
      assert.equal(
        await page.locator(selector).getAttribute("content"),
        tag === "title" ? title : description,
      );
  }
  const submit = page.getByRole("button", {
    name: "Convert to PDF",
    exact: true,
  });
  for (const ext of ["docx", "doc"]) {
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "PRIVATE_NAME." + ext,
        buffer: Buffer.from("PRIVATE_DOCUMENT"),
        mimeType:
          ext === "doc"
            ? "application/msword"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      submit.click(),
    ]);
    assert.deepEqual(await readFile(await file.path()), pdf);
  }
  fail = true;
  await submit.click();
  await page.getByText("PRIVATE_ERROR", { exact: false }).first().waitFor();
  await page.evaluate(() => console.error("PRIVATE_EXCEPTION"));
  assert.deepEqual(routes, [
    "convert/docx-to-pdf",
    "convert/docx-to-pdf",
    "convert/doc-to-pdf",
    "convert/doc-to-pdf",
    "convert/doc-to-pdf",
    "convert/doc-to-pdf",
  ]);
  for (
    let i = 0;
    i < 450 && events.filter((e) => e.type === "action").length < 6;
    i++
  )
    await new Promise((r) => setTimeout(r, 100));
  assert.ok(
    events.some((e) => e.type === "view"),
    "Missing sampled view",
  );
  for (const e of events) {
    assert.ok(["view", "action"].includes(e.type));
    assert.equal(e.view.url, origin + "/word-to-pdf");
    assert.ok(!e.view.referrer);
    if (e.type === "action") assert.equal(e.context.tool, "word-to-pdf");
  }
  assert.deepEqual(
    events.filter((e) => e.type === "action").map((e) => e.action.target.name),
    ["start", "success", "start", "success", "start", "failed"].map(
      (k) => "conversion_" + k,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Word metadata, DOC/DOCX downloads, simulated failure and sanitized US5 events passed",
  );
} finally {
  await browser.close();
}
