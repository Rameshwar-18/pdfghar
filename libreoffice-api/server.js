const express = require('express');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const multer = require('multer');
const cors = require('cors');
const childProcess = require('node:child_process');
// Document parsers must not inherit API, database or queue credentials.
function execFile(command, args, options, callback) {
  const { PATH, HOME, LANG, LC_ALL, TMPDIR, SystemRoot } = process.env;
  return childProcess.execFile(command, args, {
    ...options, env: { PATH, HOME, LANG, LC_ALL, TMPDIR, SystemRoot }
  }, callback);
}
const path = require('path');
const fs = require('fs');
const { pipeline } = require('node:stream/promises');
const { randomUUID: uuidv4 } = require('node:crypto');
const rateLimit = require('express-rate-limit');
const archiver = require('archiver');
const http = require('http');
const FormData = require('form-data');
const { createClient } = require('@supabase/supabase-js');
const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');

const app = express();
app.disable('x-powered-by');
// Compose exposes only Nginx. Standalone HTTP must not trust a caller's forwarded IP.
if (process.env.TRUST_NGINX === 'true') app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
// The legacy API_KEY was distributed in static bundles. It is never accepted.
const serverKey = process.env.SERVER_API_KEY || '';
if (serverKey && (Buffer.byteLength(serverKey) < 32 || serverKey === process.env.API_KEY)) {
  throw new Error('Use a fresh random SERVER_API_KEY of at least 32 bytes or leave it unset');
}
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || 'https://pdfghar.in,https://www.pdfghar.in';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://python-api:3001';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const REDIS_URL = process.env.REDIS_URL;
const QUEUE_CONCURRENCY = Number(process.env.QUEUE_CONCURRENCY || 2);
if (!Number.isSafeInteger(QUEUE_CONCURRENCY) || QUEUE_CONCURRENCY < 1) {
  throw new Error('QUEUE_CONCURRENCY must be a positive integer');
}
const GLOBAL_RATE_LIMIT_MAX = Number(process.env.GLOBAL_RATE_LIMIT_MAX || 500);
const HEAVY_RATE_LIMIT_MAX = Number(process.env.HEAVY_RATE_LIMIT_MAX || 80);

if (![GLOBAL_RATE_LIMIT_MAX, HEAVY_RATE_LIMIT_MAX].every(n => Number.isSafeInteger(n) && n > 0)) {
  throw new Error('Rate limits must be positive integers');
}

// The same worker functions serve both BullMQ and standalone installations.
let conversionQueue = null;
let queueConnection = null;
let conversionQueueEvents = null;
let conversionWorker = null;
let activeJobs = 0;
const waitingJobs = [];

async function processJob(data) {
  activeJobs++;
  try {
    await fs.promises.mkdir(data.jobOutputDir, { recursive: true });
    if (data.kind === 'convert') return await runConvertJob(data);
    if (data.kind === 'compress') return await runCompressJob(data);
    if (data.kind === 'split') return await runSplitJob(data);
    throw new Error(`Unknown job kind: ${data.kind}`);
  } catch (error) {
    // Preserve expected document errors when crossing the Redis job boundary.
    if ([400, 413, 422].includes(error.status)) {
      return { error: error.message, status: error.status };
    }
    throw error;
  } finally {
    activeJobs--;
    waitingJobs.shift()?.();
  }
}

async function submitJob(data) {
  if (conversionQueue) {
    if (queueConnection.status !== 'ready') throw new Error('Conversion queue unavailable');
    // A fast job can finish before waitUntilFinished subscribes.
    const retention = { age: 60, count: 100 };
    const job = await conversionQueue.add(data.kind, data, { removeOnComplete: retention, removeOnFail: retention });
    try {
      return await job.waitUntilFinished(conversionQueueEvents, 10 * 60 * 1000);
    } finally {
      // Retention is a fallback if the server exits before acknowledging the result.
      job.remove().catch(error => console.warn('[queue] cleanup:', error.message));
    }
  }

  // Without Redis, limit external processes too. Reserve the slot for the
  // oldest waiting request before considering new arrivals.
  return new Promise((resolve, reject) => {
    const start = () => processJob(data).then(resolve, reject);
    if (activeJobs < QUEUE_CONCURRENCY) start();
    else waitingJobs.push(start);
  });
}

function getRedisConnection() {
  if (!REDIS_URL) return null;
  try {
    const redis = new IORedis(REDIS_URL, {
      ...(process.env.REDIS_PASSWORD ? { password: process.env.REDIS_PASSWORD } : {}),
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    return redis;
  } catch (e) {
    console.error('Failed to init Redis client:', e.message);
    return null;
  }
}

function initQueueIfConfigured() {
  if (!REDIS_URL) return;
  const redis = getRedisConnection();
  if (!redis) return;

  const connection = redis;
  queueConnection = redis;
  conversionQueue = new Queue('pdf-ghar-conversions', { connection });
  conversionQueueEvents = new QueueEvents('pdf-ghar-conversions', { connection });

  // Queue worker concurrency is configurable for faster throughput.
  conversionWorker = new Worker(
    'pdf-ghar-conversions',
    job => processJob(job.data),
    { connection, concurrency: QUEUE_CONCURRENCY }
  );

  for (const component of [redis, conversionQueue, conversionQueueEvents, conversionWorker]) {
    component.on('error', error => console.error('[queue]', error.message));
  }
  conversionWorker.on('failed', (job, err) => {
    console.error(`[queue] job failed ${job?.id}:`, err?.message || err);
  });

  console.log(`Redis queue enabled: conversions will run with concurrency=${QUEUE_CONCURRENCY}`);
}

let supabase = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
      global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(5000) }) }
    });
    console.log('Supabase client initialized for job logging');
  } catch (e) {
    console.error('Failed to initialize Supabase client:', e.message);
    supabase = null;
  }
} else {
  console.warn('Supabase URL or service role key not set; conversion jobs will not be logged to Supabase');
}

const parsedAllowedOrigins = ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean);
for (const origin of parsedAllowedOrigins) {
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Use exact HTTPS origins or explicit loopback origins for development');
  }
}
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.vary('Origin');
  if (req.get('Origin') !== undefined && !parsedAllowedOrigins.includes(req.get('Origin'))) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  next();
});

app.use(cors({
  origin: parsedAllowedOrigins,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Conversion-Ticket', 'Authorization'],
  exposedHeaders: ['X-Original-Name', 'X-Original-Size', 'X-Compressed-Size', 'X-Savings-Percent', 'Content-Disposition'],
}));

// Global rate limiting (lighter): applies to all API traffic
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: GLOBAL_RATE_LIMIT_MAX,
  // Do not rate-limit CORS preflight or health checks (admin polls these frequently)
  skip: (req) => req.method === 'OPTIONS' || req.path === '/health',
  message: { error: 'Too many requests, please try again later.' }
});
app.use(globalLimiter);

// Heavy-operation limiter (stricter): conversion/compression/split routes only
const heavyOpsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: HEAVY_RATE_LIMIT_MAX,
  skip: (req) => req.method === 'OPTIONS',
  message: { error: 'Too many conversion requests, please try again later.' }
});
app.use(['/convert', '/compress-pdf', '/split-pdf'], heavyOpsLimiter);

// Conversion tools are anonymous. Origin limits browser access, not automated clients.
// Bound the in-memory grants for this single Node process and limit issuance separately.
const tickets = new Map();
const ticketLifetime = 120000;
function pruneTickets() {
  const now = Date.now();
  for (const [id, ticket] of tickets) {
    if (ticket.expires <= now) tickets.delete(id);
  }
}
setInterval(pruneTickets, 30000).unref();

app.post('/conversion-ticket', rateLimit({
  windowMs: 15 * 60 * 1000, max: HEAVY_RATE_LIMIT_MAX,
  message: { error: 'Too many conversion requests, please try again later.' }
}), express.json({ limit: '1kb', inflate: false }), (req, res) => {
  const origin = req.get('Origin');
  if (!origin) return res.status(403).json({ error: 'Site origin required' });
  const route = req.body?.route;
  if (typeof route !== 'string' || !(['compress-pdf', 'split-pdf'].includes(route) ||
      (route.startsWith('convert/') && Object.hasOwn(conversionMap, route.slice(8))))) {
    return res.status(400).json({ error: 'Unknown conversion route' });
  }
  if (tickets.size >= 4096) {
    pruneTickets();
    if (tickets.size >= 4096) return res.status(503).json({ error: 'Server busy. Try again shortly.' });
  }
  const ticket = randomBytes(32).toString('hex');
  tickets.set(ticket, { origin, ip: req.ip, path: '/' + route, expires: Date.now() + ticketLifetime });
  res.json({ ticket });
});

function authorizeConversion(req, res, next) {
  const origin = req.get('Origin');
  const supplied = req.get('x-api-key');
  // Optional non-browser integrations use an independent, server-only credential.
  if (!origin && serverKey && supplied && Buffer.byteLength(supplied) === Buffer.byteLength(serverKey)
      && timingSafeEqual(Buffer.from(supplied), Buffer.from(serverKey))) return next();
  const id = req.get('X-Conversion-Ticket');
  const grant = tickets.get(id);
  if (!grant || supplied || grant.origin !== origin || grant.ip !== req.ip ||
      grant.path !== req.path || grant.expires <= Date.now()) {
    return res.status(401).json({ error: 'Missing or expired conversion ticket. Please try again.' });
  }
  // Synchronous check and consumption before Multer writes even one byte.
  tickets.delete(id);
  next();
}

// Temp upload directory
const temp = process.env.PDFGHAR_TEMP_DIR || '/tmp';
const uploadDir = path.join(temp, 'uploads');
const outputDir = path.join(temp, 'outputs');
[uploadDir, outputDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

initQueueIfConfigured();

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const jobDir = path.join(uploadDir, uuidv4());
    req.uploadDirectory = jobDir;
    fs.mkdir(jobDir, { recursive: true }, error => cb(error, jobDir));
  },
  filename: (req, file, cb) => {
    // Bound the basename so output suffixes fit the filesystem and headers.
    const parsed = path.parse(file.originalname);
    const base = parsed.name.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 150).trim() || 'document';
    const safeName = base + parsed.ext.replace(/[^a-zA-Z0-9.]/g, '_').slice(0, 12);
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 3, fieldNameSize: 64, fieldSize: 256 * 1024, parts: 4, fieldNestingDepth: 0 },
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
      cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
    }
  }
});

// Utility: calculate directory size (bytes and file count)
async function getDirectoryStats(dirPath) {
  try {
    let bytes = 0;
    let files = 0;
    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        const child = await getDirectoryStats(fullPath);
        bytes += child.bytes;
        files += child.files;
      } else if (entry.isFile()) {
        // A completed download can disappear while the dashboard is polling.
        const stat = await fs.promises.stat(fullPath).catch(() => null);
        if (stat) { bytes += stat.size; files++; }
      }
    }
    return { bytes, files };
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Error calculating directory stats for', dirPath, e.message);
    return { bytes: 0, files: 0 };
  }
}

// Supabase logging helpers (use existing public.file_processing_jobs table)
async function logJobStart(conversionType, req, jobId) {
  if (!supabase) return null;
  try {
    const inputFiles = [{
      name: req.file?.originalname || null,
      size: req.file.size,
      mimeType: req.file?.mimetype || null,
    }];

    const parameters = {
      conversionType,
      jobId,
    };

    const { data, error } = await supabase
      .from('file_processing_jobs')
      .insert({
        job_type: conversionType,
        status: 'processing',
        input_files: inputFiles,
        parameters,
      })
      .select('id')
      .single();

    if (error) throw error;
    return data.id;
  } catch (e) {
    console.error(`[${jobId}] Failed to log job start to Supabase:`, e.message);
    return null;
  }
}

async function logJobComplete(dbJobId, status, jobId, outputFiles, errorMessage) {
  if (!supabase || !dbJobId) return;
  try {
    const now = new Date().toISOString();
    const patch = {
      status,
      updated_at: now,
    };

    if (Array.isArray(outputFiles)) {
      patch.output_files = outputFiles.map(({ name, size, mimeType }) => ({ name, size, mimeType }));
    }
    if (errorMessage) {
      patch.error_message = errorMessage;
    }

    const { error } = await supabase
      .from('file_processing_jobs')
      .update(patch)
      .eq('id', dbJobId);

    if (error) throw error;
  } catch (e) {
    console.error(`[${jobId}] Failed to log job completion to Supabase:`, e.message);
  }
}

// Health check - simple probe used by Docker and troubleshoot script
app.get('/health', (req, res) => {
  const ready = !REDIS_URL || queueConnection?.status === 'ready';
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'degraded',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Admin health - aggregate health for Lightsail services
// This is used by the frontend admin dashboard
app.get('/admin/health', async (req, res) => {
  // Only a verified Supabase admin session can access private metrics.
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Admin sign-in required' });
  if (!supabase) return res.status(503).json({ error: 'Server-side Supabase is not configured' });
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || data.user?.app_metadata?.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access required' });
    }
  } catch {
    return res.status(503).json({ error: 'Could not verify administrator access' });
  }
  const startedAt = Date.now();

  const nodeApi = {
    status: 'ok',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    activeJobs,
    concurrency: QUEUE_CONCURRENCY,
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
  const [uploadStats, outputStats] = await Promise.all([
    getDirectoryStats(uploadDir), getDirectoryStats(outputDir),
  ]);
  const totalBytes = uploadStats.bytes + outputStats.bytes;

  res.json({
    status: pythonApi.status === 'ok' && (!queueConnection || queueConnection.status === 'ready') ? 'ok' : 'degraded',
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
        res.on('error', reject);
        let errorBody = '';
        res.on('data', chunk => errorBody += chunk);
        res.on('end', () => {
          try {
            const error = JSON.parse(errorBody);
            reject(Object.assign(new Error(error.error || 'PDF conversion failed'), { status: res.statusCode }));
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
    
    form.on('error', error => req.destroy(error));
    form.pipe(req);
  });
}

async function runConvertJob(data) {
  const { conversionType, conversion, inputPathAbs, jobId, jobOutputDir, originalName, userProfile } = data;
  const downloadName = originalName + conversion.outputExt;
  let outputPath = path.join(jobOutputDir, downloadName);

  if (conversion.pdfa) {
    await runGhostscript(inputPathAbs, outputPath, jobId);
  } else if (conversion.fromPdf) {
    const response = await proxyToPythonService(inputPathAbs, conversionType, jobId);
    await pipeline(response, fs.createWriteStream(outputPath));
  } else {
    // The isolated profile keeps parallel documents independent. execFile
    // completes after LibreOffice closes its output, so no fixed delay is needed.
    await runLibreOffice([
      '--headless', '--norestore', '--nolockcheck',
      `-env:UserInstallation=file://${userProfile}`,
      '--convert-to', conversion.outputFormat,
      '--outdir', jobOutputDir, inputPathAbs,
    ], jobId);
    const files = await fs.promises.readdir(jobOutputDir);
    const match = files.find(file => file.toLowerCase().endsWith(conversion.outputExt));
    if (!match) throw new Error(`Conversion produced no ${conversion.outputExt} file`);
    outputPath = path.join(jobOutputDir, match);
  }

  const { size } = await fs.promises.stat(outputPath);
  if (!size) throw new Error('Conversion produced an empty file');
  return {
    outputPath, downloadName, contentType: conversion.mimeType,
    outputMeta: [{ name: downloadName, path: outputPath, size, mimeType: conversion.mimeType }],
  };
}

async function runCompressJob(data) {
  const { inputPathAbs, jobOutputDir, originalName, level } = data;
  const outputFileName = originalName + '_compressed.pdf';
  const outputPath = path.join(jobOutputDir, outputFileName);

  const settingsMap = { extreme: '/screen', recommended: '/ebook', less: '/printer' };
  const pdfSettings = settingsMap[level] || '/ebook';

  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=${pdfSettings}`,
    '-dNOPAUSE', '-dBATCH',
    '-dCompressFonts=true',
    '-dSubsetFonts=true',
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    '-dMonoImageDownsampleType=/Bicubic',
    `-sOutputFile=${outputPath}`,
    inputPathAbs,
  ];

  await new Promise((resolve, reject) => {
    execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
      if (error) reject(new Error(`Compression failed: ${stderr || error.message}`));
      else resolve(stdout);
    });
  });

  const [{ size: originalSize }, { size: generatedSize }] = await Promise.all([
    fs.promises.stat(inputPathAbs), fs.promises.stat(outputPath),
  ]);
  if (!generatedSize) throw new Error('Compression produced an empty file');
  const compressedSize = Math.min(originalSize, generatedSize);
  const savings = Math.round((1 - compressedSize / originalSize) * 100);
  return {
    outputPath: generatedSize < originalSize ? outputPath : inputPathAbs,
    downloadName: outputFileName, contentType: 'application/pdf',
    originalSize, compressedSize, savings,
    outputMeta: [{ name: outputFileName, path: outputPath, size: compressedSize }],
  };
}

async function runSplitJob(data) {
  const { inputPathAbs, jobOutputDir, originalName, ranges, mergeRanges } = data;
  const files = [];

  async function split(options, filename) {
    const args = [
      '-sDEVICE=pdfwrite', '-dNOPAUSE', '-dBATCH', ...options,
      `-sOutputFile=${path.join(jobOutputDir, filename)}`, inputPathAbs,
    ];
    await new Promise((resolve, reject) => {
      execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) reject(new Error(`Split failed: ${stderr || error.message}`));
        else resolve();
      });
    });
  }

  if (mergeRanges) {
    const pageList = ranges.map(r => `${r.from}-${r.to}`).join(',');
    await split([`-sPageList=${pageList}`], 'merged.pdf');
    files.push({ file: 'merged.pdf', name: `${originalName}_split.pdf` });
  } else {
    // "Extract all pages" can use one Ghostscript process for the whole PDF.
    const allPages = ranges.length > 1 && ranges.every((r, i) => r.from === i + 1 && r.to === i + 1);
    if (allPages) {
      await split([`-dLastPage=${ranges.length}`], 'part-%d.pdf');
    }
    const names = new Map();
    for (const [index, { from, to }] of ranges.entries()) {
      const file = `part-${index + 1}.pdf`;
      if (!allPages) await split([`-dFirstPage=${from}`, `-dLastPage=${to}`], file);
      const base = `${originalName}_pages_${from}-${to}`;
      const count = (names.get(base) || 0) + 1;
      names.set(base, count);
      files.push({ file, name: count === 1 ? base + '.pdf' : `${base}_${count}.pdf` });
    }
  }

  const produced = new Set(await fs.promises.readdir(jobOutputDir));
  if (files.some(({ file }) => !produced.has(file))) throw new Error('Split produced incomplete output');
  const outputMeta = files.map(({ name }) => ({ name }));
  if (files.length === 1) {
    return {
      outputPath: path.join(jobOutputDir, files[0].file), downloadName: files[0].name,
      contentType: 'application/pdf', outputMeta,
    };
  }
  return { files, downloadName: `${originalName}_split.zip`, contentType: 'application/zip', outputMeta };
}

async function sendJob(req, res, options) {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const inputPathAbs = path.resolve(req.file.path);
  const inputDir = path.dirname(inputPathAbs);
  const jobId = path.basename(inputDir);
  const jobOutputDir = path.join(outputDir, jobId);
  const userProfile = path.join(temp, `lo-profile-${jobId}`);
  const originalName = path.parse(req.file.filename).name;
  const expectsPdf = options.kind !== 'convert' || options.conversion.fromPdf || options.conversion.pdfa;
  const extension = path.extname(req.file.filename).toLowerCase();
  const expected = expectsPdf ? '.pdf' : '.' + options.conversionType.split('-')[0];
  if (!req.file.size || (extension !== expected && !(expected === '.html' && extension === '.htm'))) {
    cleanup(inputDir);
    return res.status(400).json({ error: 'Upload a non-empty file in the required format.' });
  }

  // Keep optional database requests off the conversion and download path.
  const dbJobId = logJobStart(options.conversionType, req, jobId);
  const logResult = (status, files, message) =>
    dbJobId.then(id => logJobComplete(id, status, jobId, files, message));

  try {
    const result = await submitJob({
      ...options, jobId, jobOutputDir, userProfile, inputPathAbs, originalName,
    });
    if (res.destroyed) throw new Error('Client disconnected');
    if (result.error) {
      logResult('failed', null, result.error);
      return res.status(result.status).json({ error: result.error });
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.downloadName}"`);
    res.setHeader('X-Original-Name', result.downloadName);
    if (options.kind === 'compress') {
      res.setHeader('X-Original-Size', String(result.originalSize));
      res.setHeader('X-Compressed-Size', String(result.compressedSize));
      res.setHeader('X-Savings-Percent', String(result.savings));
    }

    if (result.files) {
      // The PDFs are already compressed. Store them without another deflate pass.
      const archive = archiver('zip', { store: true, statConcurrency: 1 });
      archive.on('warning', error => archive.destroy(error));
      const sent = pipeline(archive, res);
      for (const { file, name } of result.files) {
        archive.file(path.join(jobOutputDir, file), { name });
      }
      await Promise.all([sent, archive.finalize()]);
    } else {
      await pipeline(fs.createReadStream(result.outputPath), res);
    }
    logResult('completed', result.outputMeta, null);
  } catch (error) {
    console.error(`[${jobId}] ${options.conversionType} failed:`, error.message);
    logResult('failed', null, 'Conversion failed');
    if (!res.headersSent && !res.destroyed) {
      if (error.message === 'Conversion queue unavailable') {
        return res.status(503).json({ error: 'Conversion queue unavailable. Please try again shortly.' });
      }
      res.status(500).json({ error: 'Conversion failed. Check your document and try again.' });
    }
  } finally {
    cleanup(inputDir, jobOutputDir, userProfile);
  }
}

app.post('/compress-pdf', authorizeConversion, upload.single('file'), (req, res) => {
  const level = req.body?.level || req.query.level || 'recommended';
  if (!['extreme', 'recommended', 'less'].includes(level)) {
    if (req.file) cleanup(path.dirname(req.file.path));
    return res.status(400).json({ error: 'Invalid compression level' });
  }
  return sendJob(req, res, { kind: 'compress', conversionType: 'compress-pdf', level });
});

app.post('/split-pdf', authorizeConversion, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  let ranges;
  try {
    ranges = JSON.parse(req.body.ranges || '[]');
  } catch {
    ranges = null;
  }
  if (!Array.isArray(ranges) || !ranges.length || ranges.length > 5000 || !ranges.every(r =>
    Number.isSafeInteger(r?.from) && Number.isSafeInteger(r?.to) && r.from >= 1 && r.to >= r.from && r.to <= 2147483647
  )) {
    cleanup(path.dirname(req.file.path));
    return res.status(400).json({ error: 'Expected valid page ranges' });
  }
  return sendJob(req, res, {
    kind: 'split', conversionType: 'split-pdf', ranges, mergeRanges: req.body.mergeRanges === 'true',
  });
});

app.post('/convert/:type', authorizeConversion, upload.single('file'), (req, res) => {
  const conversionType = req.params.type;
  if (!Object.hasOwn(conversionMap, conversionType)) {
    if (req.file) cleanup(path.dirname(req.file.path));
    return res.status(400).json({ error: `Unknown conversion type: ${conversionType}` });
  }
  return sendJob(req, res, { kind: 'convert', conversionType, conversion: conversionMap[conversionType] });
});

// File pipelines have finished or closed by this point. Don't block other requests
// while deleting potentially large output directories and LibreOffice profiles.
function cleanup(...dirs) {
  for (const dir of dirs) {
    fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 2 })
      .catch(error => console.error(`Cleanup error for ${dir}:`, error.message));
  }
}

async function cleanStale(base, prefix = '') {
  const cutoff = Date.now() - 3600000;
  const entries = await fs.promises.readdir(base, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith(prefix)) continue;
    const dir = path.join(base, entry.name);
    try {
      if ((await fs.promises.stat(dir)).mtimeMs < cutoff) {
        await fs.promises.rm(dir, { recursive: true, force: true });
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Periodic cleanup error:', error.message);
    }
  }
}

setInterval(() => {
  Promise.all([cleanStale(uploadDir), cleanStale(outputDir), cleanStale(temp, 'lo-profile-')])
    .catch(error => console.error('Periodic cleanup error:', error.message));
}, 30 * 60 * 1000).unref();

// Error handling
app.use((err, req, res, next) => {
  if (req.uploadDirectory) cleanup(req.uploadDirectory);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  if (err.type === 'entity.parse.failed' || err.type === 'encoding.unsupported' || err.type === 'charset.unsupported') {
    return res.status(400).json({ error: 'Invalid request format' });
  }
  if (res.headersSent) return next(err);
  // Multipart parser errors can occur before Multer creates req.file.
  if (/^(Malformed part header|Unexpected end of (form|file)|Multipart: Boundary not found)$/.test(err.message)) {
    return res.status(400).json({ error: 'Incomplete upload. Select the file and try again.' });
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File too large. Maximum size is 25MB.' });
    }
    return res.status(400).json({ error: 'Unsupported file type or invalid upload fields.' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
if (require.main === module) app.listen(PORT, '0.0.0.0', () => {
  console.log(`LibreOffice API running on port ${PORT}`);
  console.log(`Allowed origins: ${ALLOWED_ORIGINS}`);
});
