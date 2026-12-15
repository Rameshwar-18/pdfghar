// Run against vite preview built with https://auth.invalid, sb_publishable_mock
// and https://conversion.invalid. Never send a test login to a real project.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ baseURL: 'http://127.0.0.1:4173' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const jobs = Array.from({ length: 25 }, (_, i) => ({
    id: String(i), job_type: 'conversion-' + i, status: 'completed', processing_time_ms: 1350,
    created_at: new Date(Date.now() - i * 1000).toISOString(),
  }));
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === 'http://127.0.0.1:4173') return route.continue();
    if (url.href === 'https://conversion.invalid/admin/health') {
      assert.equal(req.headers().authorization, 'Bearer mocked-session');
      return route.fulfill({ json: {
        status: 'ok', nodeApi: { status: 'ok' }, pythonApi: { status: 'ok' },
        host: { cpuPercent: 12, ramUsed: 1024, ramTotal: 4096, diskUsed: 2048, diskTotal: 4096 },
      } });
    }
    if (url.origin !== 'https://auth.invalid') return route.abort();
    if (url.pathname === '/auth/v1/token') return route.fulfill({ json: {
      access_token: 'mocked-session', refresh_token: 'mock', expires_in: 3600,
      user: { id: 'test', app_metadata: { role: 'admin' } },
    } });
    const params = url.searchParams;
    const term = (params.get('job_type') ?? '').replace(/^ilike.%|%$/g, '');
    const records = url.pathname.endsWith('/file_processing_jobs') ?
      jobs.filter(job => job.job_type.includes(term)) : [];
    const offset = Number(params.get('offset'));
    const rows = records.slice(offset, offset + Number(params.get('limit') || 500));
    return route.fulfill({
      headers: { 'Content-Range': '*/' + records.length, 'Access-Control-Expose-Headers': 'Content-Range' },
      json: rows,
    });
  });
  await page.goto('/admin');
  await page.fill('#email', 'admin@example.test');
  await page.fill('#password', 'mock-password');
  await page.getByText('Access Admin Dashboard').click();
  await page.getByText('All Systems Operational').waitFor();
  await page.getByText('conversion-0', { exact: true }).first().waitFor();
  await page.getByText('Server tool success rates').waitFor();
  await page.getByText('100.0%', {exact:true}).first().waitFor();
  for (const percent of ['12.0%', '25.0%', '50.0%']) await page.getByText(percent, { exact: true }).waitFor();
  await page.getByRole('button', { name: /^Jobs/ }).click();
  await page.getByText(/25 results.*Page 1 of 2/).waitFor();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('conversion-24', { exact: true }).waitFor();
  await page.getByPlaceholder('Search jobs...').fill('conversion-12');
  await page.getByText(/1 results.*Page 1 of 1/).waitFor();
  await page.getByText('conversion-12', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Admin health, resources, history and filtering passed');
} finally {
  await browser.close();
}
