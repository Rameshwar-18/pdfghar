import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// JPG to PDF conversion
export async function convertJPGToPDF(files: File[]): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();

  for (const file of files) {
    const imageBytes = await file.arrayBuffer();
    const image = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)
      ? await pdfDoc.embedJpg(imageBytes)
      : await pdfDoc.embedPng(imageBytes);

    const page = pdfDoc.addPage([image.width, image.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}

// PDF to JPG conversion
export async function convertPDFToJPG(file: File): Promise<Blob[]> {
  const images: Blob[] = [];
  await renderPdfPages(file, '', async blob => { images.push(blob); });
  return images;
}

// Render one page at a time so callers can release each bitmap before the next.
export async function renderPdfPages(
  file: File,
  password: string,
  onPage: (image: Blob, width: number, height: number, total:number) => Promise<void>,
) {
  const arrayBuffer = await file.arrayBuffer();
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;
  const task = pdfjs.getDocument({ data: arrayBuffer, password });
  const canvas = document.createElement('canvas');
  try {
    const pdf = await task.promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      try {
        const pageSize = page.getViewport({ scale: 1 });
        const scale = Math.min(2, 8192 / Math.max(pageSize.width, pageSize.height),
          Math.sqrt(16_000_000 / (pageSize.width * pageSize.height)));
        const viewport = page.getViewport({ scale });
        canvas.height = Math.ceil(viewport.height);
        canvas.width = Math.ceil(viewport.width);
        await page.render({ canvas, viewport }).promise;
        const image = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(`Cannot export page ${i}`)), 'image/jpeg', 0.95);
        });
        await onPage(image, pageSize.width, pageSize.height,pdf.numPages);
      } finally {
        page.cleanup();
      }
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('This PDF requires its correct password.');
    }
    throw error;
  } finally {
    canvas.width = canvas.height = 0;
    await task.destroy();
  }
}

// Download helper function
export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Browsers can block consecutive downloads. Already-compressed JPEGs need no deflate pass.
export async function downloadMultipleFiles(blobs: Blob[], baseName: string) {
  if (blobs.length === 1) return downloadFile(blobs[0], `${baseName}_page_1.jpg`);
  const { zipSync } = await import('fflate');
  const entries: Record<string, Uint8Array> = {};
  for (const [index, blob] of blobs.entries()) {
    entries[`${baseName}_page_${index + 1}.jpg`] = new Uint8Array(await blob.arrayBuffer());
  }
  const zip = zipSync(entries, { level: 0 });
  downloadFile(new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }), `${baseName}.zip`);
}
