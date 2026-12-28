import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DB_FILE = path.join(ROOT, 'server-local', 'data', 'db.json');
const UPLOADS_SRC = path.join(ROOT, 'server-local', 'uploads');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PUBLIC_UPLOADS = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(DB_FILE)) {
  console.error('[prepare-pages-demo] server-local/data/db.json não encontrado.');
  process.exit(1);
}

const rawDb = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

// Sanitize database: never export admin session tokens
const sanitizedDb = {
  adminPassword: rawDb.adminPassword || 'admin123',
  clients: rawDb.clients || [],
  campaigns: rawDb.campaigns || [],
  posts: rawDb.posts || [],
  creativeRequests: rawDb.creativeRequests || [],
};

// Recursively find every `/uploads/<file>` referenced in db.json
const referencedFiles = new Set();
function scan(val) {
  if (typeof val === 'string' && val.startsWith('/uploads/')) {
    const base = path.basename(decodeURIComponent(val.slice('/uploads/'.length)));
    if (base && !base.includes('..')) referencedFiles.add(base);
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) scan(item);
    return;
  }
  if (val && typeof val === 'object') {
    for (const v of Object.values(val)) scan(v);
  }
}
scan(sanitizedDb);

fs.mkdirSync(PUBLIC_UPLOADS, { recursive: true });
for (const existing of fs.readdirSync(PUBLIC_UPLOADS)) {
  fs.unlinkSync(path.join(PUBLIC_UPLOADS, existing));
}

let copied = 0;
for (const file of referencedFiles) {
  const src = path.join(UPLOADS_SRC, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(PUBLIC_UPLOADS, file));
    copied += 1;
  } else {
    console.warn(`[prepare-pages-demo] Aviso: arquivo referenciado não encontrado: ${file}`);
  }
}

fs.writeFileSync(
  path.join(PUBLIC_DIR, 'demo-db.json'),
  JSON.stringify(sanitizedDb, null, 2),
  'utf8'
);

console.log(
  `[prepare-pages-demo] OK: demo-db.json gerado (${sanitizedDb.clients.length} cliente(s), ${sanitizedDb.campaigns.length} campanha(s), ${sanitizedDb.posts.length} posts, ${sanitizedDb.creativeRequests.length} solicitações) + ${copied} mídia(s) copiada(s).`
);
