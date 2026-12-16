import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
const baseURL = "http://127.0.0.1:4173";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 812 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 170));
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL) ||
    r.request().url().startsWith("blob:")
      ? r.continue()
      : r.abort(),
  );
  const img = await sharp({
    create: { width: 900, height: 900, channels: 3, background: "#ddd" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="900" height="900"><text x="90" y="450" font-size="80">Sample TEST</text></svg>',
        ),
      },
    ])
    .jpeg()
    .toBuffer();
  const pdf = await PDFDocument.create();
  for (const w of [410, 420, 430])
    pdf.addPage([w, 510]).drawText("Sample TEST", { size: 44, x: 20, y: 250 });
  const data = Buffer.from(await pdf.save());
  async function checkEvents(id) {
    await page.waitForFunction(() =>
      window.dataLayer.some(e => e.outcome === "success"),
    );
    const events = await page.evaluate(() =>
      window.dataLayer.filter(e => e.event === "pdfghar_conversion"),
    );
    assert.deepEqual(events, ["start", "success"].map(outcome => ({
      event: "pdfghar_conversion", tool: id, mode: "browser", outcome,
    })));
  }
  async function run(
    id,
    buffer = data,
    values = [],
    button = "Create and download",
  ) {
    console.log(id);
    await page.goto("/" + id);
    await page.locator("html[data-ready]").waitFor();

    const image = buffer === img;
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: image ? "sample.jpg" : "sample.pdf",
        mimeType: image ? "image/jpeg" : "application/pdf",
        buffer,
      });
    for (const [i, v] of values.entries())
      await page
        .locator(
          'fieldset input:not([type=range]),input[placeholder="Optional"],input[placeholder="e.g. 200"]',
        )
        .nth(i)
        .fill(v);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const result = page
      .waitForEvent("download", { timeout: 45000 })
      .catch(() => null);
    await page.getByRole("button", { name: button, exact: true }).click();
    const dl = await result;
    if (!dl)
      throw Error((await page.locator("body").innerText()).slice(0, 510));
    await checkEvents(id);
    return readFile(await dl.path());
  }
  const protectedFile = await run("protect-pdf", data, [
    "Test-PDF-123",
    "Test-PDF-123",
  ]);
  await assert.rejects(PDFDocument.load(protectedFile), /encrypted/);
  await page.goto("/unlock-pdf");
  await page.locator("html[data-ready]").waitFor();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: protectedFile,
    });
  await page.locator("#pdf-password").fill("Test-PDF-123");
  const [unlocked] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Unlock PDF", exact: true }).click(),
  ]);
  await checkEvents("unlock-pdf");
  assert.equal(
    (
      await PDFDocument.load(await readFile(await unlocked.path()))
    ).getPageCount(),
    3,
  );
  const text = await run("ocr-pdf");
  assert.match(text.toString(), /TEST/i);
  for (const [id, dim, kb] of [
    ["compress-image", null, 5],
    ["passport-photo", [413, 531], 50],
    ["resize-signature", [140, 60], 20],
  ]) {
    const res = await run(id, img, dim ? [] : ["5"]);
    const info = await sharp(res).metadata();
    if (dim) assert.deepEqual([info.width, info.height], dim);
    assert.ok(res.length <= kb * 1000);
  }
  for (const [id, value, widths] of [
    ["remove-pdf-pages", "2", [410, 430]],
    ["organize-pdf", "3,1,2", [430, 410, 420]],
    ["number-pdf-pages", "5", [410, 420, 430]],
  ]) {
    const output = await PDFDocument.load(await run(id, data, [value]));
    assert.deepEqual(
      output.getPages().map((p) => p.getWidth()),
      widths,
    );
  }
  const jpgPdf = await run("jpg-to-pdf", img, ["8"], "Convert to PDF");
  assert.ok(jpgPdf.length <= 8000);
  const scan = await PDFDocument.load(data);
  await scan.attach(
    new Uint8Array(200000).map((_, i) => i % 251),
    "extra.bin",
  );
  const large = Buffer.concat([
    Buffer.from(await scan.save()),
    Buffer.alloc(120000, 32),
  ]);
  const compressed = await run("compress-pdf", large, ["100"], "Compress PDF");
  assert.ok(compressed.length <= 100000);
  assert.equal((await PDFDocument.load(compressed)).getPageCount(), 3);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
