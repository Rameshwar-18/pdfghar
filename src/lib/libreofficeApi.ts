import { serverLimit } from "./uploads";

// Both the document and the private admin session must go to a secure endpoint.
export function getApiBaseUrl() {
  const configured = (import.meta.env.VITE_LIBREOFFICE_API_URL || '').trim();
  if (!configured) throw new Error('The conversion server is not configured.');
  const url = new URL(configured, window.location.origin);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash) {
    throw new Error('The conversion server needs a secure URL without credentials.');
  }
  return url.href.replace(/\/+$/, '');
}

export type ConversionType =
  | 'docx-to-pdf'
  | 'doc-to-pdf'
  | 'xlsx-to-pdf'
  | 'xls-to-pdf'
  | 'pptx-to-pdf'
  | 'ppt-to-pdf'
  | 'html-to-pdf'
  | 'pdf-to-docx'
  | 'pdf-to-xlsx'
  | 'pdf-to-pptx'
  | 'pdf-to-pdfa';

async function checked(response: Response) {
  if (response.ok) return response;
  const message = response.status === 413 ? 'Maximum file size is ' + serverLimit.label + '.' :
    response.status === 429 ? 'Too many conversions. Try again later.' :
    `Conversion failed (${response.status})`;
  const data = await response.json().catch(() => null);
  throw new Error(typeof data?.error === 'string' ? data.error : message);
}

type UploadRoute = `convert/${ConversionType}` | 'compress-pdf' | 'split-pdf';

export interface Transfer {
  signal: AbortSignal;
  update: (message: string) => void;
}

// Poll the same origin-bound ticket without putting it in URLs or logs.
function monitor(base: string, ticket: string, size: number, transfer: Transfer) {
  const stop = new AbortController();
  const signal = AbortSignal.any([transfer.signal, stop.signal]);
  async function poll() {
    if (signal.aborted) return;
    try {
      const response = await fetch(base + '/conversion-status', {
        headers: { 'X-Conversion-Ticket': ticket },
        credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
      });
      if (response.ok) {
        const { phase, received, position } = await response.json();
        if (signal.aborted) return;
        if (phase === 'uploading' && size > 0) transfer.update('Uploading ' + Math.min(100, Math.floor(received * 100 / size)) + '%');
        if (phase === 'queued') transfer.update(position ? 'Queue position ' + position : 'Waiting for a converter');
        if (phase === 'converting') transfer.update('Converting your file...');
      }
    } catch { /* Status is optional. The conversion request controls success. */ }
    if (!signal.aborted) window.setTimeout(poll, 1500);
  }
  // Give short conversions time to finish before polling an already closed ticket.
  const first = window.setTimeout(poll, size < 1024 * 1024 ? 1250 : 450);
  return () => { clearTimeout(first); stop.abort(); };
}

export async function postFile(route: UploadRoute, file: File, fields: Record<string, string> = {}, transfer?: Transfer) {
  if (file.size > serverLimit.options.maxSize) {
    throw new Error('Maximum file size is ' + serverLimit.label + '.');
  }
  const timeout = (ms: number) => AbortSignal.any([AbortSignal.timeout(ms), ...(transfer ? [transfer.signal] : [])]);
  const base = getApiBaseUrl();
  // One ticket per operation, kept in memory only. Never follow redirects with a document.
  const options = { method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store' } as const;
  const grant = await checked(await fetch(`${base}/conversion-ticket`, {
    ...options,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ route }),
    signal: timeout(15000),
  }));
  const data = await grant.json().catch(() => null);
  if (typeof data?.ticket !== 'string' || !/^[a-f0-9]{64}$/.test(data.ticket)) {
    throw new Error('The conversion server did not issue a valid upload ticket.');
  }

  const body = new FormData();
  body.append('file', file);
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  transfer?.update('Uploading your file...');
  const stop = transfer && monitor(base, data.ticket, file.size, transfer);
  let response: Response;
  try {
    response = await checked(await fetch(base + '/' + route, {
      ...options, headers: { 'X-Conversion-Ticket': data.ticket }, body,
      signal: timeout(330000),
    }));
  } finally {
    stop?.();
  }
  transfer?.update('Downloading your file...');
  if (response.status !== 200 || response.headers.get('Content-Length') === '0' ||
      /text\/html|application\/json/i.test(response.headers.get('Content-Type') || '')) {
    throw new Error('The conversion server did not return a document.');
  }
  return response;
}

/**
 * Sends a file to the LibreOffice API and returns the converted file as a Blob.
 */
export async function convertWithLibreOffice(
  file: File,
  conversionType: ConversionType, transfer?: Transfer
): Promise<{ blob: Blob; fileName: string }> {
  const response = await postFile(`convert/${conversionType}`, file, {}, transfer);
  const blob = await response.blob();

  // Get filename from Content-Disposition header, or fall back to a default
  const disposition = response.headers.get('Content-Disposition');
  let fileName = response.headers.get('X-Original-Name') || '';
  if (!fileName && disposition) {
    const match = disposition.match(/filename="?([^"]+)"?/);
    if (match) fileName = match[1];
  }
  if (!fileName) {
    // Build a fallback name from the original file + conversion target extension
    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const extMap: Record<string, string> = {
      'docx-to-pdf': '.pdf',
      'doc-to-pdf': '.pdf',
      'xlsx-to-pdf': '.pdf',
      'xls-to-pdf': '.pdf',
      'pptx-to-pdf': '.pdf',
      'ppt-to-pdf': '.pdf',
      'html-to-pdf': '.pdf',
      'pdf-to-docx': '.docx',
      'pdf-to-xlsx': '.xlsx',
      'pdf-to-pptx': '.pptx',
      'pdf-to-pdfa': '.pdf',
    };
    fileName = baseName + (extMap[conversionType] || '.pdf');
  }

  return { blob, fileName };
}

