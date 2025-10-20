const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { PDFDocument } = require('pdf-lib');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  }
});

// Helper function to clean up files
const cleanupFiles = async (filePaths) => {
  for (const filePath of filePaths) {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.log(`Error deleting file ${filePath}:`, error.message);
    }
  }
};

// Helper function to generate download filename
const generateDownloadFilename = (originalName, suffix = '') => {
  const baseName = path.parse(originalName).name;
  const extension = path.parse(originalName).ext;
  return `${baseName}${suffix}${extension}`;
};

// Merge PDFs
router.post('/merge', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length < 2) {
      return res.status(400).json({ error: 'At least 2 PDF files are required for merging' });
    }

    const mergedPdf = await PDFDocument.create();
    const filesToCleanup = [];

    for (const file of req.files) {
      try {
        const pdfBytes = await fs.readFile(file.path);
        const pdf = await PDFDocument.load(pdfBytes);
        const pageIndices = pdf.getPageIndices();
        
        const copiedPages = await mergedPdf.copyPages(pdf, pageIndices);
        copiedPages.forEach(page => mergedPdf.addPage(page));
        
        filesToCleanup.push(file.path);
      } catch (error) {
        console.error('Error processing PDF:', error);
        await cleanupFiles(filesToCleanup);
        return res.status(400).json({ error: 'Invalid PDF file' });
      }
    }

    const pdfBytes = await mergedPdf.save();
    const downloadFilename = generateDownloadFilename(req.files[0].originalname, '_merged');
    const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
    
    await fs.writeFile(downloadPath, pdfBytes);
    
    // Clean up uploaded files
    await cleanupFiles(filesToCleanup);
    
    res.json({
      success: true,
      message: `Successfully merged ${req.files.length} PDF files`,
      downloadUrl: `/downloads/${downloadFilename}`,
      filename: downloadFilename
    });

  } catch (error) {
    console.error('PDF merge error:', error);
    res.status(500).json({ error: 'Merge failed' });
  }
});

// Split PDF
router.post('/split', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const pdfBytes = await fs.readFile(req.file.path);
    const pdf = await PDFDocument.load(pdfBytes);
    const pageCount = pdf.getPageCount();
    
    const downloadUrls = [];
    
    for (let i = 0; i < pageCount; i++) {
      const newPdf = await PDFDocument.create();
      const [copiedPage] = await newPdf.copyPages(pdf, [i]);
      newPdf.addPage(copiedPage);
      
      const pageBytes = await newPdf.save();
      const filename = generateDownloadFilename(req.file.originalname, `_page_${i + 1}`);
      const downloadPath = path.join(__dirname, '../downloads', filename);
      
      await fs.writeFile(downloadPath, pageBytes);
      downloadUrls.push(`/downloads/${filename}`);
    }

    // Clean up uploaded file
    await fs.unlink(req.file.path);

    res.json({
      success: true,
      message: `Successfully split PDF into ${pageCount} pages`,
      downloadUrls,
      pageCount
    });

  } catch (error) {
    console.error('PDF split error:', error);
    res.status(500).json({ error: 'Split failed' });
  }
});

// Compress PDF
router.post('/compress', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const pdfBytes = await fs.readFile(req.file.path);
    const pdf = await PDFDocument.load(pdfBytes);
    
    // Simple compression by recreating the PDF
    const compressedBytes = await pdf.save({
      useObjectStreams: false,
      addDefaultPage: false,
      objectsPerTick: 50
    });
    
    const downloadFilename = generateDownloadFilename(req.file.originalname, '_compressed');
    const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
    
    await fs.writeFile(downloadPath, compressedBytes);
    
    // Clean up uploaded file
    await fs.unlink(req.file.path);

    const originalSize = pdfBytes.length;
    const compressedSize = compressedBytes.length;
    const compressionRatio = ((originalSize - compressedSize) / originalSize * 100).toFixed(1);

    res.json({
      success: true,
      message: `Successfully compressed PDF (${compressionRatio}% reduction)`,
      downloadUrl: `/downloads/${downloadFilename}`,
      filename: downloadFilename,
      originalSize,
      compressedSize,
      compressionRatio: `${compressionRatio}%`
    });

  } catch (error) {
    console.error('PDF compression error:', error);
    res.status(500).json({ error: 'Compression failed' });
  }
});

// Rotate PDF pages
router.post('/rotate', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { angle = 90 } = req.body;
    const validAngles = [90, 180, 270];
    
    if (!validAngles.includes(parseInt(angle))) {
      return res.status(400).json({ error: 'Invalid rotation angle. Must be 90, 180, or 270 degrees' });
    }

    const pdfBytes = await fs.readFile(req.file.path);
    const pdf = await PDFDocument.load(pdfBytes);
    const pages = pdf.getPages();
    
    pages.forEach(page => {
      page.setRotation(page.getRotation().angle + parseInt(angle));
    });

    const rotatedBytes = await pdf.save();
    const downloadFilename = generateDownloadFilename(req.file.originalname, `_rotated_${angle}`);
    const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
    
    await fs.writeFile(downloadPath, rotatedBytes);
    
    // Clean up uploaded file
    await fs.unlink(req.file.path);

    res.json({
      success: true,
      message: `Successfully rotated PDF pages by ${angle} degrees`,
      downloadUrl: `/downloads/${downloadFilename}`,
      filename: downloadFilename
    });

  } catch (error) {
    console.error('PDF rotation error:', error);
    res.status(500).json({ error: 'Rotation failed' });
  }
});

// Add watermark to PDF
router.post('/watermark', upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'watermark', maxCount: 1 }
]), async (req, res) => {
  try {
    if (!req.files.file || !req.files.watermark) {
      return res.status(400).json({ error: 'Both PDF file and watermark image are required' });
    }

    const { text, opacity = 0.5, position = 'center' } = req.body;

    const pdfBytes = await fs.readFile(req.files.file[0].path);
    const pdf = await PDFDocument.load(pdfBytes);
    
    let watermarkImage;
    if (text) {
      // Text watermark - create a simple text-based watermark
      const watermarkPdf = await PDFDocument.create();
      const page = watermarkPdf.addPage([200, 100]);
      page.drawText(text, {
        x: 50,
        y: 50,
        size: 20,
        opacity: parseFloat(opacity)
      });
      watermarkImage = await pdf.embedPdf(watermarkPdf);
    } else {
      // Image watermark
      const watermarkBytes = await fs.readFile(req.files.watermark[0].path);
      watermarkImage = await pdf.embedPng(watermarkBytes);
    }

    const pages = pdf.getPages();
    pages.forEach(page => {
      const { width, height } = page.getSize();
      const { width: wmWidth, height: wmHeight } = watermarkImage.scale(1);
      
      let x, y;
      switch (position) {
        case 'top-left':
          x = 20;
          y = height - wmHeight - 20;
          break;
        case 'top-right':
          x = width - wmWidth - 20;
          y = height - wmHeight - 20;
          break;
        case 'bottom-left':
          x = 20;
          y = 20;
          break;
        case 'bottom-right':
          x = width - wmWidth - 20;
          y = 20;
          break;
        default: // center
          x = (width - wmWidth) / 2;
          y = (height - wmHeight) / 2;
      }
      
      page.drawImage(watermarkImage, {
        x,
        y,
        width: wmWidth,
        height: wmHeight,
        opacity: parseFloat(opacity)
      });
    });

    const watermarkedBytes = await pdf.save();
    const downloadFilename = generateDownloadFilename(req.files.file[0].originalname, '_watermarked');
    const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
    
    await fs.writeFile(downloadPath, watermarkedBytes);
    
    // Clean up uploaded files
    await cleanupFiles([
      req.files.file[0].path,
      req.files.watermark[0].path
    ]);

    res.json({
      success: true,
      message: 'Successfully added watermark to PDF',
      downloadUrl: `/downloads/${downloadFilename}`,
      filename: downloadFilename
    });

  } catch (error) {
    console.error('PDF watermark error:', error);
    res.status(500).json({ error: 'Watermarking failed' });
  }
});

// Unlock PDF (remove password)
router.post('/unlock', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { password } = req.body;

    const pdfBytes = await fs.readFile(req.file.path);
    
    try {
      const pdf = await PDFDocument.load(pdfBytes, { password });
      
      // Create a new PDF without password protection
      const unlockedBytes = await pdf.save();
      const downloadFilename = generateDownloadFilename(req.file.originalname, '_unlocked');
      const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
      
      await fs.writeFile(downloadPath, unlockedBytes);
      
      // Clean up uploaded file
      await fs.unlink(req.file.path);

      res.json({
        success: true,
        message: 'Successfully removed password protection from PDF',
        downloadUrl: `/downloads/${downloadFilename}`,
        filename: downloadFilename
      });

    } catch (error) {
      if (error.message.includes('password')) {
        return res.status(400).json({ error: 'Incorrect password provided' });
      }
      throw error;
    }

  } catch (error) {
    console.error('PDF unlock error:', error);
    res.status(500).json({ error: 'Unlock failed' });
  }
});

module.exports = router;
