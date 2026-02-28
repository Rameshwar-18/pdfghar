const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || 'change-this-to-a-secure-key';
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// CORS setup
app.use(cors({
  origin: ALLOWED_ORIGINS === '*' ? '*' : ALLOWED_ORIGINS.split(','),
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'x-api-key'],
}));

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' }
});
app.use(limiter);

// API key middleware
const authenticateApiKey = (req, res, next) => {
  if (req.path === '/health') return next();
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== API_KEY) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }
  next();
};
app.use(authenticateApiKey);

// Temp upload directory
const uploadDir = '/tmp/uploads';
const outputDir = '/tmp/outputs';
[uploadDir, outputDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const jobDir = path.join(uploadDir, uuidv4());
    fs.mkdirSync(jobDir, { recursive: true });
    cb(null, jobDir);
  },
  filename: (req, file, cb) => {
    // Sanitize filename
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/html',
      'application/octet-stream', // Some browsers send this
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Conversion map: defines what LibreOffice output format to use
const conversionMap = {
  'docx-to-pdf': { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'doc-to-pdf':  { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'xlsx-to-pdf': { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'xls-to-pdf':  { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'pptx-to-pdf': { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'ppt-to-pdf':  { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'html-to-pdf': { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf' },
  'pdf-to-docx': { outputFormat: 'docx', outputExt: '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  'pdf-to-xlsx': { outputFormat: 'xlsx', outputExt: '.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  'pdf-to-pptx': { outputFormat: 'pptx', outputExt: '.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  'pdf-to-pdfa': { outputFormat: 'pdf', outputExt: '.pdf', mimeType: 'application/pdf', pdfa: true },
};

// Generic conversion endpoint
app.post('/convert/:type', upload.single('file'), async (req, res) => {
  const conversionType = req.params.type;
  const conversion = conversionMap[conversionType];

  if (!conversion) {
    return res.status(400).json({ error: `Unknown conversion type: ${conversionType}` });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const inputPath = req.file.path;
  const jobId = path.basename(path.dirname(inputPath));
  const jobOutputDir = path.join(outputDir, jobId);
  fs.mkdirSync(jobOutputDir, { recursive: true });

  try {
    let command;

    if (conversion.pdfa) {
      // PDF/A conversion using Ghostscript
      const outputFileName = path.parse(req.file.originalname).name + '_pdfa.pdf';
      const outputPath = path.join(jobOutputDir, outputFileName);
      command = `gs -dPDFA=2 -dBATCH -dNOPAUSE -sColorConversionStrategy=UseDeviceIndependentColor -sDEVICE=pdfwrite -dPDFACompatibilityPolicy=2 -sOutputFile="${outputPath}" "${inputPath}"`;
    } else {
      // LibreOffice headless conversion
      command = `libreoffice --headless --convert-to ${conversion.outputFormat} --outdir "${jobOutputDir}" "${inputPath}"`;
    }

    console.log(`[${jobId}] Running: ${command}`);

    await new Promise((resolve, reject) => {
      exec(command, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) {
          console.error(`[${jobId}] Error:`, stderr);
          reject(new Error(`Conversion failed: ${stderr || error.message}`));
        } else {
          console.log(`[${jobId}] Output:`, stdout);
          resolve(stdout);
        }
      });
    });

    // Find the output file
    const outputFiles = fs.readdirSync(jobOutputDir);
    if (outputFiles.length === 0) {
      throw new Error('Conversion produced no output file');
    }

    const outputFile = outputFiles[0];
    const outputPath = path.join(jobOutputDir, outputFile);
    const originalName = path.parse(req.file.originalname).name;
    const downloadName = originalName + conversion.outputExt;

    // Send file
    res.setHeader('Content-Type', conversion.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('X-Original-Name', downloadName);

    const fileStream = fs.createReadStream(outputPath);
    fileStream.pipe(res);

    // Cleanup after sending
    fileStream.on('end', () => {
      cleanup(path.dirname(inputPath), jobOutputDir);
    });

  } catch (error) {
    console.error(`[${jobId}] Conversion error:`, error.message);
    cleanup(path.dirname(inputPath), jobOutputDir);
    res.status(500).json({ error: error.message || 'Conversion failed' });
  }
});

// Cleanup temp files
function cleanup(...dirs) {
  setTimeout(() => {
    dirs.forEach(dir => {
      try {
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
          console.log(`Cleaned up: ${dir}`);
        }
      } catch (e) {
        console.error(`Cleanup error for ${dir}:`, e.message);
      }
    });
  }, 5000); // 5 second delay to ensure file is fully sent
}

// Periodic cleanup of old temp files (every 30 minutes)
setInterval(() => {
  [uploadDir, outputDir].forEach(baseDir => {
    try {
      if (!fs.existsSync(baseDir)) return;
      const entries = fs.readdirSync(baseDir);
      const now = Date.now();
      entries.forEach(entry => {
        const entryPath = path.join(baseDir, entry);
        const stat = fs.statSync(entryPath);
        // Delete anything older than 1 hour
        if (now - stat.mtimeMs > 3600000) {
          fs.rmSync(entryPath, { recursive: true, force: true });
          console.log(`Periodic cleanup: ${entryPath}`);
        }
      });
    } catch (e) {
      console.error('Periodic cleanup error:', e.message);
    }
  });
}, 30 * 60 * 1000);

// Error handling
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File too large. Maximum size is 50MB.' });
    }
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`LibreOffice API running on port ${PORT}`);
  console.log(`Allowed origins: ${ALLOWED_ORIGINS}`);
});

