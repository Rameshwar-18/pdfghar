import { downloadFile, renderPdfPages } from './conversionUtils';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';

export type PdfOperation = 'merge' | 'split' | 'rotate' | 'compress' | 'watermark' | 'unlock';

export interface WatermarkConfig {
  text: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: { r: number; g: number; b: number };
  opacity: number;
  position: 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'center' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  mosaic: boolean;
  rotation: number;
}

export interface PdfOperationOptions {
  password?: string;
  rotationDegrees?: number;
  rotations?: number[];
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkConfig?: WatermarkConfig;
}

async function loadDocument(file: File) {
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  if (doc.isEncrypted) throw new Error('This PDF is encrypted. Open it with the Unlock PDF tool first.');
  return doc;
}

function downloadPdfBytes(pdfBytes: Uint8Array, filename: string) {
  downloadFile(new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), filename);
}

export async function mergePDFs(files: File[], rotations: number[] = []): Promise<void> {
  if (files.length < 2) throw new Error('Please select at least 2 PDF files to merge');
  const merged = await PDFDocument.create();
  for (const [index,file] of files.entries()) {
    const doc = await loadDocument(file);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    const turn = rotations[index] || 0;
    for (const page of pages) {
      if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360));
      merged.addPage(page);
    }
  }
  const pdfBytes = await merged.save();
  downloadPdfBytes(pdfBytes, 'merged.pdf');
}

export async function splitPDF(file: File): Promise<void> {
  const doc = await loadDocument(file);
  const pageCount = doc.getPageCount();
  if (pageCount < 2) throw new Error('PDF has only one page, nothing to split');

  for (let i = 0; i < pageCount; i++) {
    const newDoc = await PDFDocument.create();
    const [page] = await newDoc.copyPages(doc, [i]);
    newDoc.addPage(page);
    const pdfBytes = await newDoc.save();
    downloadPdfBytes(pdfBytes, `page_${i + 1}.pdf`);
  }
}

export async function rotatePDF(file: File, rotationDegrees = 90): Promise<void> {
  const doc = await loadDocument(file);
  const pages = doc.getPages();
  pages.forEach(page => {
    page.setRotation(degrees((page.getRotation().angle + rotationDegrees + 360) % 360));
  });
  const pdfBytes = await doc.save();
  const name = file.name.replace(/\.pdf$/i, '') + '_rotated.pdf';
  downloadPdfBytes(pdfBytes, name);
}

export async function compressPDF(file: File): Promise<void> {
  const doc = await loadDocument(file);

  // Re-save with object stream compression enabled (pdf-lib default)
  // For images: iterate embedded images and reduce quality where possible
  const pdfBytes = await doc.save({ useObjectStreams: true });

  if (pdfBytes.length >= file.size) return downloadFile(file, file.name);

  const name = file.name.replace(/\.pdf$/i, '') + '_compressed.pdf';
  downloadPdfBytes(pdfBytes, name);
}

function getFontKey(family: string, bold: boolean, italic: boolean): keyof typeof StandardFonts {
  const map: Record<string, keyof typeof StandardFonts> = {
    'helvetica-false-false': 'Helvetica',
    'helvetica-true-false': 'HelveticaBold',
    'helvetica-false-true': 'HelveticaOblique',
    'helvetica-true-true': 'HelveticaBoldOblique',
    'times-false-false': 'TimesRoman',
    'times-true-false': 'TimesRomanBold',
    'times-false-true': 'TimesRomanItalic',
    'times-true-true': 'TimesRomanBoldItalic',
    'courier-false-false': 'Courier',
    'courier-true-false': 'CourierBold',
    'courier-false-true': 'CourierOblique',
    'courier-true-true': 'CourierBoldOblique',
  };
  return map[`${family}-${bold}-${italic}`] || 'Helvetica';
}

function getPositionCoords(
  position: WatermarkConfig['position'],
  pageW: number, pageH: number, textW: number, textH: number, margin: number
): { x: number; y: number } {
  const positions: Record<string, { x: number; y: number }> = {
    'top-left':      { x: margin, y: pageH - textH - margin },
    'top-center':    { x: (pageW - textW) / 2, y: pageH - textH - margin },
    'top-right':     { x: pageW - textW - margin, y: pageH - textH - margin },
    'middle-left':   { x: margin, y: (pageH - textH) / 2 },
    'center':        { x: (pageW - textW) / 2, y: (pageH - textH) / 2 },
    'middle-right':  { x: pageW - textW - margin, y: (pageH - textH) / 2 },
    'bottom-left':   { x: margin, y: margin },
    'bottom-center': { x: (pageW - textW) / 2, y: margin },
    'bottom-right':  { x: pageW - textW - margin, y: margin },
  };
  return positions[position] || positions['center'];
}

export async function watermarkPDF(file: File, textOrConfig?: string | WatermarkConfig, opacity = 0.15): Promise<void> {
  const doc = await loadDocument(file);

  const config: WatermarkConfig = typeof textOrConfig === 'object' ? textOrConfig : {
    text: typeof textOrConfig === 'string' ? textOrConfig : 'PDF Ghar',
    fontFamily: 'helvetica', fontSize: 40, bold: true, italic: false,
    color: { r: 0.5, g: 0.5, b: 0.5 }, opacity,
    position: 'center', mosaic: false, rotation: 45,
  };

  const fontKey = getFontKey(config.fontFamily, config.bold, config.italic);
  const font = await doc.embedFont(StandardFonts[fontKey]);
  const { r, g, b } = config.color;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(config.text, config.fontSize);
    const textH = config.fontSize;

    if (config.mosaic) {
      const spacingX = textW + 80;
      const spacingY = textH + 100;
      for (let y = -spacingY; y < height + spacingY; y += spacingY) {
        for (let x = -spacingX; x < width + spacingX; x += spacingX) {
          page.drawText(config.text, {
            x, y, size: config.fontSize, font,
            color: rgb(r, g, b), opacity: config.opacity,
            rotate: degrees(config.rotation),
          });
        }
      }
    } else {
      const margin = 40;
      const pos = getPositionCoords(config.position, width, height, textW, textH, margin);
      page.drawText(config.text, {
        x: pos.x, y: pos.y, size: config.fontSize, font,
        color: rgb(r, g, b), opacity: config.opacity,
        rotate: degrees(config.rotation),
      });
    }
  }

  const pdfBytes = await doc.save();
  const name = file.name.replace(/\.pdf$/i, '') + '_watermarked.pdf';
  downloadPdfBytes(pdfBytes, name);
}

export async function unlockPDF(file: File, password = ''): Promise<void> {
  // pdf-lib's ignoreEncryption flag alone cannot decrypt the copied page streams.
  // PDF.js verifies the provided password locally before rendering a flattened copy.
  const output = await PDFDocument.create();
  await renderPdfPages(file, password, async (image, width, height) => {
    const picture = await output.embedJpg(await image.arrayBuffer());
    output.addPage([width, height]).drawImage(picture, { x: 0, y: 0, width, height });
  });
  downloadPdfBytes(await output.save(), file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf');
}

export async function executePdfOperation(
  operation: PdfOperation,
  files: File[],
  options?: PdfOperationOptions
): Promise<void> {
  switch (operation) {
    case 'merge':
      return mergePDFs(files,options?.rotations);
    case 'split':
      return splitPDF(files[0]);
    case 'rotate':
      return rotatePDF(files[0], options?.rotationDegrees ?? 90);
    case 'compress':
      return compressPDF(files[0]);
    case 'watermark':
      return watermarkPDF(files[0], options?.watermarkConfig ?? options?.watermarkText ?? 'PDF Ghar', options?.watermarkOpacity ?? 0.15);
    case 'unlock':
      return unlockPDF(files[0], options?.password);
    default:
      throw new Error(`Unknown PDF operation: ${operation}`);
  }
}
