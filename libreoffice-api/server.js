const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const archiver = require('archiver');
const http = require('http');
const FormData = require('form-data');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || 'change-this-to-a-secure-key';
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://python-api:3001';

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
      'application/octet-stream',
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  }
});

// Utility: calculate directory size (bytes and file count)
function getDirectoryStats(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      return { bytes: 0, files: 0 };
    }
    let bytes = 0;
    let files = 0;

    const walk = (p) => {
      const entries = fs.readdirSync(p);
      for (const entry of entries) {
        const fullPath = path.join(p, entry);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          walk(fullPath);
        } else {
          bytes += stat.size;
          files += 1;
        }
      }
    };

    walk(dirPath);
    return { bytes, files };
  } catch (e) {
    console.error('Error calculating directory stats for', dirPath, e.message);
    return { bytes: 0, files: 0 };
  }
}

// Health check - simple probe used by Docker and troubleshoot script
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Admin health - aggregate health for Lightsail services
// This is used by the frontend admin dashboard
app.get('/admin/health', async (req, res) => {
  const startedAt = Date.now();

  const nodeApi = {
    status: 'ok',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  };

  let pythonApi = {
    status: 'unknown',
    service: 'python-api',
  };

  try {
    const healthUrl = new URL('/health', PYTHON_API_URL);
    const pythonStart = Date.now();

    await new Promise((resolve) => {
      const req = http.request(
        {
          hostname: healthUrl.hostname,
          port: healthUrl.port || 80,
          path: healthUrl.pathname + healthUrl.search,
          method: 'GET',
          timeout: 5000,
        },
        (resp) => {
          let data = '';
          resp.on('data', (chunk) => {
            data += chunk;
          });
          resp.on('end', () => {
            const duration = Date.now() - pythonStart;
            let parsed;
            try {
              parsed = JSON.parse(data);
            } catch {
              parsed = null;
            }

            pythonApi = {
              status: resp.statusCode === 200 ? 'ok' : 'error',
              service: 'python-api',
              httpStatus: resp.statusCode,
              responseTimeMs: duration,
              details: parsed || undefined,
            };
            resolve();
          });
        }
      );

      req.on('error', (err) => {
        pythonApi = {
          status: 'error',
          service: 'python-api',
          error: err.message,
        };
        resolve();
      });

      req.on('timeout', () => {
        req.destroy();
        pythonApi = {
          status: 'timeout',
          service: 'python-api',
        };
        resolve();
      });

      req.end();
    });
  } catch (err) {
    console.error('Error checking python-api health:', err);
    pythonApi = {
      status: 'error',
      service: 'python-api',
      error: err.message,
    };
  }

  // Resource / disk usage (uploads + outputs)
  const uploadStats = getDirectoryStats(uploadDir);
  const outputStats = getDirectoryStats(outputDir);
  const totalBytes = uploadStats.bytes + outputStats.bytes;

  res.json({
    status: 'ok',
    checkedAt: new Date().toISOString(),
    overallResponseTimeMs: Date.now() - startedAt,
    nodeApi,
    pythonApi,
    storage: {
      uploadDir: {
        path: uploadDir,
        bytes: uploadStats.bytes,
        files: uploadStats.files,
      },
      outputDir: {
        path: outputDir,
        bytes: outputStats.bytes,
        files: outputStats.files,
      },
      totalBytes,
    },
  });
});

// Conversion map
const conversionMap = {
  'docx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'doc-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'xlsx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'xls-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'pptx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'ppt-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'html-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'pdf-to-docx': { outputFormat: 'docx', outputExt: '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fromPdf: true },
  'pdf-to-xlsx': { outputFormat: 'xlsx', outputExt: '.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fromPdf: true },
  'pdf-to-pptx': { outputFormat: 'pptx', outputExt: '.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fromPdf: true },
  'pdf-to-pdfa': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf', pdfa: true },
};

// Run LibreOffice conversion using execFile (no shell escaping issues)
function runLibreOffice(args, jobId) {
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Running: libreoffice ${args.join(' ')}`);
    execFile('libreoffice', args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      console.log(`[${jobId}] stdout: ${stdout || '(empty)'}`);
      
      // Filter out non-fatal warnings
      let filteredStderr = '';
      if (stderr) {
        const lines = stderr.split('\n');
        const importantLines = lines.filter(line => {
          const lower = line.toLowerCase();
          // Ignore Java warnings - they're not fatal
          if (lower.includes('javaldx') || lower.includes('java may not function')) {
            console.log(`[${jobId}] Ignoring Java warning: ${line}`);
            return false;
          }
          // Ignore other common non-fatal warnings
          if (lower.includes('warning:') && (lower.includes('font') || lower.includes('theme'))) {
            return false;
          }
          return true;
        });
        filteredStderr = importantLines.join('\n');
        if (filteredStderr) {
          console.error(`[${jobId}] stderr (filtered): ${filteredStderr}`);
        }
      }
      
      // Only reject if there's an actual error AND it's not just warnings
      if (error) {
        // Check if the error is just from warnings
        const errorMsg = filteredStderr || stdout || error.message;
        const isOnlyWarnings = !filteredStderr && (stderr || '').toLowerCase().includes('javaldx');
        
        if (isOnlyWarnings && error.code === 1) {
          // Exit code 1 with only Java warnings - treat as success
          console.log(`[${jobId}] LibreOffice completed (ignoring Java warnings)`);
          resolve(stdout);
        } else {
          console.error(`[${jobId}] LibreOffice error:`, errorMsg);
          reject(new Error(`LibreOffice failed: ${errorMsg}`));
        }
      } else {
        resolve(stdout);
      }
    });
  });
}

// Run Ghostscript for PDF/A
function runGhostscript(inputPath, outputPath, jobId) {
  const args = [
    '-dPDFA=2', '-dBATCH', '-dNOPAUSE',
    '-sColorConversionStrategy=UseDeviceIndependentColor',
    '-sDEVICE=pdfwrite', '-dPDFACompatibilityPolicy=2',
    `-sOutputFile=${outputPath}`, inputPath
  ];
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Running: gs ${args.join(' ')}`);
    execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
      console.log(`[${jobId}] stdout: ${stdout}`);
      if (stderr) console.log(`[${jobId}] stderr: ${stderr}`);
      if (error) {
        reject(new Error(`Ghostscript failed: ${stderr || error.message}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

// Proxy PDF→Office conversions to Python service
async function proxyToPythonService(filePath, conversionType, jobId) {
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Proxying ${conversionType} to Python service: ${PYTHON_API_URL}`);
    
    const form = new FormData();
    const fileStream = fs.createReadStream(filePath);
    form.append('file', fileStream, {
      filename: path.basename(filePath),
      contentType: 'application/pdf'
    });
    
    const pythonUrl = new URL(`${PYTHON_API_URL}/convert/${conversionType}`);
    const options = {
      method: 'POST',
      headers: form.getHeaders(),
      timeout: 120000
    };
    
    const req = http.request(pythonUrl, options, (res) => {
      console.log(`[${jobId}] Python service response status: ${res.statusCode}`);
      
      if (res.statusCode >= 400) {
        let errorBody = '';
        res.on('data', chunk => errorBody += chunk);
        res.on('end', () => {
          try {
            const error = JSON.parse(errorBody);
            reject(new Error(error.error || `Python service error: ${res.statusCode}`));
          } catch {
            reject(new Error(`Python service error: ${res.statusCode} - ${errorBody}`));
          }
        });
        return;
      }
      
      // Stream the response
      resolve(res);
    });
    
    req.on('error', (error) => {
      console.error(`[${jobId}] Python service request error:`, error);
      reject(new Error(`Failed to connect to Python service: ${error.message}`));
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Python service request timeout'));
    });
    
    form.pipe(req);
  });
}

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
  const inputPathAbs = path.resolve(inputPath); // Use absolute path
  const jobId = path.basename(path.dirname(inputPath));
  const jobOutputDir = path.resolve(path.join(outputDir, jobId)); // Use absolute path
  // Unique user profile per job to prevent lock conflicts
  const userProfile = `/tmp/lo-profile-${jobId}`;
  fs.mkdirSync(jobOutputDir, { recursive: true });
  
  console.log(`[${jobId}] Input: ${inputPathAbs}`);
  console.log(`[${jobId}] Output dir: ${jobOutputDir}`);

  try {
    if (conversion.pdfa) {
      // PDF/A via Ghostscript
      const outputFileName = path.parse(req.file.originalname).name + '_pdfa.pdf';
      const outputPath = path.join(jobOutputDir, outputFileName);
      await runGhostscript(inputPath, outputPath, jobId);

    } else if (conversion.fromPdf && !conversion.multiFile) {
      // PDF → Office: Route to Python service (better quality than LibreOffice)
      console.log(`[${jobId}] Routing PDF→Office conversion to Python service`);
      
      try {
        const pythonResponse = await proxyToPythonService(inputPathAbs, conversionType, jobId);
        
        // Copy response headers
        const originalName = path.parse(req.file.originalname).name;
        const downloadName = originalName + conversion.outputExt;
        
        res.setHeader('Content-Type', conversion.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        res.setHeader('X-Original-Name', downloadName);
        
        // Stream the response from Python service directly to client
        pythonResponse.pipe(res);
        
        // Cleanup after streaming
        pythonResponse.on('end', () => {
          cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
        });
        
        pythonResponse.on('error', (err) => {
          console.error(`[${jobId}] Python service stream error:`, err);
          cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
        });
        
        return; // Exit early, response is being streamed
        
      } catch (error) {
        console.error(`[${jobId}] Python service error:`, error.message);
        throw new Error(`PDF conversion failed: ${error.message}`);
      }
    
    } else if (conversion.fromPdf && conversion.multiFile) {
      // PDF → PNG (multi-file): Use LibreOffice Draw
      const args = [
        '--headless',
        '--norestore',
        '--nolockcheck',
        `-env:UserInstallation=file://${userProfile}`,
        '--infilter=draw_pdf_import',
        '--convert-to', conversion.outputFormat,
        '--outdir', jobOutputDir,
        inputPathAbs
      ];
      await runLibreOffice(args, jobId);
      await new Promise(resolve => setTimeout(resolve, 2000));

    } else {
      // Office → PDF: standard conversion
      const args = [
        '--headless',
        '--norestore',
        '--nolockcheck',
        `-env:UserInstallation=file://${userProfile}`,
        '--convert-to', conversion.outputFormat,
        '--outdir', jobOutputDir,
        inputPathAbs
      ];
      await runLibreOffice(args, jobId);
      
      // Wait a moment for file system to sync
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Find the output file(s) - check after conversion
    let outputFiles = [];
    try {
      outputFiles = fs.readdirSync(jobOutputDir);
      console.log(`[${jobId}] Output directory contents:`, outputFiles);
    } catch (e) {
      console.error(`[${jobId}] Error reading output directory:`, e.message);
    }

    // Also check input directory - LibreOffice sometimes writes there
    const inputDir = path.dirname(inputPathAbs);
    const inputFileName = path.basename(inputPathAbs);
    let inputDirFiles = [];
    try {
      inputDirFiles = fs.readdirSync(inputDir);
      console.log(`[${jobId}] Input directory contents:`, inputDirFiles);
    } catch (e) {
      console.error(`[${jobId}] Error reading input directory:`, e.message);
    }

    // Filter to find files with expected extension
    const expectedExt = conversion.outputExt;
    let outputDirMatches = outputFiles.filter(f => {
      const lower = f.toLowerCase();
      return lower.endsWith(expectedExt.toLowerCase()) && f !== inputFileName;
    });
    let inputDirMatches = inputDirFiles.filter(f => {
      const lower = f.toLowerCase();
      return lower.endsWith(expectedExt.toLowerCase()) && f !== inputFileName;
    });

    // If no exact match, look for any Office document files (LibreOffice might use different extensions)
    if (outputDirMatches.length === 0 && inputDirMatches.length === 0) {
      const officeExts = ['.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.odt', '.ods', '.odp'];
      outputDirMatches = outputFiles.filter(f => {
        const lower = f.toLowerCase();
        return officeExts.some(ext => lower.endsWith(ext)) && f !== inputFileName;
      });
      inputDirMatches = inputDirFiles.filter(f => {
        const lower = f.toLowerCase();
        return officeExts.some(ext => lower.endsWith(ext)) && f !== inputFileName;
      });
      console.log(`[${jobId}] No exact ${expectedExt} match, found office files:`, { outputDirMatches, inputDirMatches });
    }

    console.log(`[${jobId}] Files with extension ${expectedExt} in output dir:`, outputDirMatches);
    console.log(`[${jobId}] Files with extension ${expectedExt} in input dir:`, inputDirMatches);

    if (outputDirMatches.length === 0 && inputDirMatches.length === 0) {
      // Last resort: check if ANY new files were created (except the input file)
      const allNewFiles = [...outputFiles, ...inputDirFiles].filter(f => f !== inputFileName);
      if (allNewFiles.length > 0) {
        console.log(`[${jobId}] Found new files but not with expected extension:`, allNewFiles);
        // Use the first new file found
        if (outputFiles.includes(allNewFiles[0])) {
          outputDirMatches = [allNewFiles[0]];
        } else {
          inputDirMatches = [allNewFiles[0]];
        }
      } else {
        throw new Error(`Conversion produced no output file. Expected ${expectedExt} file. Checked output dir: ${outputFiles.join(', ') || '(empty)'}, input dir: ${inputDirFiles.join(', ') || '(empty)'}`);
      }
    }

    // Move files from input dir to output dir if needed
    if (inputDirMatches.length > 0 && outputDirMatches.length === 0) {
      console.log(`[${jobId}] Moving ${inputDirMatches.length} file(s) from input to output directory`);
      inputDirMatches.forEach(file => {
        const src = path.join(inputDir, file);
        const dest = path.join(jobOutputDir, file);
        try {
          fs.renameSync(src, dest);
          outputDirMatches.push(file);
        } catch (e) {
          console.error(`[${jobId}] Error moving file ${file}:`, e.message);
        }
      });
    }

    // Use files from output directory
    outputFiles = outputDirMatches.length > 0 ? outputDirMatches : outputFiles;

    const originalName = path.parse(req.file.originalname).name;
    const downloadName = originalName + conversion.outputExt;

    // Handle multi-file outputs (e.g., PDF to PNG creates multiple PNG files)
    if (conversion.multiFile) {
      // Filter to only the expected file type (e.g., .png files)
      const expectedExt = conversion.outputFormat === 'png' ? '.png' : conversion.outputExt;
      const matchingFiles = outputFiles.filter(f => f.toLowerCase().endsWith(expectedExt));
      
      if (matchingFiles.length === 0) {
        throw new Error(`No ${expectedExt} files found in output`);
      }

      console.log(`[${jobId}] Creating ZIP with ${matchingFiles.length} files`);

      // Create ZIP archive
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Original-Name', downloadName);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', (err) => {
        console.error(`[${jobId}] Archive error:`, err);
        res.status(500).json({ error: 'Failed to create archive' });
      });

      archive.pipe(res);

      // Add each file to the ZIP
      matchingFiles.forEach((file, index) => {
        const filePath = path.join(jobOutputDir, file);
        const entryName = `${originalName}_page_${index + 1}${expectedExt}`;
        archive.file(filePath, { name: entryName });
      });

      archive.finalize();

      // Cleanup after sending
      archive.on('end', () => {
        cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
      });

    } else {
      // Single file output
      const outputFile = outputFiles[0];
      const outputPath = path.join(jobOutputDir, outputFile);

      // Send file
      res.setHeader('Content-Type', conversion.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Original-Name', downloadName);

      const fileStream = fs.createReadStream(outputPath);
      fileStream.pipe(res);

      // Cleanup after sending
      fileStream.on('end', () => {
        cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
      });
    }

  } catch (error) {
    console.error(`[${jobId}] Conversion error:`, error.message);
    cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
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
  }, 5000);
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
        if (now - stat.mtimeMs > 3600000) {
          fs.rmSync(entryPath, { recursive: true, force: true });
          console.log(`Periodic cleanup: ${entryPath}`);
        }
      });
    } catch (e) {
      console.error('Periodic cleanup error:', e.message);
    }
  });
  // Also clean stale LibreOffice profiles
  try {
    const tmpEntries = fs.readdirSync('/tmp');
    const now = Date.now();
    tmpEntries.filter(e => e.startsWith('lo-profile-')).forEach(entry => {
      const entryPath = path.join('/tmp', entry);
      const stat = fs.statSync(entryPath);
      if (now - stat.mtimeMs > 3600000) {
        fs.rmSync(entryPath, { recursive: true, force: true });
      }
    });
  } catch (e) { /* ignore */ }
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
