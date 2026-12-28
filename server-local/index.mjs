import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';
import { createDemoBrandIdentity, createSeedDatabase } from './seed.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const PORT = Number(process.env.PORT || 3001);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedDatabase(UPLOADS_DIR);
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  let migrated = false;
  for (const c of parsed.clients || []) {
    if (c.brandIdentityEnabled === undefined) {
      if (c.id === 'cli_demo_alexsandra') {
        c.brandIdentityEnabled = true;
        c.brandIdentity = createDemoBrandIdentity({
          avatarUrl: c.avatarUrl || '/uploads/demo-avatar.svg',
          bannerUrl: c.bannerUrl || '/uploads/demo-banner.svg',
          feed1Url: '/uploads/demo-feed-1.svg',
          feed2Url: '/uploads/demo-feed-2.svg',
          car1Url: '/uploads/demo-carousel-1.svg',
        });
      } else {
        c.brandIdentityEnabled = false;
        c.brandIdentity = null;
      }
      migrated = true;
    }
  }
  if (!Array.isArray(parsed.creativeRequests)) {
    parsed.creativeRequests = [];
    migrated = true;
  }
  if (migrated) {
    fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf8');
  }
  return parsed;
}

let db = loadDb();

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(payload);
}

function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `cliente-${Date.now().toString(36)}`;
}

function randomToken(len = 16) {
  return crypto.randomBytes(len).toString('hex').slice(0, len);
}

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500MB for local Reels/Stories testing

function readBodyBuffer(req, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let exceeded = false;
    req.on('data', (chunk) => {
      if (exceeded) return;
      total += chunk.length;
      if (total > maxBytes) {
        exceeded = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (exceeded) {
        const err = new Error(`Arquivo excede o limite de ${Math.round(maxBytes / (1024 * 1024))}MB`);
        err.statusCode = 413;
        reject(err);
        return;
      }
      resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readBodyBuffer(req, 5 * 1024 * 1024);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

function parseMultipartSingleFile(buf, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!match) return null;
  const boundary = match[1] || match[2];
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const startIdx = buf.indexOf(boundaryBuf);
  if (startIdx === -1) return null;

  let cursor = startIdx + boundaryBuf.length;
  while (cursor < buf.length) {
    if (buf[cursor] === 45 && buf[cursor + 1] === 45) break; // --
    if (buf[cursor] === 13 && buf[cursor + 1] === 10) cursor += 2;
    const headerEnd = buf.indexOf(Buffer.from('\r\n\r\n'), cursor);
    if (headerEnd === -1) break;
    const headerText = buf.slice(cursor, headerEnd).toString('utf8');
    const dataStart = headerEnd + 4;
    const nextBoundary = buf.indexOf(boundaryBuf, dataStart);
    if (nextBoundary === -1) break;
    const dataEnd = nextBoundary - 2; // strip trailing \r\n

    const filenameMatch = /filename="([^"]+)"/i.exec(headerText);
    const mimeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headerText);
    if (filenameMatch) {
      return {
        filename: filenameMatch[1],
        mime: (mimeMatch ? mimeMatch[1] : 'application/octet-stream').trim(),
        data: buf.slice(dataStart, dataEnd),
      };
    }
    cursor = nextBoundary + boundaryBuf.length;
  }
  return null;
}

function extractUploadBasename(url) {
  if (!url || typeof url !== 'string') return null;
  if (!url.startsWith('/uploads/')) return null;
  const base = path.basename(decodeURIComponent(url.slice('/uploads/'.length)));
  return base && !base.includes('..') ? base : null;
}

function collectCampaignUploadFiles(postsList) {
  const set = new Set();
  for (const p of postsList) {
    for (const m of p.media || []) {
      const b1 = extractUploadBasename(m.url);
      if (b1) set.add(b1);
      const b2 = extractUploadBasename(m.posterUrl);
      if (b2) set.add(b2);
    }
    for (const cm of p.comments || []) {
      for (const att of cm.attachments || []) {
        const b3 = extractUploadBasename(att.url);
        if (b3) set.add(b3);
      }
    }
  }
  return [...set];
}

function collectAllDbUploadFiles() {
  const set = new Set();
  for (const c of db.clients || []) {
    const b1 = extractUploadBasename(c.avatarUrl);
    if (b1) set.add(b1);
    const b2 = extractUploadBasename(c.bannerUrl);
    if (b2) set.add(b2);
    for (const h of c.highlights || []) {
      const b3 = extractUploadBasename(h.iconUrl);
      if (b3) set.add(b3);
    }
    const bi = c.brandIdentity;
    if (bi && typeof bi === 'object') {
      for (const u of [bi.heroLogoUrl, bi.coverPhotoUrl, bi.manifestoImageUrl]) {
        const bx = extractUploadBasename(u);
        if (bx) set.add(bx);
      }
      for (const lv of bi.logoVariants || []) {
        const bx = extractUploadBasename(lv.imageUrl);
        if (bx) set.add(bx);
      }
      for (const gi of bi.galleryItems || []) {
        const bx = extractUploadBasename(gi.imageUrl);
        if (bx) set.add(bx);
      }
    }
  }
  for (const f of collectCampaignUploadFiles(db.posts || [])) {
    set.add(f);
  }
  for (const r of db.creativeRequests || []) {
    for (const att of r.attachments || []) {
      const bx = extractUploadBasename(att.url);
      if (bx) set.add(bx);
    }
  }
  return set;
}

function isAdminAuthorized(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return Boolean(token && db.sessions[token]);
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
  };
  return map[ext] || 'application/octet-stream';
}

function serveStaticUpload(req, res, urlPathname) {
  const safeName = path.basename(decodeURIComponent(urlPathname.replace(/^\/uploads\//, '')));
  const fullPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const stat = fs.statSync(fullPath);
  const mime = getMimeType(fullPath);
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(fullPath).pipe(res);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const pathname = url.pathname;

    if (pathname.startsWith('/uploads/')) {
      serveStaticUpload(req, res, pathname);
      return;
    }

    // Health & demo link
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, mode: 'node-local-mirror' });
    }

    if (pathname === '/api/demo-link' && req.method === 'GET') {
      const first = db.clients[0];
      if (!first) return sendJson(res, 404, { error: 'Nenhum cliente cadastrado' });
      return sendJson(res, 200, {
        slug: first.slug,
        token: first.token,
        url: `/c/${first.slug}?t=${first.token}`,
      });
    }

    // Auth
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.password || body.password !== db.adminPassword) {
        return sendJson(res, 401, { error: 'Senha de administrador incorreta.' });
      }
      const token = randomToken(32);
      db.sessions[token] = { createdAt: new Date().toISOString() };
      saveDb();
      return sendJson(res, 200, { token });
    }

    if (pathname === '/api/auth/verify' && req.method === 'GET') {
      if (!isAdminAuthorized(req)) return sendJson(res, 401, { error: 'Sessão expirada' });
      return sendJson(res, 200, { ok: true });
    }

    // Upload (Admin OR validated client token for adjustment attachments)
    if (pathname === '/api/upload' && req.method === 'POST') {
      const isAdmin = isAdminAuthorized(req);
      const slug = url.searchParams.get('slug');
      const token = url.searchParams.get('t');
      const validClient =
        slug && token ? db.clients.find((c) => c.slug === slug && c.token === token) : null;

      if (!isAdmin && !validClient) {
        return sendJson(res, 401, { error: 'Não autorizado para upload' });
      }

      const raw = await readBodyBuffer(req);
      const parsed = parseMultipartSingleFile(raw, req.headers['content-type']);
      if (!parsed) return sendJson(res, 400, { error: 'Nenhum arquivo enviado' });

      const ext = path.extname(parsed.filename).toLowerCase();
      const allowedImages = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'];
      const allowedVideos = ['.mp4', '.webm', '.mov'];
      const isVideo = allowedVideos.includes(ext) || parsed.mime.startsWith('video/');
      const isImage = allowedImages.includes(ext) || parsed.mime.startsWith('image/');

      if (!isImage && !isVideo) {
        return sendJson(res, 400, { error: 'Formato não suportado. Envie imagem (JPG/PNG/WebP) ou vídeo (MP4/WebM/MOV).' });
      }
      if (!isAdmin && isVideo) {
        return sendJson(res, 400, { error: 'Anexos de ajuste aceitam apenas imagens de referência.' });
      }

      const safeExt = ext || (isVideo ? '.mp4' : '.png');
      const outName = `${Date.now()}-${randomToken(8)}${safeExt}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, outName), parsed.data);
      return sendJson(res, 200, {
        url: `/uploads/${outName}`,
        kind: isVideo ? 'video' : 'image',
        name: parsed.filename,
      });
    }

    // Client Portal GET /api/portal/:slug?t=:token&campaignId=...
    const portalMatch = pathname.match(/^\/api\/portal\/([^/]+)$/);
    if (portalMatch && req.method === 'GET') {
      const slug = decodeURIComponent(portalMatch[1]);
      const token = url.searchParams.get('t') || '';
      const client = db.clients.find((c) => c.slug === slug && c.token === token);
      if (!client) {
        return sendJson(res, 404, { error: 'Link inválido ou expirado. Solicite o link atualizado à agência.' });
      }

      const campaigns = db.campaigns
        .filter((cmp) => cmp.clientId === client.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      const requestedCampaignId = url.searchParams.get('campaignId');
      const activeCampaign =
        campaigns.find((c) => c.id === requestedCampaignId) ||
        campaigns.find((c) => c.active) ||
        campaigns[0] ||
        null;

      const posts = activeCampaign
        ? db.posts
            .filter((p) => p.campaignId === activeCampaign.id && p.clientId === client.id)
            .sort((a, b) => a.gridOrder - b.gridOrder)
            .map(({ highResUrl: _omitHighRes, publishStatus: _omitPubStatus, publishedAt: _omitPubAt, instagramPermalink: _omitIgLink, ...publicPost }) => publicPost)
        : [];

      const { notes: _omitNotes, ...publicClient } = client;
      return sendJson(res, 200, {
        client: publicClient,
        campaigns,
        activeCampaign,
        posts,
      });
    }

    // Client Decision / Comment POST /api/portal/:slug/posts/:postId/decision?t=:token
    const decisionMatch = pathname.match(/^\/api\/portal\/([^/]+)\/posts\/([^/]+)\/decision$/);
    if (decisionMatch && req.method === 'POST') {
      const slug = decodeURIComponent(decisionMatch[1]);
      const postId = decodeURIComponent(decisionMatch[2]);
      const token = url.searchParams.get('t') || '';
      const client = db.clients.find((c) => c.slug === slug && c.token === token);
      if (!client) return sendJson(res, 404, { error: 'Link inválido ou expirado.' });

      const post = db.posts.find((p) => p.id === postId && p.clientId === client.id);
      if (!post) return sendJson(res, 404, { error: 'Publicação não encontrada.' });

      const body = await readJsonBody(req);
      const authorName = String(body.authorName || '').trim();
      const action = body.action;
      const text = String(body.text || '').trim();
      const attachments = Array.isArray(body.attachments) ? body.attachments : [];

      if (!authorName) return sendJson(res, 400, { error: 'Informe o seu nome no topo da página antes de enviar.' });
      if (!['approved', 'changes_requested', 'rejected', 'comment'].includes(action)) {
        return sendJson(res, 400, { error: 'Ação inválida.' });
      }
      if ((action === 'changes_requested' || action === 'rejected') && !text && attachments.length === 0) {
        return sendJson(res, 400, { error: 'Adicione um comentário ou imagem explicando o ajuste desejado.' });
      }
      if (action === 'comment' && !text && attachments.length === 0) {
        return sendJson(res, 400, { error: 'Escreva um comentário ou anexe uma imagem.' });
      }

      if (action !== 'comment') {
        post.status = action;
      }
      post.updatedAt = new Date().toISOString();

      const comment = {
        id: crypto.randomUUID(),
        postId: post.id,
        authorName,
        authorRole: 'client',
        action,
        text,
        attachments: attachments.map((a) => ({
          id: a.id || crypto.randomUUID(),
          url: String(a.url || ''),
          name: a.name ? String(a.name) : undefined,
        })),
        createdAt: new Date().toISOString(),
      };
      post.comments.push(comment);
      saveDb();
      return sendJson(res, 200, { post, comment });
    }

    // Client Creative Requests: GET & POST /api/portal/:slug/requests?t=:token
    const portalReqMatch = pathname.match(/^\/api\/portal\/([^/]+)\/requests$/);
    if (portalReqMatch) {
      const slug = decodeURIComponent(portalReqMatch[1]);
      const token = url.searchParams.get('t') || '';
      const client = db.clients.find((c) => c.slug === slug && c.token === token);
      if (!client) return sendJson(res, 404, { error: 'Link inválido ou expirado.' });

      if (req.method === 'GET') {
        const requests = (db.creativeRequests || [])
          .filter((r) => r.clientId === client.id)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
          .map(({ adminNotes: _omitAdminNotes, ...publicReq }) => publicReq);
        return sendJson(res, 200, { requests });
      }

      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const requesterName = String(body.requesterName || '').trim();
        const title = String(body.title || '').trim();
        const headlineText = String(body.headlineText || '').trim();
        const briefingDetails = String(body.briefingDetails || '').trim();
        const cta = String(body.cta || '').trim();
        const captionIdeas = String(body.captionIdeas || '').trim();

        if (!requesterName) return sendJson(res, 400, { error: 'Informe o seu nome antes de enviar a solicitação.' });
        if (!title) return sendJson(res, 400, { error: 'Dê um título curto para a sua solicitação de criativo.' });
        if (!headlineText && !briefingDetails) {
          return sendJson(res, 400, { error: 'Preencha as informações da arte ou descreva a ideia do criativo.' });
        }

        const allowedFormats = ['feed', 'carousel', 'reels', 'story', 'combo', 'other'];
        const allowedGoals = ['vender', 'divulgar_evento', 'educar_autoridade', 'engajar', 'institucional', 'outro'];
        const allowedPriorities = ['normal', 'alta', 'urgente'];

        const format = allowedFormats.includes(body.format) ? body.format : 'feed';
        const goal = allowedGoals.includes(body.goal) ? body.goal : 'vender';
        const priority = allowedPriorities.includes(body.priority) ? body.priority : 'normal';
        const quantity = Math.max(1, Math.min(50, Number(body.quantity) || 1));
        const desiredDateRaw = String(body.desiredDate || '').trim();
        const desiredDate = /^\d{4}-\d{2}-\d{2}$/.test(desiredDateRaw) ? desiredDateRaw : undefined;

        const referenceLinks = Array.isArray(body.referenceLinks)
          ? body.referenceLinks.map((l) => String(l || '').trim()).filter(Boolean).slice(0, 10)
          : [];
        const attachments = Array.isArray(body.attachments)
          ? body.attachments
              .filter((a) => a && typeof a.url === 'string' && a.url.trim())
              .map((a) => ({
                id: a.id || crypto.randomUUID(),
                url: String(a.url).trim(),
                name: a.name ? String(a.name) : undefined,
              }))
              .slice(0, 12)
          : [];

        const now = new Date().toISOString();
        const created = {
          id: `req_${randomToken(10)}`,
          clientId: client.id,
          requesterName,
          title,
          format,
          quantity,
          goal,
          desiredDate,
          priority,
          headlineText,
          briefingDetails,
          cta,
          captionIdeas: captionIdeas || undefined,
          referenceLinks,
          attachments,
          status: 'new',
          adminNotes: '',
          agencyResponse: '',
          linkedPostId: undefined,
          createdAt: now,
          updatedAt: now,
        };

        db.creativeRequests = db.creativeRequests || [];
        db.creativeRequests.unshift(created);
        saveDb();

        const { adminNotes: _omitAdminNotes, ...publicReq } = created;
        return sendJson(res, 201, { request: publicReq });
      }
    }

    // ---------- Admin Routes ----------
    if (pathname.startsWith('/api/admin/')) {
      if (!isAdminAuthorized(req)) {
        return sendJson(res, 401, { error: 'Acesso restrito ao administrador.' });
      }

      // GET /api/admin/calendar (?clientId=...&campaignId=...&month=YYYY-MM)
      if (pathname === '/api/admin/calendar' && req.method === 'GET') {
        const clientId = url.searchParams.get('clientId') || '';
        const campaignId = url.searchParams.get('campaignId') || '';
        const month = url.searchParams.get('month') || '';

        let filteredPosts = [...(db.posts || [])];
        if (clientId) filteredPosts = filteredPosts.filter((p) => p.clientId === clientId);
        if (campaignId) filteredPosts = filteredPosts.filter((p) => p.campaignId === campaignId);
        if (month && /^\d{4}-\d{2}$/.test(month)) {
          filteredPosts = filteredPosts.filter((p) => String(p.scheduledDate || '').startsWith(month));
        }

        filteredPosts.sort((a, b) => {
          const da = `${a.scheduledDate || '9999-99-99'} ${a.scheduledTime || '23:59'}`;
          const dbKey = `${b.scheduledDate || '9999-99-99'} ${b.scheduledTime || '23:59'}`;
          if (da !== dbKey) return da < dbKey ? -1 : 1;
          return (a.gridOrder || 0) - (b.gridOrder || 0);
        });

        const campaigns = clientId
          ? (db.campaigns || []).filter((c) => c.clientId === clientId)
          : db.campaigns || [];

        return sendJson(res, 200, { posts: filteredPosts, campaigns });
      }

      // GET /api/admin/requests (?clientId=...&status=...)
      if (pathname === '/api/admin/requests' && req.method === 'GET') {
        const clientId = url.searchParams.get('clientId') || '';
        const status = url.searchParams.get('status') || '';
        let list = [...(db.creativeRequests || [])];
        if (clientId) list = list.filter((r) => r.clientId === clientId);
        if (status) list = list.filter((r) => r.status === status);
        list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        return sendJson(res, 200, { requests: list });
      }

      // PUT / DELETE /api/admin/requests/:id
      const adminReqMatch = pathname.match(/^\/api\/admin\/requests\/([^/]+)$/);
      if (adminReqMatch) {
        const rid = decodeURIComponent(adminReqMatch[1]);
        db.creativeRequests = db.creativeRequests || [];
        const idx = db.creativeRequests.findIndex((r) => r.id === rid);
        if (idx === -1) return sendJson(res, 404, { error: 'Solicitação não encontrada.' });

        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const current = db.creativeRequests[idx];
          const allowedStatuses = ['new', 'in_review', 'in_production', 'delivered', 'archived'];
          const allowedPriorities = ['normal', 'alta', 'urgente'];
          const updated = {
            ...current,
            status:
              body.status !== undefined && allowedStatuses.includes(body.status)
                ? body.status
                : current.status,
            priority:
              body.priority !== undefined && allowedPriorities.includes(body.priority)
                ? body.priority
                : current.priority,
            adminNotes:
              body.adminNotes !== undefined ? String(body.adminNotes) : current.adminNotes || '',
            agencyResponse:
              body.agencyResponse !== undefined
                ? String(body.agencyResponse)
                : current.agencyResponse || '',
            linkedPostId:
              body.linkedPostId !== undefined
                ? String(body.linkedPostId || '').trim() || undefined
                : current.linkedPostId,
            updatedAt: new Date().toISOString(),
          };
          db.creativeRequests[idx] = updated;
          saveDb();
          return sendJson(res, 200, { request: updated });
        }

        if (req.method === 'DELETE') {
          db.creativeRequests.splice(idx, 1);
          saveDb();
          return sendJson(res, 200, { ok: true });
        }
      }

      // GET /api/admin/clients
      if (pathname === '/api/admin/clients' && req.method === 'GET') {
        return sendJson(res, 200, { clients: db.clients });
      }

      // POST /api/admin/clients
      if (pathname === '/api/admin/clients' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return sendJson(res, 400, { error: 'Nome do cliente é obrigatório.' });

        let slug = slugify(body.slug || name);
        if (db.clients.some((c) => c.slug === slug)) {
          slug = `${slug}-${randomToken(4)}`;
        }

        const now = new Date().toISOString();
        const client = {
          id: `cli_${randomToken(10)}`,
          name,
          slug,
          token: randomToken(16),
          instagramHandle: String(body.instagramHandle || slug).replace(/^@/, '').trim(),
          displayName: String(body.displayName || name).trim(),
          businessCategory: String(body.businessCategory || '').trim(),
          bio: String(body.bio || '').trim(),
          bioLink: String(body.bioLink || '').trim(),
          avatarUrl: String(body.avatarUrl || ''),
          bannerUrl: String(body.bannerUrl || ''),
          accentColor: String(body.accentColor || '#152840'),
          highlights: Array.isArray(body.highlights) ? body.highlights : [],
          brandIdentityEnabled: Boolean(body.brandIdentityEnabled),
          brandIdentity: body.brandIdentity ?? null,
          notes: String(body.notes || ''),
          createdAt: now,
        };
        db.clients.unshift(client);

        // Auto-create an initial active campaign so the admin can add posts right away
        const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date());
        const capMonth = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
        db.campaigns.unshift({
          id: `cmp_${randomToken(10)}`,
          clientId: client.id,
          title: capMonth,
          subtitle: `Aprovação do grid de ${monthLabel.split(' ')[0]}`,
          description:
            'Veja as publicações e os stories como vão aparecer no perfil e decida cada uma: Aprovar, Pedir ajustes ou Reprovar.',
          active: true,
          createdAt: now,
        });

        saveDb();
        return sendJson(res, 201, { client });
      }

      // PUT/DELETE /api/admin/clients/:id
      const clientIdMatch = pathname.match(/^\/api\/admin\/clients\/([^/]+)$/);
      if (clientIdMatch) {
        const id = decodeURIComponent(clientIdMatch[1]);
        const idx = db.clients.findIndex((c) => c.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Cliente não encontrado.' });

        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const current = db.clients[idx];
          let nextSlug = body.slug ? slugify(body.slug) : current.slug;
          if (nextSlug !== current.slug && db.clients.some((c) => c.slug === nextSlug && c.id !== id)) {
            return sendJson(res, 400, { error: 'Já existe outro cliente usando este slug.' });
          }
          db.clients[idx] = {
            ...current,
            ...body,
            id: current.id,
            token: current.token,
            slug: nextSlug,
            instagramHandle: body.instagramHandle !== undefined ? String(body.instagramHandle).replace(/^@/, '').trim() : current.instagramHandle,
            brandIdentityEnabled:
              body.brandIdentityEnabled !== undefined
                ? Boolean(body.brandIdentityEnabled)
                : Boolean(current.brandIdentityEnabled),
            brandIdentity:
              body.brandIdentity !== undefined ? body.brandIdentity : current.brandIdentity ?? null,
          };
          saveDb();
          return sendJson(res, 200, { client: db.clients[idx] });
        }

        if (req.method === 'DELETE') {
          db.clients.splice(idx, 1);
          db.campaigns = db.campaigns.filter((c) => c.clientId !== id);
          db.posts = db.posts.filter((p) => p.clientId !== id);
          db.creativeRequests = (db.creativeRequests || []).filter((r) => r.clientId !== id);
          saveDb();
          return sendJson(res, 200, { ok: true });
        }
      }

      // POST /api/admin/clients/:id/regenerate-token
      const regenMatch = pathname.match(/^\/api\/admin\/clients\/([^/]+)\/regenerate-token$/);
      if (regenMatch && req.method === 'POST') {
        const id = decodeURIComponent(regenMatch[1]);
        const client = db.clients.find((c) => c.id === id);
        if (!client) return sendJson(res, 404, { error: 'Cliente não encontrado.' });
        client.token = randomToken(16);
        saveDb();
        return sendJson(res, 200, { client });
      }

      // GET/POST /api/admin/clients/:clientId/campaigns
      const clientCampMatch = pathname.match(/^\/api\/admin\/clients\/([^/]+)\/campaigns$/);
      if (clientCampMatch) {
        const clientId = decodeURIComponent(clientCampMatch[1]);
        if (req.method === 'GET') {
          const campaigns = db.campaigns
            .filter((c) => c.clientId === clientId)
            .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
          return sendJson(res, 200, { campaigns });
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const title = String(body.title || '').trim();
          if (!title) return sendJson(res, 400, { error: 'Título da campanha/mês é obrigatório.' });
          const campaign = {
            id: `cmp_${randomToken(10)}`,
            clientId,
            title,
            subtitle: String(body.subtitle || `Aprovação · ${title}`).trim(),
            description: String(
              body.description ||
                'Veja as publicações e os stories como vão aparecer no perfil e decida cada uma: Aprovar, Pedir ajustes ou Reprovar.'
            ).trim(),
            active: true,
            createdAt: new Date().toISOString(),
          };
          db.campaigns.unshift(campaign);
          saveDb();
          return sendJson(res, 201, { campaign });
        }
      }

      // POST /api/admin/clients/:clientId/campaigns/restore (multipart .zip)
      const restoreMatch = pathname.match(/^\/api\/admin\/clients\/([^/]+)\/campaigns\/restore$/);
      if (restoreMatch && req.method === 'POST') {
        const clientId = decodeURIComponent(restoreMatch[1]);
        const client = db.clients.find((c) => c.id === clientId);
        if (!client) return sendJson(res, 404, { error: 'Cliente não encontrado.' });

        const raw = await readBodyBuffer(req, MAX_UPLOAD_BYTES);
        const parsed = parseMultipartSingleFile(raw, req.headers['content-type']);
        if (!parsed) return sendJson(res, 400, { error: 'Nenhum arquivo .zip enviado.' });

        let zip;
        try {
          zip = new AdmZip(parsed.data);
        } catch {
          return sendJson(res, 400, { error: 'Arquivo inválido. Envie um arquivo de backup .zip válido.' });
        }

        const manifestEntry = zip.getEntry('manifest.json');
        if (!manifestEntry) {
          return sendJson(res, 400, { error: 'Backup inválido: manifest.json não encontrado dentro do .zip.' });
        }

        let manifest;
        try {
          manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
        } catch {
          return sendJson(res, 400, { error: 'manifest.json corrompido dentro do backup.' });
        }

        if (!manifest.campaign || !Array.isArray(manifest.posts)) {
          return sendJson(res, 400, { error: 'Estrutura do backup inválida.' });
        }

        // Safely extract media files inside uploads/
        const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.mp4', '.webm', '.mov']);
        let filesRestored = 0;
        for (const entry of zip.getEntries()) {
          if (entry.isDirectory) continue;
          const entryName = entry.entryName.replace(/\\/g, '/');
          if (!entryName.startsWith('uploads/')) continue;
          const base = path.basename(entryName);
          const ext = path.extname(base).toLowerCase();
          if (!base || base.includes('..') || !allowedExts.has(ext)) continue;
          const destPath = path.join(UPLOADS_DIR, base);
          if (!fs.existsSync(destPath)) {
            fs.writeFileSync(destPath, entry.getData());
            filesRestored += 1;
          }
        }

        // Recreate campaign (regenerate IDs if already exists to avoid collisions)
        const existingCamp = db.campaigns.find((c) => c.id === manifest.campaign.id);
        const newCampaignId = existingCamp ? `cmp_${randomToken(10)}` : manifest.campaign.id || `cmp_${randomToken(10)}`;
        const restoredCampaign = {
          id: newCampaignId,
          clientId: client.id,
          title: existingCamp ? `${manifest.campaign.title} (Restaurado)` : manifest.campaign.title || 'Mês Restaurado',
          subtitle: manifest.campaign.subtitle || '',
          description: manifest.campaign.description || '',
          active: true,
          createdAt: manifest.campaign.createdAt || new Date().toISOString(),
        };
        db.campaigns.unshift(restoredCampaign);

        let postsRestored = 0;
        for (const p of manifest.posts) {
          const postCollision = db.posts.some((item) => item.id === p.id);
          const newPostId = existingCamp || postCollision ? `post_${randomToken(10)}` : p.id || `post_${randomToken(10)}`;
          const restoredPost = {
            id: newPostId,
            campaignId: newCampaignId,
            clientId: client.id,
            format: p.format || 'feed',
            title: p.title || 'Publicação',
            category: p.category || '',
            caption: p.caption || '',
            scheduledDate: p.scheduledDate || new Date().toISOString().slice(0, 10),
            scheduledTime: p.scheduledTime || '18:00',
            highResUrl: p.highResUrl ? String(p.highResUrl).trim() : undefined,
            status: p.status || 'pending',
            publishStatus: p.publishStatus || 'not_scheduled',
            publishedAt: p.publishedAt || undefined,
            instagramPermalink: p.instagramPermalink ? String(p.instagramPermalink).trim() : undefined,
            gridOrder: Number(p.gridOrder || postsRestored + 1),
            media: Array.isArray(p.media)
              ? p.media.map((m, idx) => ({
                  id: crypto.randomUUID(),
                  url: String(m.url || ''),
                  kind: m.kind === 'video' ? 'video' : 'image',
                  posterUrl: m.posterUrl ? String(m.posterUrl) : undefined,
                  sortOrder: Number(m.sortOrder ?? idx),
                }))
              : [],
            comments: Array.isArray(p.comments)
              ? p.comments.map((cm) => ({
                  id: crypto.randomUUID(),
                  postId: newPostId,
                  authorName: String(cm.authorName || ''),
                  authorRole: cm.authorRole === 'admin' ? 'admin' : 'client',
                  action: cm.action || 'comment',
                  text: String(cm.text || ''),
                  attachments: Array.isArray(cm.attachments) ? cm.attachments : [],
                  createdAt: cm.createdAt || new Date().toISOString(),
                }))
              : [],
            createdAt: p.createdAt || new Date().toISOString(),
            updatedAt: p.updatedAt || new Date().toISOString(),
          };
          db.posts.push(restoredPost);
          postsRestored += 1;
        }

        saveDb();
        return sendJson(res, 201, {
          campaign: restoredCampaign,
          postsRestored,
          filesRestored,
        });
      }

      // GET /api/admin/campaigns/:campaignId/storage
      const storageMatch = pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/storage$/);
      if (storageMatch && req.method === 'GET') {
        const cid = decodeURIComponent(storageMatch[1]);
        const camp = db.campaigns.find((c) => c.id === cid);
        if (!camp) return sendJson(res, 404, { error: 'Campanha não encontrada.' });
        const campPosts = db.posts.filter((p) => p.campaignId === cid);
        const files = collectCampaignUploadFiles(campPosts);
        let totalBytes = 0;
        let existingFilesCount = 0;
        for (const base of files) {
          const fullPath = path.join(UPLOADS_DIR, base);
          if (fs.existsSync(fullPath)) {
            totalBytes += fs.statSync(fullPath).size;
            existingFilesCount += 1;
          }
        }
        return sendJson(res, 200, {
          campaignId: cid,
          postsCount: campPosts.length,
          filesCount: existingFilesCount,
          totalBytes,
        });
      }

      // GET /api/admin/campaigns/:campaignId/backup -> streams .zip file
      const backupMatch = pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/backup$/);
      if (backupMatch && req.method === 'GET') {
        const cid = decodeURIComponent(backupMatch[1]);
        const camp = db.campaigns.find((c) => c.id === cid);
        if (!camp) return sendJson(res, 404, { error: 'Campanha não encontrada.' });
        const client = db.clients.find((c) => c.id === camp.clientId);
        const campPosts = db.posts
          .filter((p) => p.campaignId === cid)
          .sort((a, b) => a.gridOrder - b.gridOrder);

        const zip = new AdmZip();
        const manifest = {
          version: 1,
          exportedAt: new Date().toISOString(),
          clientSlug: client?.slug || 'cliente',
          campaign: camp,
          posts: campPosts,
        };
        zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));

        const files = collectCampaignUploadFiles(campPosts);
        for (const base of files) {
          const fullPath = path.join(UPLOADS_DIR, base);
          if (fs.existsSync(fullPath)) {
            zip.addLocalFile(fullPath, 'uploads', base);
          }
        }

        const safeClientSlug = slugify(client?.slug || 'cliente');
        const safeCampSlug = slugify(camp.title || 'mes');
        const filename = `backup_${safeClientSlug}_${safeCampSlug}.zip`;
        const tmpZipPath = path.join(os.tmpdir(), `${Date.now()}-${filename}`);
        zip.writeZip(tmpZipPath);
        const stat = fs.statSync(tmpZipPath);

        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': stat.size,
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Disposition',
        });
        const stream = fs.createReadStream(tmpZipPath);
        stream.on('close', () => {
          fs.unlink(tmpZipPath, () => {});
        });
        stream.pipe(res);
        return;
      }

      // PUT/DELETE /api/admin/campaigns/:campaignId
      const campMatch = pathname.match(/^\/api\/admin\/campaigns\/([^/]+)$/);
      if (campMatch) {
        const cid = decodeURIComponent(campMatch[1]);
        const idx = db.campaigns.findIndex((c) => c.id === cid);
        if (idx === -1) return sendJson(res, 404, { error: 'Campanha não encontrada.' });
        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          db.campaigns[idx] = { ...db.campaigns[idx], ...body, id: cid };
          saveDb();
          return sendJson(res, 200, { campaign: db.campaigns[idx] });
        }
        if (req.method === 'DELETE') {
          const purgeFiles = url.searchParams.get('purgeFiles') === '1';
          const removedPosts = db.posts.filter((p) => p.campaignId === cid);
          const candidateFiles = purgeFiles ? collectCampaignUploadFiles(removedPosts) : [];

          db.campaigns.splice(idx, 1);
          db.posts = db.posts.filter((p) => p.campaignId !== cid);
          saveDb();

          let deletedFilesCount = 0;
          let freedBytes = 0;
          if (purgeFiles && candidateFiles.length > 0) {
            const stillReferenced = collectAllDbUploadFiles();
            for (const base of candidateFiles) {
              if (stillReferenced.has(base)) continue;
              const fullPath = path.join(UPLOADS_DIR, base);
              if (fs.existsSync(fullPath)) {
                try {
                  freedBytes += fs.statSync(fullPath).size;
                  fs.unlinkSync(fullPath);
                  deletedFilesCount += 1;
                } catch {
                  // ignore locked file
                }
              }
            }
          }
          return sendJson(res, 200, { ok: true, deletedFilesCount, freedBytes });
        }
      }

      // POST /api/admin/campaigns/:campaignId/reorder
      const reorderMatch = pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/reorder$/);
      if (reorderMatch && req.method === 'POST') {
        const cid = decodeURIComponent(reorderMatch[1]);
        const body = await readJsonBody(req);
        const ids = Array.isArray(body.orderedPostIds) ? body.orderedPostIds : [];
        ids.forEach((pid, index) => {
          const p = db.posts.find((item) => item.id === pid && item.campaignId === cid);
          if (p) p.gridOrder = index + 1;
        });
        saveDb();
        return sendJson(res, 200, { ok: true });
      }

      // GET/POST /api/admin/campaigns/:campaignId/posts
      const campPostsMatch = pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/posts$/);
      if (campPostsMatch) {
        const cid = decodeURIComponent(campPostsMatch[1]);
        const camp = db.campaigns.find((c) => c.id === cid);
        if (!camp) return sendJson(res, 404, { error: 'Campanha não encontrada.' });

        if (req.method === 'GET') {
          const posts = db.posts
            .filter((p) => p.campaignId === cid)
            .sort((a, b) => a.gridOrder - b.gridOrder);
          return sendJson(res, 200, { posts });
        }

        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const existing = db.posts.filter((p) => p.campaignId === cid);
          const maxOrder = existing.reduce((m, p) => Math.max(m, p.gridOrder), 0);
          const now = new Date().toISOString();
          const mediaList = Array.isArray(body.media) ? body.media : [];

          const post = {
            id: `post_${randomToken(10)}`,
            campaignId: cid,
            clientId: camp.clientId,
            format: body.format || 'feed',
            title: String(body.title || 'Nova Publicação').trim(),
            category: String(body.category || '').trim().toUpperCase(),
            caption: String(body.caption || ''),
            scheduledDate: String(body.scheduledDate || new Date().toISOString().slice(0, 10)),
            scheduledTime: body.scheduledTime ? String(body.scheduledTime) : '18:00',
            highResUrl: body.highResUrl ? String(body.highResUrl).trim() : undefined,
            status: 'pending',
            publishStatus: ['not_scheduled', 'scheduled', 'published', 'failed'].includes(body.publishStatus)
              ? body.publishStatus
              : 'not_scheduled',
            publishedAt:
              body.publishStatus === 'published'
                ? body.publishedAt || now
                : undefined,
            instagramPermalink: body.instagramPermalink ? String(body.instagramPermalink).trim() : undefined,
            gridOrder: maxOrder + 1,
            media: mediaList.map((m, i) => ({
              id: crypto.randomUUID(),
              url: String(m.url),
              kind: m.kind === 'video' ? 'video' : 'image',
              posterUrl: m.posterUrl ? String(m.posterUrl) : undefined,
              sortOrder: i,
            })),
            comments: [],
            createdAt: now,
            updatedAt: now,
          };
          db.posts.push(post);
          saveDb();
          return sendJson(res, 201, { post });
        }
      }

      // PUT/DELETE /api/admin/posts/:postId
      const postMatch = pathname.match(/^\/api\/admin\/posts\/([^/]+)$/);
      if (postMatch) {
        const pid = decodeURIComponent(postMatch[1]);
        const idx = db.posts.findIndex((p) => p.id === pid);
        if (idx === -1) return sendJson(res, 404, { error: 'Publicação não encontrada.' });

        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const current = db.posts[idx];
          const nowIso = new Date().toISOString();
          const nextPublishStatus =
            body.publishStatus !== undefined &&
            ['not_scheduled', 'scheduled', 'published', 'failed'].includes(body.publishStatus)
              ? body.publishStatus
              : current.publishStatus || 'not_scheduled';
          let nextPublishedAt = current.publishedAt;
          if (body.publishedAt !== undefined) {
            nextPublishedAt = body.publishedAt || undefined;
          } else if (body.publishStatus === 'published' && current.publishStatus !== 'published') {
            nextPublishedAt = nowIso;
          } else if (body.publishStatus && body.publishStatus !== 'published') {
            nextPublishedAt = undefined;
          }
          const updated = {
            ...current,
            format: body.format ?? current.format,
            title: body.title !== undefined ? String(body.title).trim() : current.title,
            category: body.category !== undefined ? String(body.category).trim().toUpperCase() : current.category,
            caption: body.caption !== undefined ? String(body.caption) : current.caption,
            scheduledDate: body.scheduledDate !== undefined ? String(body.scheduledDate) : current.scheduledDate,
            scheduledTime: body.scheduledTime !== undefined ? String(body.scheduledTime) : current.scheduledTime,
            highResUrl:
              body.highResUrl !== undefined
                ? String(body.highResUrl || '').trim() || undefined
                : current.highResUrl,
            status: body.status ?? current.status,
            publishStatus: nextPublishStatus,
            publishedAt: nextPublishedAt,
            instagramPermalink:
              body.instagramPermalink !== undefined
                ? String(body.instagramPermalink || '').trim() || undefined
                : current.instagramPermalink,
            gridOrder: body.gridOrder !== undefined ? Number(body.gridOrder) : current.gridOrder,
            media: Array.isArray(body.media)
              ? body.media.map((m, i) => ({
                  id: m.id || crypto.randomUUID(),
                  url: String(m.url),
                  kind: m.kind === 'video' ? 'video' : 'image',
                  posterUrl: m.posterUrl ? String(m.posterUrl) : undefined,
                  sortOrder: i,
                }))
              : current.media,
            updatedAt: nowIso,
          };

          if (body.revisionNote && String(body.revisionNote).trim()) {
            updated.comments = [
              ...current.comments,
              {
                id: crypto.randomUUID(),
                postId: pid,
                authorName: 'Agência (Revisão)',
                authorRole: 'admin',
                action: 'revised',
                text: String(body.revisionNote).trim(),
                attachments: [],
                createdAt: new Date().toISOString(),
              },
            ];
          }

          db.posts[idx] = updated;
          saveDb();
          return sendJson(res, 200, { post: updated });
        }

        if (req.method === 'DELETE') {
          db.posts.splice(idx, 1);
          saveDb();
          return sendJson(res, 200, { ok: true });
        }
      }
    }

    sendJson(res, 404, { error: `Rota não encontrada: ${req.method} ${pathname}` });
  } catch (err) {
    console.error('[server-local]', err);
    const status = err?.statusCode || 500;
    sendJson(res, status, { error: err?.message || 'Erro interno do servidor' });
  }
});

server.requestTimeout = 0;
server.headersTimeout = 0;

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[aprovacao-web] API local rodando em http://127.0.0.1:${PORT}`);
  console.log(`[aprovacao-web] Senha ADM padrão: ${db.adminPassword}`);
});
