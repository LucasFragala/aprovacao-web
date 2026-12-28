import type {
  Campaign,
  ClientProfile,
  CommentAttachment,
  CreativeRequest,
  MediaItem,
  PostComment,
  PostItem,
} from '../types';

const STORAGE_KEY = 'aprovacao_demo_db_v1';
const DEMO_ADMIN_TOKEN = 'demo_admin_session_active';

interface DemoDatabase {
  adminPassword: string;
  clients: ClientProfile[];
  campaigns: Campaign[];
  posts: PostItem[];
  creativeRequests: CreativeRequest[];
}

let memoryDb: DemoDatabase | null = null;
let loadPromise: Promise<DemoDatabase> | null = null;

function baseUrl(): string {
  const b = import.meta.env.BASE_URL || '/';
  return b.endsWith('/') ? b : `${b}/`;
}

function rewriteUploadUrls<T>(value: T): T {
  const base = baseUrl();
  if (base === '/') return value;
  if (typeof value === 'string') {
    if (value.startsWith('/uploads/')) {
      return `${base}${value.slice(1)}` as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteUploadUrls(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = rewriteUploadUrls(v);
    }
    return out as T;
  }
  return value;
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function slugify(str: string): string {
  return (
    String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `cliente-${Date.now().toString(36)}`
  );
}

function saveDb(db: DemoDatabase) {
  memoryDb = db;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Quota exceeded if user attached huge images — keep in memory for this session
  }
}

async function getDb(): Promise<DemoDatabase> {
  if (memoryDb) return memoryDb;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DemoDatabase;
        if (parsed && Array.isArray(parsed.clients)) {
          memoryDb = rewriteUploadUrls({
            adminPassword: parsed.adminPassword || 'admin123',
            clients: parsed.clients || [],
            campaigns: parsed.campaigns || [],
            posts: parsed.posts || [],
            creativeRequests: parsed.creativeRequests || [],
          });
          return memoryDb;
        }
      }
    } catch {
      // Fall through to seed fetch
    }

    const res = await fetch(`${baseUrl()}demo-db.json`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error('Não foi possível carregar a base de demonstração (demo-db.json).');
    }
    const seeded = (await res.json()) as DemoDatabase;
    const normalized = rewriteUploadUrls<DemoDatabase>({
      adminPassword: seeded.adminPassword || 'admin123',
      clients: seeded.clients || [],
      campaigns: seeded.campaigns || [],
      posts: seeded.posts || [],
      creativeRequests: seeded.creativeRequests || [],
    });
    saveDb(normalized);
    return normalized;
  })();

  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

export function resetDemoDatabase(): void {
  memoryDb = null;
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

export async function demoUploadFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ url: string; kind: 'image' | 'video'; name: string }> {
  onProgress?.(30);
  const isVideo = file.type.startsWith('video/');
  const url = await new Promise<string>((resolve, reject) => {
    if (isVideo) {
      resolve(URL.createObjectURL(file));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
  onProgress?.(100);
  return {
    url,
    kind: isVideo ? 'video' : 'image',
    name: file.name,
  };
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function demoRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const db = await getDb();
  const method = (init.method || 'GET').toUpperCase();
  const parsedUrl = new URL(path, 'http://demo.local');
  const pathname = parsedUrl.pathname;
  const qs = parsedUrl.searchParams;
  const body = parseBody(init);

  // Auth
  if (pathname === '/auth/login' && method === 'POST') {
    const pass = String(body.password || '');
    if (pass !== (db.adminPassword || 'admin123')) {
      throw new Error('Senha incorreta. Na demonstração, use: admin123');
    }
    return { token: DEMO_ADMIN_TOKEN } as T;
  }

  if (pathname === '/auth/verify' && method === 'GET') {
    return { ok: true } as T;
  }

  if (pathname === '/demo-link' && method === 'GET') {
    const first = db.clients[0];
    if (!first) throw new Error('Nenhum cliente cadastrado');
    return {
      slug: first.slug,
      token: first.token,
      url: `#/c/${first.slug}?t=${first.token}`,
    } as T;
  }

  // Portal: GET /portal/:slug
  const portalMatch = pathname.match(/^\/portal\/([^/]+)$/);
  if (portalMatch && method === 'GET') {
    const slug = decodeURIComponent(portalMatch[1]);
    const token = qs.get('t') || '';
    const client = db.clients.find((c) => c.slug === slug && c.token === token);
    if (!client) throw new Error('Link inválido ou expirado.');

    const campaigns = db.campaigns
      .filter((cmp) => cmp.clientId === client.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const reqCampId = qs.get('campaignId');
    const activeCampaign =
      campaigns.find((c) => c.id === reqCampId) ||
      campaigns.find((c) => c.active) ||
      campaigns[0] ||
      null;

    const posts = activeCampaign
      ? db.posts
          .filter((p) => p.campaignId === activeCampaign.id && p.clientId === client.id)
          .sort((a, b) => a.gridOrder - b.gridOrder)
          .map(
            ({
              highResUrl: _1,
              publishStatus: _2,
              publishedAt: _3,
              instagramPermalink: _4,
              ...pub
            }) => pub
          )
      : [];

    const { notes: _omitNotes, ...publicClient } = client;
    return { client: publicClient, campaigns, activeCampaign, posts } as T;
  }

  // Portal: POST /portal/:slug/posts/:postId/decision
  const decisionMatch = pathname.match(/^\/portal\/([^/]+)\/posts\/([^/]+)\/decision$/);
  if (decisionMatch && method === 'POST') {
    const slug = decodeURIComponent(decisionMatch[1]);
    const postId = decodeURIComponent(decisionMatch[2]);
    const token = qs.get('t') || '';
    const client = db.clients.find((c) => c.slug === slug && c.token === token);
    if (!client) throw new Error('Link inválido ou expirado.');

    const post = db.posts.find((p) => p.id === postId && p.clientId === client.id);
    if (!post) throw new Error('Publicação não encontrada.');

    const authorName = String(body.authorName || '').trim();
    const action = String(body.action || '') as PostComment['action'];
    const text = String(body.text || '').trim();
    const attachments = (Array.isArray(body.attachments) ? body.attachments : []) as CommentAttachment[];

    if (!authorName) throw new Error('Informe o seu nome antes de enviar.');
    if (action !== 'comment') {
      post.status = action as PostItem['status'];
    }
    post.updatedAt = new Date().toISOString();

    const comment: PostComment = {
      id: randomId('cmt'),
      postId: post.id,
      authorName,
      authorRole: 'client',
      action,
      text,
      attachments,
      createdAt: new Date().toISOString(),
    };
    post.comments.push(comment);
    saveDb(db);
    return { post, comment } as T;
  }

  // Portal: GET/POST /portal/:slug/requests
  const portalReqMatch = pathname.match(/^\/portal\/([^/]+)\/requests$/);
  if (portalReqMatch) {
    const slug = decodeURIComponent(portalReqMatch[1]);
    const token = qs.get('t') || '';
    const client = db.clients.find((c) => c.slug === slug && c.token === token);
    if (!client) throw new Error('Link inválido ou expirado.');

    if (method === 'GET') {
      const requests = db.creativeRequests
        .filter((r) => r.clientId === client.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map(({ adminNotes: _omit, ...pub }) => pub);
      return { requests } as T;
    }

    if (method === 'POST') {
      const now = new Date().toISOString();
      const created: CreativeRequest = {
        id: randomId('req'),
        clientId: client.id,
        requesterName: String(body.requesterName || '').trim(),
        title: String(body.title || '').trim(),
        format: (body.format as CreativeRequest['format']) || 'feed',
        quantity: Math.max(1, Number(body.quantity) || 1),
        goal: (body.goal as CreativeRequest['goal']) || 'outro',
        desiredDate: body.desiredDate ? String(body.desiredDate) : undefined,
        priority: (body.priority as CreativeRequest['priority']) || 'normal',
        headlineText: String(body.headlineText || '').trim(),
        briefingDetails: String(body.briefingDetails || '').trim(),
        cta: String(body.cta || '').trim(),
        captionIdeas: body.captionIdeas ? String(body.captionIdeas).trim() : undefined,
        referenceLinks: Array.isArray(body.referenceLinks)
          ? (body.referenceLinks as string[]).filter(Boolean)
          : [],
        attachments: (Array.isArray(body.attachments) ? body.attachments : []) as CommentAttachment[],
        status: 'new',
        adminNotes: '',
        agencyResponse: '',
        createdAt: now,
        updatedAt: now,
      };
      db.creativeRequests.unshift(created);
      saveDb(db);
      const { adminNotes: _omit, ...pub } = created;
      return { request: pub } as T;
    }
  }

  // Admin: Calendar
  if (pathname === '/admin/calendar' && method === 'GET') {
    const clientId = qs.get('clientId') || '';
    const campaignId = qs.get('campaignId') || '';
    let filteredPosts = [...db.posts];
    if (clientId) filteredPosts = filteredPosts.filter((p) => p.clientId === clientId);
    if (campaignId) filteredPosts = filteredPosts.filter((p) => p.campaignId === campaignId);
    filteredPosts.sort((a, b) => {
      const da = `${a.scheduledDate || '9999-99-99'} ${a.scheduledTime || '23:59'}`;
      const dbk = `${b.scheduledDate || '9999-99-99'} ${b.scheduledTime || '23:59'}`;
      if (da !== dbk) return da < dbk ? -1 : 1;
      return (a.gridOrder || 0) - (b.gridOrder || 0);
    });
    const campaigns = clientId
      ? db.campaigns.filter((c) => c.clientId === clientId)
      : db.campaigns;
    return { posts: filteredPosts, campaigns } as T;
  }

  // Admin: Requests
  if (pathname === '/admin/requests' && method === 'GET') {
    const clientId = qs.get('clientId') || '';
    const status = qs.get('status') || '';
    let list = [...db.creativeRequests];
    if (clientId) list = list.filter((r) => r.clientId === clientId);
    if (status) list = list.filter((r) => r.status === status);
    list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return { requests: list } as T;
  }

  const adminReqMatch = pathname.match(/^\/admin\/requests\/([^/]+)$/);
  if (adminReqMatch) {
    const rid = decodeURIComponent(adminReqMatch[1]);
    const idx = db.creativeRequests.findIndex((r) => r.id === rid);
    if (idx === -1) throw new Error('Solicitação não encontrada.');
    if (method === 'PUT') {
      const cur = db.creativeRequests[idx];
      db.creativeRequests[idx] = {
        ...cur,
        status: (body.status as CreativeRequest['status']) ?? cur.status,
        priority: (body.priority as CreativeRequest['priority']) ?? cur.priority,
        adminNotes: body.adminNotes !== undefined ? String(body.adminNotes) : cur.adminNotes,
        agencyResponse:
          body.agencyResponse !== undefined ? String(body.agencyResponse) : cur.agencyResponse,
        linkedPostId:
          body.linkedPostId !== undefined
            ? String(body.linkedPostId || '') || undefined
            : cur.linkedPostId,
        updatedAt: new Date().toISOString(),
      };
      saveDb(db);
      return { request: db.creativeRequests[idx] } as T;
    }
    if (method === 'DELETE') {
      db.creativeRequests.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  // Admin: Clients
  if (pathname === '/admin/clients' && method === 'GET') {
    return { clients: db.clients } as T;
  }
  if (pathname === '/admin/clients' && method === 'POST') {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('Nome do cliente é obrigatório.');
    const slug = slugify(String(body.slug || name));
    const now = new Date().toISOString();
    const client: ClientProfile = {
      id: randomId('cli'),
      name,
      slug: db.clients.some((c) => c.slug === slug) ? `${slug}-${Date.now().toString(36).slice(-3)}` : slug,
      token: randomId('tk'),
      instagramHandle: String(body.instagramHandle || slug).replace(/^@/, ''),
      displayName: String(body.displayName || name),
      businessCategory: String(body.businessCategory || ''),
      bio: String(body.bio || ''),
      bioLink: String(body.bioLink || ''),
      avatarUrl: String(body.avatarUrl || ''),
      bannerUrl: String(body.bannerUrl || ''),
      accentColor: String(body.accentColor || '#152840'),
      highlights: (Array.isArray(body.highlights) ? body.highlights : []) as ClientProfile['highlights'],
      brandIdentityEnabled: Boolean(body.brandIdentityEnabled),
      brandIdentity: (body.brandIdentity as ClientProfile['brandIdentity']) ?? null,
      notes: String(body.notes || ''),
      createdAt: now,
    };
    db.clients.unshift(client);
    db.campaigns.unshift({
      id: randomId('cmp'),
      clientId: client.id,
      title: 'Janeiro 2027',
      subtitle: 'Aprovação do grid de janeiro',
      description: 'Revise as publicações e decida cada peça.',
      active: true,
      createdAt: now,
    });
    saveDb(db);
    return { client } as T;
  }

  const clientMatch = pathname.match(/^\/admin\/clients\/([^/]+)$/);
  if (clientMatch) {
    const cid = decodeURIComponent(clientMatch[1]);
    const idx = db.clients.findIndex((c) => c.id === cid);
    if (idx === -1) throw new Error('Cliente não encontrado.');
    if (method === 'PUT') {
      db.clients[idx] = { ...db.clients[idx], ...(body as Partial<ClientProfile>), id: cid };
      saveDb(db);
      return { client: db.clients[idx] } as T;
    }
    if (method === 'DELETE') {
      db.clients.splice(idx, 1);
      db.campaigns = db.campaigns.filter((c) => c.clientId !== cid);
      db.posts = db.posts.filter((p) => p.clientId !== cid);
      db.creativeRequests = db.creativeRequests.filter((r) => r.clientId !== cid);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  const regenMatch = pathname.match(/^\/admin\/clients\/([^/]+)\/regenerate-token$/);
  if (regenMatch && method === 'POST') {
    const cid = decodeURIComponent(regenMatch[1]);
    const client = db.clients.find((c) => c.id === cid);
    if (!client) throw new Error('Cliente não encontrado.');
    client.token = randomId('tk');
    saveDb(db);
    return { client } as T;
  }

  // Admin: Campaigns
  const clientCampMatch = pathname.match(/^\/admin\/clients\/([^/]+)\/campaigns$/);
  if (clientCampMatch) {
    const cid = decodeURIComponent(clientCampMatch[1]);
    if (method === 'GET') {
      const campaigns = db.campaigns
        .filter((c) => c.clientId === cid)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return { campaigns } as T;
    }
    if (method === 'POST') {
      const campaign: Campaign = {
        id: randomId('cmp'),
        clientId: cid,
        title: String(body.title || 'Nova Campanha').trim(),
        subtitle: String(body.subtitle || '').trim(),
        description: String(body.description || '').trim(),
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.campaigns.unshift(campaign);
      saveDb(db);
      return { campaign } as T;
    }
  }

  const storageMatch = pathname.match(/^\/admin\/campaigns\/([^/]+)\/storage$/);
  if (storageMatch && method === 'GET') {
    const cmpId = decodeURIComponent(storageMatch[1]);
    const campPosts = db.posts.filter((p) => p.campaignId === cmpId);
    return {
      campaignId: cmpId,
      postsCount: campPosts.length,
      filesCount: campPosts.reduce((sum, p) => sum + p.media.length, 0),
      totalBytes: campPosts.length * 1_200_000,
    } as T;
  }

  const campMatch = pathname.match(/^\/admin\/campaigns\/([^/]+)$/);
  if (campMatch) {
    const cmpId = decodeURIComponent(campMatch[1]);
    const idx = db.campaigns.findIndex((c) => c.id === cmpId);
    if (idx === -1) throw new Error('Campanha não encontrada.');
    if (method === 'PUT') {
      db.campaigns[idx] = { ...db.campaigns[idx], ...(body as Partial<Campaign>), id: cmpId };
      saveDb(db);
      return { campaign: db.campaigns[idx] } as T;
    }
    if (method === 'DELETE') {
      db.campaigns.splice(idx, 1);
      db.posts = db.posts.filter((p) => p.campaignId !== cmpId);
      saveDb(db);
      return { ok: true, deletedFilesCount: 0, freedBytes: 0 } as T;
    }
  }

  // Admin: Reorder posts
  const reorderMatch = pathname.match(/^\/admin\/campaigns\/([^/]+)\/reorder$/);
  if (reorderMatch && method === 'POST') {
    const cmpId = decodeURIComponent(reorderMatch[1]);
    const ids = (Array.isArray(body.orderedPostIds) ? body.orderedPostIds : []) as string[];
    ids.forEach((pid, index) => {
      const p = db.posts.find((item) => item.id === pid && item.campaignId === cmpId);
      if (p) p.gridOrder = index + 1;
    });
    saveDb(db);
    return { ok: true } as T;
  }

  // Admin: Posts
  const campPostsMatch = pathname.match(/^\/admin\/campaigns\/([^/]+)\/posts$/);
  if (campPostsMatch) {
    const cmpId = decodeURIComponent(campPostsMatch[1]);
    const camp = db.campaigns.find((c) => c.id === cmpId);
    if (!camp) throw new Error('Campanha não encontrada.');
    if (method === 'GET') {
      const posts = db.posts
        .filter((p) => p.campaignId === cmpId)
        .sort((a, b) => a.gridOrder - b.gridOrder);
      return { posts } as T;
    }
    if (method === 'POST') {
      const existing = db.posts.filter((p) => p.campaignId === cmpId);
      const maxOrder = existing.reduce((m, p) => Math.max(m, p.gridOrder), 0);
      const now = new Date().toISOString();
      const media = ((Array.isArray(body.media) ? body.media : []) as Omit<MediaItem, 'id'>[]).map(
        (m, i) => ({
          id: randomId('med'),
          url: m.url,
          kind: m.kind === 'video' ? ('video' as const) : ('image' as const),
          posterUrl: m.posterUrl,
          sortOrder: i,
        })
      );
      const post: PostItem = {
        id: randomId('post'),
        campaignId: cmpId,
        clientId: camp.clientId,
        format: (body.format as PostItem['format']) || 'feed',
        title: String(body.title || 'Nova Publicação').trim(),
        category: String(body.category || '').trim().toUpperCase(),
        caption: String(body.caption || ''),
        scheduledDate: String(body.scheduledDate || new Date().toISOString().slice(0, 10)),
        scheduledTime: body.scheduledTime ? String(body.scheduledTime) : '18:00',
        highResUrl: body.highResUrl ? String(body.highResUrl).trim() : undefined,
        status: 'pending',
        publishStatus: (body.publishStatus as PostItem['publishStatus']) || 'not_scheduled',
        instagramPermalink: body.instagramPermalink ? String(body.instagramPermalink).trim() : undefined,
        gridOrder: maxOrder + 1,
        media,
        comments: [],
        createdAt: now,
        updatedAt: now,
      };
      db.posts.push(post);
      saveDb(db);
      return { post } as T;
    }
  }

  const postMatch = pathname.match(/^\/admin\/posts\/([^/]+)$/);
  if (postMatch) {
    const pid = decodeURIComponent(postMatch[1]);
    const idx = db.posts.findIndex((p) => p.id === pid);
    if (idx === -1) throw new Error('Publicação não encontrada.');
    if (method === 'PUT') {
      const cur = db.posts[idx];
      const nowIso = new Date().toISOString();
      const updated: PostItem = {
        ...cur,
        format: (body.format as PostItem['format']) ?? cur.format,
        title: body.title !== undefined ? String(body.title).trim() : cur.title,
        category: body.category !== undefined ? String(body.category).trim().toUpperCase() : cur.category,
        caption: body.caption !== undefined ? String(body.caption) : cur.caption,
        scheduledDate: body.scheduledDate !== undefined ? String(body.scheduledDate) : cur.scheduledDate,
        scheduledTime: body.scheduledTime !== undefined ? String(body.scheduledTime) : cur.scheduledTime,
        highResUrl:
          body.highResUrl !== undefined ? String(body.highResUrl || '').trim() || undefined : cur.highResUrl,
        status: (body.status as PostItem['status']) ?? cur.status,
        publishStatus: (body.publishStatus as PostItem['publishStatus']) ?? cur.publishStatus,
        publishedAt:
          body.publishStatus === 'published' && cur.publishStatus !== 'published'
            ? nowIso
            : body.publishStatus && body.publishStatus !== 'published'
            ? undefined
            : cur.publishedAt,
        instagramPermalink:
          body.instagramPermalink !== undefined
            ? String(body.instagramPermalink || '').trim() || undefined
            : cur.instagramPermalink,
        media: Array.isArray(body.media)
          ? (body.media as MediaItem[]).map((m, i) => ({
              id: m.id || randomId('med'),
              url: m.url,
              kind: m.kind === 'video' ? 'video' : 'image',
              posterUrl: m.posterUrl,
              sortOrder: i,
            }))
          : cur.media,
        updatedAt: nowIso,
      };
      if (body.revisionNote && String(body.revisionNote).trim()) {
        updated.comments = [
          ...cur.comments,
          {
            id: randomId('cmt'),
            postId: pid,
            authorName: 'Agência (Revisão)',
            authorRole: 'admin',
            action: 'revised',
            text: String(body.revisionNote).trim(),
            attachments: [],
            createdAt: nowIso,
          },
        ];
      }
      db.posts[idx] = updated;
      saveDb(db);
      return { post: updated } as T;
    }
    if (method === 'DELETE') {
      db.posts.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  throw new Error(`Ação não disponível no modo demo estático (${method} ${pathname}).`);
}
