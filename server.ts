import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';

interface FirebaseConfigFile {
  projectId: string;
}

interface AuthedUser {
  uid: string;
  email: string;
}

interface AuthedRequest extends Request {
  firebaseUser?: AuthedUser;
}

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const UPLOAD_ROOT = path.resolve(ROOT_DIR, 'data', 'uploads');
const TMP_DIR = path.resolve(UPLOAD_ROOT, 'tmp');
const APK_DIR = path.resolve(UPLOAD_ROOT, 'apks');
const ICON_DIR = path.resolve(UPLOAD_ROOT, 'icons');

for (const dir of [TMP_DIR, APK_DIR, ICON_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function loadProjectId(): string {
  const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseConfigFile;
  if (!parsed.projectId || typeof parsed.projectId !== 'string') {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return parsed.projectId;
}

const FIREBASE_PROJECT_ID = loadProjectId();
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ICON_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

const uploadRateMap = new Map<string, number[]>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_UPLOADS = 30;

function checkUploadRateLimit(uid: string): boolean {
  const now = Date.now();
  const recent = (uploadRateMap.get(uid) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_UPLOADS) {
    uploadRateMap.set(uid, recent);
    return false;
  }
  recent.push(now);
  uploadRateMap.set(uid, recent);
  return true;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = payload.email_verified === true;
    if (!uid || !email || !emailVerified) {
      res.status(403).json({ error: 'Verified account required.' });
      return;
    }
    req.firebaseUser = { uid, email };
    next();
  } catch {
    res.status(401).json({ error: 'Session token expired or invalid. Please sign in again.' });
  }
}

function safeRemove(filePath: string | undefined): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeApkFileName(rawName: string): string {
  const base = path.basename(rawName || 'app.apk').replace(/[^a-zA-Z0-9._-]/g, '_');
  const trimmed = base.slice(0, 140) || 'app';
  return trimmed.toLowerCase().endsWith('.apk') ? trimmed : `${trimmed}.apk`;
}

function readMagicBytes(filePath: string, length: number): Buffer {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(length);
    const bytesRead = fs.readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function detectImageExt(header: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (
    header.length >= 4 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47
  ) {
    return 'png';
  }
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'jpg';
  }
  if (
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function isZipHeader(header: Buffer): boolean {
  if (header.length < 4) return false;
  return (
    header[0] === 0x50 &&
    header[1] === 0x4b &&
    ((header[2] === 0x03 && header[3] === 0x04) || (header[2] === 0x05 && header[3] === 0x06))
  );
}

// CRC32 helper for generating minimal valid ZIP-format sample demo APK packages
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildMiniZip(files: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.from(file.content, 'utf8');
    const sum = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

const SAMPLE_APKS: Record<string, { name: string; packageName: string; fileName: string; version: string }> = {
  'pulse-notes': {
    name: 'Pulse Notes',
    packageName: 'com.emmanueltech.pulsenotes',
    fileName: 'PulseNotes-2.1.0-demo.apk',
    version: '2.1.0',
  },
  'harbor-quest': {
    name: 'Harbor Quest',
    packageName: 'com.emmanueltech.harborquest',
    fileName: 'HarborQuest-1.4.2-demo.apk',
    version: '1.4.2',
  },
  'prism-audio': {
    name: 'Prism Audio Studio',
    packageName: 'com.emmanueltech.prismaudio',
    fileName: 'PrismAudio-3.0.1-demo.apk',
    version: '3.0.1',
  },
  'quick-scan': {
    name: 'QuickScan Tools',
    packageName: 'com.emmanueltech.quickscan',
    fileName: 'QuickScan-1.8.0-demo.apk',
    version: '1.8.0',
  },
};

const apkUpload = multer({
  dest: TMP_DIR,
  limits: { fileSize: 80 * 1024 * 1024, files: 1 },
});

const iconUpload = multer({
  dest: TMP_DIR,
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
});

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/uploads/apk', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseUser?.uid;
    if (!uid || !checkUploadRateLimit(uid)) {
      res.status(429).json({ error: 'Too many uploads. Please wait a few minutes and try again.' });
      return;
    }
    apkUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error && err.message.includes('File too large')
          ? 'APK file exceeds the 80 MB upload limit. You can paste a direct HTTPS download link instead.'
          : 'Failed to receive APK upload.';
        res.status(400).json({ error: message });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No APK file attached.' });
        return;
      }
      try {
        if (!file.originalname.toLowerCase().endsWith('.apk')) {
          safeRemove(file.path);
          res.status(400).json({ error: 'Only .apk files are accepted.' });
          return;
        }
        const header = readMagicBytes(file.path, 4);
        if (!isZipHeader(header)) {
          safeRemove(file.path);
          res.status(400).json({ error: 'The uploaded file is not a valid Android APK archive.' });
          return;
        }
        const id = crypto.randomUUID();
        const destPath = path.resolve(APK_DIR, `${id}.apk`);
        if (!destPath.startsWith(APK_DIR + path.sep)) {
          safeRemove(file.path);
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        fs.renameSync(file.path, destPath);
        const safeName = sanitizeApkFileName(file.originalname);
        res.status(201).json({
          url: `/api/apks/${id}`,
          fileName: safeName,
          sizeBytes: file.size,
          sizeLabel: formatFileSize(file.size),
        });
      } catch {
        safeRemove(file.path);
        res.status(500).json({ error: 'Could not store uploaded APK.' });
      }
    });
  });

  app.post('/api/uploads/icon', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseUser?.uid;
    if (!uid || !checkUploadRateLimit(uid)) {
      res.status(429).json({ error: 'Too many uploads. Please wait a few minutes and try again.' });
      return;
    }
    iconUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error && err.message.includes('File too large')
          ? 'Image exceeds the 4 MB limit.'
          : 'Failed to receive image upload.';
        res.status(400).json({ error: message });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file attached.' });
        return;
      }
      try {
        const header = readMagicBytes(file.path, 12);
        const ext = detectImageExt(header);
        if (!ext) {
          safeRemove(file.path);
          res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are allowed.' });
          return;
        }
        const id = crypto.randomUUID();
        const fileName = `${id}.${ext}`;
        const destPath = path.resolve(ICON_DIR, fileName);
        if (!destPath.startsWith(ICON_DIR + path.sep)) {
          safeRemove(file.path);
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        fs.renameSync(file.path, destPath);
        res.status(201).json({ url: `/api/icons/${fileName}` });
      } catch {
        safeRemove(file.path);
        res.status(500).json({ error: 'Could not store uploaded image.' });
      }
    });
  });

  app.get('/api/apks/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!UUID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid package identifier.' });
      return;
    }
    const targetPath = path.resolve(APK_DIR, `${id}.apk`);
    if (!targetPath.startsWith(APK_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'APK package not found on server storage.' });
      return;
    }
    const requestedName = typeof req.query.name === 'string' ? req.query.name : `${id}.apk`;
    const safeName = sanitizeApkFileName(requestedName);
    const stat = fs.statSync(targetPath);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(targetPath).pipe(res);
  });

  app.get('/api/icons/:file', (req: Request, res: Response) => {
    const file = String(req.params.file || '');
    if (!ICON_FILE_RE.test(file)) {
      res.status(400).json({ error: 'Invalid image identifier.' });
      return;
    }
    const targetPath = path.resolve(ICON_DIR, file);
    if (!targetPath.startsWith(ICON_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(targetPath).pipe(res);
  });

  app.get('/api/sample-apk/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '');
    const sample = SAMPLE_APKS[slug];
    if (!sample) {
      res.status(404).json({ error: 'Sample package not found.' });
      return;
    }
    const archive = buildMiniZip([
      {
        name: 'META-INF/EMMANUEL-TECH.MF',
        content: `Manifest-Version: 1.0\nCreated-By: Emmanuel Tech Storefront\nPackage: ${sample.packageName}\nVersion: ${sample.version}\n`,
      },
      {
        name: 'README.txt',
        content: `${sample.name} v${sample.version}\n\nThis is a lightweight sample demo APK archive generated by Emmanuel Tech.\nReplace this listing's APK in the Admin or Developer portal with a real signed Android .apk build before distributing to devices.\n`,
      },
    ]);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${sample.fileName}"`);
    res.setHeader('Content-Length', String(archive.length));
    res.send(archive);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Emmanuel Tech server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
