import { PDFDocument } from 'pdf-lib';
import { saveAs } from 'file-saver';

export const mergePDFs = async (files: File[]): Promise<void> => {
  try {
    const mergedPdf = await PDFDocument.create();

    for (const file of files) {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await PDFDocument.load(arrayBuffer);
      const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedPdfBytes = await mergedPdf.save();
    const blob = new Blob([new Uint8Array(mergedPdfBytes)], { type: 'application/pdf' });
    saveAs(blob, 'merged.pdf');
  } catch (error) {
    console.error('Error merging PDFs:', error);
    throw new Error('Failed to merge PDFs. Please try again.');
  }
};

export const splitPDF = async (file: File, pages: number[]): Promise<void> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await PDFDocument.load(arrayBuffer);
    const newPdf = await PDFDocument.create();

    const copiedPages = await newPdf.copyPages(pdf, pages);
    copiedPages.forEach((page) => newPdf.addPage(page));

    const pdfBytes = await newPdf.save();
    const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
    saveAs(blob, 'split.pdf');
  } catch (error) {
    console.error('Error splitting PDF:', error);
    throw new Error('Failed to split PDF. Please try again.');
  }
};

export const compressPDF = async (file: File): Promise<void> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await PDFDocument.load(arrayBuffer);
    
    // Basic compression by saving with default settings
    const pdfBytes = await pdf.save();
    const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
    saveAs(blob, 'compressed.pdf');
  } catch (error) {
    console.error('Error compressing PDF:', error);
    throw new Error('Failed to compress PDF. Please try again.');
  }
};

export const getPDFPageCount = async (file: File): Promise<number> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await PDFDocument.load(arrayBuffer);
    return pdf.getPageCount();
  } catch (error) {
    console.error('Error getting page count:', error);
    throw new Error('Failed to read PDF. Please try again.');
  }
};

export const pdfToImages = async (file: File): Promise<void> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await PDFDocument.load(arrayBuffer);
    
    // This is a simplified version - in production you'd use pdf.js or similar
    // to actually render pages to images
    const pageCount = pdf.getPageCount();
    console.log(`PDF has ${pageCount} pages. Image conversion requires additional libraries.`);
    
    throw new Error('Image conversion requires additional rendering libraries. This feature is coming soon!');
  } catch (error) {
    console.error('Error converting PDF to images:', error);
    throw error;
  }
};
