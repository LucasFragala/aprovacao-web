import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.join(__dirname, 'data', 'db.json');
const OUT_FILE = path.join(__dirname, '..', 'deploy-hostgator', 'dados-locais.sql');

if (!fs.existsSync(DB_FILE)) {
  console.error('Arquivo server-local/data/db.json não encontrado. Rode o servidor local ao menos uma vez.');
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return String(v);
  const str = String(v)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `'${str}'`;
}

function sqlDatetime(iso) {
  if (!iso) return 'NOW()';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'NOW()';
  const pad = (n) => String(n).padStart(2, '0');
  const formatted = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return sqlVal(formatted);
}

const lines = [
  '-- Exportacao automatica dos dados locais (server-local/data/db.json) para MySQL (HostGator / Hostinger)',
  `-- Gerado em: ${new Date().toISOString()}`,
  'SET NAMES utf8mb4;',
  'SET FOREIGN_KEY_CHECKS = 0;',
  '',
];

for (const c of db.clients || []) {
  lines.push(
    `INSERT INTO clients (id, name, slug, token, instagram_handle, display_name, business_category, bio, bio_link, avatar_url, banner_url, accent_color, highlights, brand_identity_enabled, brand_identity, notes, created_at) VALUES (${[
      sqlVal(c.id),
      sqlVal(c.name),
      sqlVal(c.slug),
      sqlVal(c.token),
      sqlVal(c.instagramHandle || ''),
      sqlVal(c.displayName || c.name),
      sqlVal(c.businessCategory || ''),
      sqlVal(c.bio || ''),
      sqlVal(c.bioLink || ''),
      sqlVal(c.avatarUrl || ''),
      sqlVal(c.bannerUrl || ''),
      sqlVal(c.accentColor || '#152840'),
      sqlVal(JSON.stringify(c.highlights || [])),
      sqlVal(Boolean(c.brandIdentityEnabled)),
      c.brandIdentity ? sqlVal(JSON.stringify(c.brandIdentity)) : 'NULL',
      sqlVal(c.notes || ''),
      sqlDatetime(c.createdAt),
    ].join(', ')}) ON DUPLICATE KEY UPDATE name=VALUES(name), slug=VALUES(slug), token=VALUES(token), instagram_handle=VALUES(instagram_handle), display_name=VALUES(display_name), bio=VALUES(bio), avatar_url=VALUES(avatar_url), banner_url=VALUES(banner_url), highlights=VALUES(highlights), brand_identity_enabled=VALUES(brand_identity_enabled), brand_identity=VALUES(brand_identity);`
  );
}

lines.push('');

for (const cmp of db.campaigns || []) {
  lines.push(
    `INSERT INTO campaigns (id, client_id, title, subtitle, description, active, created_at) VALUES (${[
      sqlVal(cmp.id),
      sqlVal(cmp.clientId),
      sqlVal(cmp.title),
      sqlVal(cmp.subtitle || ''),
      sqlVal(cmp.description || ''),
      sqlVal(Boolean(cmp.active)),
      sqlDatetime(cmp.createdAt),
    ].join(', ')}) ON DUPLICATE KEY UPDATE title=VALUES(title), subtitle=VALUES(subtitle), description=VALUES(description), active=VALUES(active);`
  );
}

lines.push('');

for (const p of db.posts || []) {
  lines.push(
    `INSERT INTO posts (id, campaign_id, client_id, format, title, category, caption, scheduled_date, scheduled_time, high_res_url, status, publish_status, published_at, instagram_permalink, grid_order, created_at, updated_at) VALUES (${[
      sqlVal(p.id),
      sqlVal(p.campaignId),
      sqlVal(p.clientId),
      sqlVal(p.format || 'feed'),
      sqlVal(p.title || ''),
      sqlVal(p.category || ''),
      sqlVal(p.caption || ''),
      sqlVal(p.scheduledDate || null),
      sqlVal(p.scheduledTime || null),
      sqlVal(p.highResUrl || null),
      sqlVal(p.status || 'pending'),
      sqlVal(p.publishStatus || 'not_scheduled'),
      p.publishedAt ? sqlDatetime(p.publishedAt) : 'NULL',
      sqlVal(p.instagramPermalink || null),
      sqlVal(Number(p.gridOrder || 1)),
      sqlDatetime(p.createdAt),
      sqlDatetime(p.updatedAt),
    ].join(', ')}) ON DUPLICATE KEY UPDATE format=VALUES(format), title=VALUES(title), category=VALUES(category), caption=VALUES(caption), scheduled_date=VALUES(scheduled_date), scheduled_time=VALUES(scheduled_time), high_res_url=VALUES(high_res_url), status=VALUES(status), publish_status=VALUES(publish_status), published_at=VALUES(published_at), instagram_permalink=VALUES(instagram_permalink), grid_order=VALUES(grid_order);`
  );

  for (const m of p.media || []) {
    lines.push(
      `INSERT INTO post_media (id, post_id, url, kind, poster_url, sort_order) VALUES (${[
        sqlVal(m.id),
        sqlVal(p.id),
        sqlVal(m.url),
        sqlVal(m.kind || 'image'),
        sqlVal(m.posterUrl || null),
        sqlVal(Number(m.sortOrder || 0)),
      ].join(', ')}) ON DUPLICATE KEY UPDATE url=VALUES(url), kind=VALUES(kind), poster_url=VALUES(poster_url), sort_order=VALUES(sort_order);`
    );
  }

  for (const cm of p.comments || []) {
    lines.push(
      `INSERT INTO post_comments (id, post_id, author_name, author_role, action, text, attachments, created_at) VALUES (${[
        sqlVal(cm.id),
        sqlVal(p.id),
        sqlVal(cm.authorName || ''),
        sqlVal(cm.authorRole || 'client'),
        sqlVal(cm.action || 'comment'),
        sqlVal(cm.text || ''),
        sqlVal(JSON.stringify(cm.attachments || [])),
        sqlDatetime(cm.createdAt),
      ].join(', ')}) ON DUPLICATE KEY UPDATE text=VALUES(text), attachments=VALUES(attachments);`
    );
  }
}

lines.push('');

for (const r of db.creativeRequests || []) {
  lines.push(
    `INSERT INTO creative_requests (id, client_id, requester_name, title, format, quantity, goal, desired_date, priority, headline_text, briefing_details, cta, caption_ideas, reference_links, attachments, status, admin_notes, agency_response, linked_post_id, created_at, updated_at) VALUES (${[
      sqlVal(r.id),
      sqlVal(r.clientId),
      sqlVal(r.requesterName || ''),
      sqlVal(r.title || ''),
      sqlVal(r.format || 'feed'),
      sqlVal(Number(r.quantity || 1)),
      sqlVal(r.goal || 'vender'),
      sqlVal(r.desiredDate || null),
      sqlVal(r.priority || 'normal'),
      sqlVal(r.headlineText || ''),
      sqlVal(r.briefingDetails || ''),
      sqlVal(r.cta || ''),
      sqlVal(r.captionIdeas || ''),
      sqlVal(JSON.stringify(r.referenceLinks || [])),
      sqlVal(JSON.stringify(r.attachments || [])),
      sqlVal(r.status || 'new'),
      sqlVal(r.adminNotes || ''),
      sqlVal(r.agencyResponse || ''),
      sqlVal(r.linkedPostId || null),
      sqlDatetime(r.createdAt),
      sqlDatetime(r.updatedAt),
    ].join(', ')}) ON DUPLICATE KEY UPDATE status=VALUES(status), priority=VALUES(priority), admin_notes=VALUES(admin_notes), agency_response=VALUES(agency_response), linked_post_id=VALUES(linked_post_id), updated_at=VALUES(updated_at);`
  );
}

lines.push('', 'SET FOREIGN_KEY_CHECKS = 1;', '');
fs.writeFileSync(OUT_FILE, lines.join('\n'), 'utf8');

console.log(`SQL gerado com sucesso em: ${OUT_FILE}`);
console.log(
  `Exportados: ${(db.clients || []).length} cliente(s), ${(db.campaigns || []).length} campanha(s), ${(db.posts || []).length} publicação(ões), ${(db.creativeRequests || []).length} solicitação(ões).`
);
