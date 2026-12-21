import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const baseURL = 'http://127.0.0.1:4173';
const api = 'https://conversion.invalid';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ baseURL });
  const errors = [];
  const calls = [];
  let slow = false;
  let polls = 0;
  const doc = await PDFDocument.create();
  doc.addPage().drawText('PDF Ghar test');
  const buffer = Buffer.from(await doc.save());
  const ticket = 'a'.repeat(64);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === baseURL || url.protocol === 'blob:') return route.continue();
    if (url.origin !== api) return route.abort();
    const headers = await request.allHeaders();
    if (url.pathname === '/conversion-status') {
      assert.equal(headers['x-conversion-ticket'], ticket);
      return route.fulfill({ json: polls++ === 0
        ? { phase: 'uploading', received: Math.ceil(buffer.length / 2) }
        : { phase: 'queued', position: 2 } });
    }
    calls.push({ path: url.pathname, method: request.method(),
      key: 'x-api-key' in headers, ticket: headers['x-conversion-ticket'] });
    if (url.pathname === '/conversion-ticket') {
      assert.deepEqual(request.postDataJSON(), { route: 'compress-pdf' });
      return route.fulfill({ json: { ticket } });
    }
    if (slow) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      return route.abort().catch(() => {});
    }
    return route.fulfill({ body: buffer, contentType: 'application/pdf' });
  });
  await page.goto('/');
  await page.locator('html[data-ready]').waitFor();
  // Lazy loading may still be pending after the window load event.
  const cards = page.locator('#tool-grid a[href]');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 11);
  const more = page.getByRole('button', { name: 'More Tools', exact: true });
  await more.click();
  await page.locator('#tool-grid a[href="/rotate-pdf"]').waitFor();
  const tools = await cards.evaluateAll(links => links.map(a => a.pathname));
  assert.equal(new Set(tools).size, 25);
  await page.getByRole('button', { name: 'Show fewer tools' }).click();
  await more.waitFor();
  assert.equal(await cards.count(), 11);
  const browserTools = new Set(['/rotate-and-merge-pdf','/merge-pdf', '/rotate-pdf', '/watermark-pdf',
    '/unlock-pdf', '/jpg-to-pdf', '/pdf-to-jpg', '/compress-image','/passport-photo','/resize-signature','/remove-pdf-pages','/organize-pdf','/number-pdf-pages','/protect-pdf','/ocr-pdf']);
  const descriptions = new Set();
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of tools) {
    console.log('Checking', path);
    await page.goto(path);
    await page.locator('html[data-ready]').waitFor();
    await page.locator('input[type=file]').first().waitFor({ state: 'attached' });
    const mb = browserTools.has(path) ? 50 : 25;
    await page.getByText('Max file size: ' + mb + ' MB per file', { exact: true }).waitFor();
    const input = page.locator('input[type=file][tabindex="-1"]').first();
    // Construct files in Chrome to avoid transferring large buffers over Playwright.
    const select = extra => input.evaluate((element, { size, extra }) => {
      const types = element.accept.split(',');
      const extension = types.find(t => t.startsWith('.'));
      const file = new File([new Uint8Array(size + extra)], (extra ? 'over' : 'exact') + extension,
        { type: types[0] });
      const files = new DataTransfer();
      files.items.add(file);
      element.files = files.files;
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return file.name;
    }, { size: mb * 1024 * 1024, extra });
    await select(1);
    await page.getByText('The maximum file size is ' + mb + ' MB.', { exact: true }).first().waitFor();
    const name = await select(0);
    await page.getByText(name, { exact: true }).first().waitFor();
    descriptions.add(await page.locator('meta[name=description]').getAttribute('content'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
  }
  assert.equal(descriptions.size, 25);
  async function localConversion(path, name, mimeType, data, target) {
    await page.goto(path);
  await page.locator('html[data-ready]').waitFor();
    await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer: data });
    const [result] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Convert to ' + target }).click(),
    ]);
    return readFile(await result.path());
  }
  const jpeg = await localConversion('/pdf-to-jpg', 'page.pdf', 'application/pdf', buffer, 'JPG');
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  const pdf = await localConversion('/jpg-to-pdf', 'page.jpg', 'image/jpeg', jpeg, 'PDF');
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin');
  await page.getByText('Admin Access Required').first().waitFor();
  await page.goto('/compress-pdf');
  await page.locator('html[data-ready]').waitFor();
  await page.locator('input[type=file][tabindex="-1"]').first().setInputFiles({
    name: 'sample.pdf', mimeType: 'application/pdf', buffer,
  });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Compress PDF', exact: true }).click(),
  ]);
  assert.deepEqual(await readFile(await download.path()), buffer);
  assert.deepEqual(calls, [
    { path: '/conversion-ticket', method: 'POST', key: false, ticket: undefined },
    { path: '/compress-pdf', method: 'POST', key: false, ticket },
  ]);
  slow = true;
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await page.getByText('Uploading 50%').waitFor();
  await page.getByText('Queue position 2').waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();
  slow = false;
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Retry' }).click(),
  ]);
  const events = await page.evaluate(() =>
    window.dataLayer.filter(e => e.event === 'pdfghar_conversion'));
  assert.deepEqual(events, ['start', 'success', 'start', 'cancelled', 'start', 'success'].map(outcome => ({
    event: 'pdfghar_conversion', tool: 'compress-pdf', mode: 'server', outcome,
  })));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

await import('./test-seo.mjs');
await import('./test-monitoring.mjs');
await import('./test-local-tools.mjs');
