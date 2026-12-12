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
    calls.push({ path: url.pathname, method: request.method(),
      key: 'x-api-key' in headers, ticket: headers['x-conversion-ticket'] });
    if (url.pathname === '/conversion-ticket') {
      assert.deepEqual(request.postDataJSON(), { route: 'compress-pdf' });
      return route.fulfill({ json: { ticket } });
    }
    return route.fulfill({ body: buffer, contentType: 'application/pdf' });
  });
  await page.goto('/');
  // Lazy loading may still be pending after the window load event.
  await page.locator('#tools a[href]').first().waitFor();
  const tools = await page.locator('#tools a[href]').evaluateAll(links => links.map(a => a.pathname));
  assert.equal(new Set(tools).size, 16);
  for (const path of tools) {
    console.log('Checking', path);
    await page.goto(path);
    await page.locator('input[type=file]').first().waitFor({ state: 'attached' });
  }
  await page.goto('/admin');
  await page.getByText('Admin Access Required').first().waitFor();
  await page.goto('/compress-pdf');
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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
