import { chromium, webkit, devices } from "playwright-core";
import { PDFDocument, degrees } from "pdf-lib";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL =
  process.env.PDFGHAR_LIVE === "1"
    ? "https://pdfghar.in"
    : "http://127.0.0.1:4173";
const ios = process.argv.includes("--webkit");
const browser = ios
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    baseURL,
    ...devices[ios ? "iPhone 13" : "Pixel 5"],
  });
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", (err) => errors.push(err.message));
  let message;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL || url.protocol === "blob:")
      return route.continue();
    if (url.pathname === "/rest/v1/reported_issues") {
      if (route.request().method() === "POST")
        message = route.request().postDataJSON();
      return route.fulfill({ status: 200, json: [] });
    }
    return route.abort();
  });
  async function open(path) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator("html[data-ready]").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      path,
    );
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  const pdf = await PDFDocument.create();
  for (const w of [400, 410, 420])
    pdf.addPage([w, 500]).drawText("Test", { x: 20, y: 380 });
  const sample = {
    name: "private-test.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  };
  const rotated = await PDFDocument.create();
  rotated.addPage([300, 450]).setRotation(degrees(90));
  async function download(name) {
    const [result] = await Promise.all([
      page.waitForEvent("download"),
      button(name).click(),
    ]);
    const doc = await PDFDocument.load(await readFile(await result.path()));
    const events = await page.evaluate(() =>
      window.dataLayer.filter((e) => e.event === "pdfghar_conversion"),
    );
    assert.deepEqual(
      events.map((e) => e.outcome),
      ["start", "success"],
    );
    for (const event of events)
      assert.deepEqual(Object.keys(event).sort(), [
        "event",
        "mode",
        "outcome",
        "tool",
      ]);
    return doc.getPages();
  }
  await open("/rotate-and-merge-pdf");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles([
      sample,
      {
        ...sample,
        name: "sideways.pdf",
        buffer: Buffer.from(await rotated.save()),
      },
    ]);
  await page.getByLabel("Rotation for file 2").selectOption("270");
  await button("Move file 2 up").click();
  const pages = await download("Rotate and merge");
  assert.deepEqual(
    pages.map((p) => [p.getWidth(), p.getRotation().angle]),
    [
      [300, 0],
      [400, 0],
      [410, 0],
      [420, 0],
    ],
  );
  console.log("Mixed PDF orientation and order passed");
  await open("/organize-pdf");
  await page.locator("input[type=file]").first().setInputFiles(sample);
  await button("Move page 3 earlier").click();
  await button("Move page 3 earlier").click();
  assert.deepEqual(
    (await download("Create and download")).map((p) => p.getWidth()),
    [420, 400, 410],
  );
  await page.goto("/hi", { waitUntil: "commit" });
  await page.waitForURL(baseURL + "/");
  await open("/pdf-to-word?lang=hi");
  await button("Select PDF files").waitFor();
  assert.equal(await page.locator("h1").innerText(), "PDF to Word");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await open("/contact");
  await button("Write to PDF Ghar").click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  if (!process.env.PDFGHAR_LIVE) {
    await button("Write to PDF Ghar").click();
    await page.getByLabel("Message", { exact: true }).fill("Synthetic test");
    await button("Submit").click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(message.message, "Synthetic test");
    assert.equal(message.page_path, "/contact");
  }
  console.log("English, reporting and accessible page controls passed");
  if (!ios) {
    const desktop = await browser.newPage({ baseURL });
    await desktop.route("**/*", (r) =>
      r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
    );
    await desktop.goto("/organize-pdf");
    await desktop.locator("html[data-ready]").waitFor();
    await desktop.locator("input[type=file]").first().setInputFiles(sample);
    const cards = desktop.locator("li[draggable=true]");
    await cards.first().dragTo(cards.nth(2));
    await desktop.waitForFunction(
      () =>
        document.querySelector('input[placeholder="3,1,2"]')?.value === "2,3,1",
    );
    console.log("Pointer drag and drop passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
