const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { PDFDocument } = require('pdf-lib');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const sharp = require('sharp');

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
    // Allow various file types
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'text/html'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'), false);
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
const generateDownloadFilename = (originalName, extension) => {
  const baseName = path.parse(originalName).name;
  return `${baseName}_converted.${extension}`;
};

// JPG to PDF conversion
router.post('/jpg-to-pdf', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const pdfDoc = await PDFDocument.create();
    const filesToCleanup = [];

    for (const file of req.files) {
      try {
        // Convert image to buffer and add to PDF
        const imageBuffer = await fs.readFile(file.path);
        const image = await pdfDoc.embedJpg(imageBuffer);
        
        const page = pdfDoc.addPage();
        const { width, height } = page.getSize();
        const imageSize = image.scale(1);
        
        // Center the image on the page
        const x = (width - imageSize.width) / 2;
        const y = (height - imageSize.height) / 2;
        
        page.drawImage(image, {
          x,
          y,
          width: imageSize.width,
          height: imageSize.height,
        });
        
        filesToCleanup.push(file.path);
      } catch (error) {
        console.error('Error processing image:', error);
        await cleanupFiles(filesToCleanup);
        return res.status(400).json({ error: 'Invalid image file' });
      }
    }

    const pdfBytes = await pdfDoc.save();
    const downloadFilename = generateDownloadFilename(req.files[0].originalname, 'pdf');
    const downloadPath = path.join(__dirname, '../downloads', downloadFilename);
    
    await fs.writeFile(downloadPath, pdfBytes);
    
    // Clean up uploaded files
    await cleanupFiles(filesToCleanup);
    
    res.json({
      success: true,
      message: `Successfully converted ${req.files.length} image(s) to PDF`,
      downloadUrl: `/downloads/${downloadFilename}`,
      filename: downloadFilename
    });

  } catch (error) {
    console.error('JPG to PDF conversion error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// PDF to JPG conversion (simplified version)
router.post('/pdf-to-jpg', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // For now, return a message that this feature requires additional setup
    // In a production environment, you would use pdf2pic or similar library
    await fs.unlink(req.file.path);

    res.json({
      success: false,
      message: 'PDF to JPG conversion requires additional setup. This feature will be available soon.',
      error: 'Feature not yet implemented'
    });

  } catch (error) {
    console.error('PDF to JPG conversion error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Word to PDF conversion (simplified version)
router.post('/word-to-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // For now, return a message that this feature requires additional setup
    await fs.unlink(req.file.path);

    res.json({
      success: false,
      message: 'Word to PDF conversion requires additional setup. This feature will be available soon.',
      error: 'Feature not yet implemented'
    });

  } catch (error) {
    console.error('Word to PDF conversion error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Excel to PDF conversion (simplified version)
router.post('/excel-to-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // For now, return a message that this feature requires additional setup
    await fs.unlink(req.file.path);

    res.json({
      success: false,
      message: 'Excel to PDF conversion requires additional setup. This feature will be available soon.',
      error: 'Feature not yet implemented'
    });

  } catch (error) {
    console.error('Excel to PDF conversion error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// HTML to PDF conversion (simplified version)
router.post('/html-to-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // For now, return a message that this feature requires additional setup
    await fs.unlink(req.file.path);

    res.json({
      success: false,
      message: 'HTML to PDF conversion requires additional setup. This feature will be available soon.',
      error: 'Feature not yet implemented'
    });

  } catch (error) {
    console.error('HTML to PDF conversion error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

module.exports = router;
