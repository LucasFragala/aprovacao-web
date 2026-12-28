import type {
  Campaign,
  ClientPortalPayload,
  ClientProfile,
  CommentAttachment,
  CreativeRequest,
  CreativeRequestFormat,
  CreativeRequestGoal,
  CreativeRequestPriority,
  CreativeRequestStatus,
  MediaItem,
  PostComment,
  PostFormat,
  PostItem,
  PostStatus,
  PublishStatus,
} from '../types';

import { demoRequest, demoUploadFile } from './demoBackend';

const API_BASE = '/api';

export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export function buildClientPortalUrl(
  slug: string,
  token: string,
  opts?: { campaignId?: string; view?: 'identidade' | 'solicitar' }
): string {
  const qs = new URLSearchParams({ t: token });
  if (opts?.campaignId) qs.set('campaignId', opts.campaignId);
  if (opts?.view) qs.set('view', opts.view);
  const rel = `/c/${slug}?${qs.toString()}`;
  if (IS_DEMO_MODE) {
    const base = import.meta.env.BASE_URL || '/';
    const normBase = base.endsWith('/') ? base : `${base}/`;
    return `${window.location.origin}${normBase}#${rel}`;
  }
  return `${window.location.origin}${rel}`;
}

function getAdminToken(): string | null {
  if (IS_DEMO_MODE) {
    return localStorage.getItem('aprovacao_admin_token') || 'demo_admin_session_active';
  }
  return localStorage.getItem('aprovacao_admin_token');
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem('aprovacao_admin_token', token);
  else localStorage.removeItem('aprovacao_admin_token');
}

export function hasAdminToken(): boolean {
  return Boolean(getAdminToken());
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (IS_DEMO_MODE) {
    return demoRequest<T>(path, init);
  }
  const headers = new Headers(init.headers);
  const adminToken = getAdminToken();
  if (adminToken) {
    headers.set('Authorization', `Bearer ${adminToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Resposta inválida do servidor (${res.status})`);
  }

  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || `Erro HTTP ${res.status}`;
    if (res.status === 401 && path.startsWith('/admin')) {
      setAdminToken(null);
    }
    throw new Error(msg);
  }

  return data as T;
}

// ---------- Auth ----------
export async function adminLogin(password: string): Promise<{ token: string }> {
  const res = await request<{ token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  setAdminToken(res.token);
  return res;
}

export async function adminVerify(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/auth/verify');
}

// ---------- Uploads (Admin or Client adjustment attachments, with real progress %) ----------
export async function uploadFile(
  file: File,
  opts?: { clientSlug?: string; clientToken?: string; onProgress?: (pct: number) => void }
): Promise<{ url: string; kind: 'image' | 'video'; name: string }> {
  if (IS_DEMO_MODE) {
    return demoUploadFile(file, opts?.onProgress);
  }
  const form = new FormData();
  form.append('file', file);
  const qs =
    opts?.clientSlug && opts?.clientToken
      ? `?slug=${encodeURIComponent(opts.clientSlug)}&t=${encodeURIComponent(opts.clientToken)}`
      : '';

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/upload${qs}`);
    const adminToken = getAdminToken();
    if (adminToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${adminToken}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && opts?.onProgress) {
        opts.onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) {
        resolve(data as { url: string; kind: 'image' | 'video'; name: string });
      } else {
        const msg =
          data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
            ? (data as { error: string }).error
            : `Erro no upload (HTTP ${xhr.status})`;
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => {
      reject(new Error('Falha de conexão durante o upload. Verifique o tamanho do arquivo e tente novamente.'));
    };
    xhr.send(form);
  });
}

// ---------- Client Portal (Public via slug + token) ----------
export async function fetchClientPortal(
  slug: string,
  token: string,
  campaignId?: string
): Promise<ClientPortalPayload> {
  const qs = new URLSearchParams({ t: token });
  if (campaignId) qs.set('campaignId', campaignId);
  return request<ClientPortalPayload>(`/portal/${encodeURIComponent(slug)}?${qs.toString()}`);
}

export async function submitClientDecision(params: {
  slug: string;
  token: string;
  postId: string;
  authorName: string;
  action: 'approved' | 'changes_requested' | 'rejected' | 'comment';
  text: string;
  attachments: CommentAttachment[];
}): Promise<{ post: PostItem; comment: PostComment }> {
  return request<{ post: PostItem; comment: PostComment }>(
    `/portal/${encodeURIComponent(params.slug)}/posts/${encodeURIComponent(params.postId)}/decision?t=${encodeURIComponent(params.token)}`,
    {
      method: 'POST',
      body: JSON.stringify({
        authorName: params.authorName,
        action: params.action,
        text: params.text,
        attachments: params.attachments,
      }),
    }
  );
}

// ---------- Client Portal: Creative Requests (Briefings) ----------
export async function fetchClientCreativeRequests(
  slug: string,
  token: string
): Promise<{ requests: CreativeRequest[] }> {
  return request<{ requests: CreativeRequest[] }>(
    `/portal/${encodeURIComponent(slug)}/requests?t=${encodeURIComponent(token)}`
  );
}

export async function createClientCreativeRequest(params: {
  slug: string;
  token: string;
  requesterName: string;
  title: string;
  format: CreativeRequestFormat;
  quantity: number;
  goal: CreativeRequestGoal;
  desiredDate?: string;
  priority: CreativeRequestPriority;
  headlineText: string;
  briefingDetails: string;
  cta: string;
  captionIdeas?: string;
  referenceLinks: string[];
  attachments: CommentAttachment[];
}): Promise<{ request: CreativeRequest }> {
  const { slug, token, ...body } = params;
  return request<{ request: CreativeRequest }>(
    `/portal/${encodeURIComponent(slug)}/requests?t=${encodeURIComponent(token)}`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

// ---------- Admin: Clients ----------
export async function fetchAdminClients(): Promise<{ clients: ClientProfile[] }> {
  return request<{ clients: ClientProfile[] }>('/admin/clients');
}

export async function createClient(payload: Partial<ClientProfile>): Promise<{ client: ClientProfile }> {
  return request<{ client: ClientProfile }>('/admin/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateClient(
  id: string,
  payload: Partial<ClientProfile>
): Promise<{ client: ClientProfile }> {
  return request<{ client: ClientProfile }>(`/admin/clients/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function regenerateClientToken(id: string): Promise<{ client: ClientProfile }> {
  return request<{ client: ClientProfile }>(`/admin/clients/${encodeURIComponent(id)}/regenerate-token`, {
    method: 'POST',
  });
}

export async function deleteClient(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/admin/clients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ---------- Admin: Campaigns ----------
export async function fetchAdminCampaigns(clientId: string): Promise<{ campaigns: Campaign[] }> {
  return request<{ campaigns: Campaign[] }>(`/admin/clients/${encodeURIComponent(clientId)}/campaigns`);
}

export async function createCampaign(
  clientId: string,
  payload: Partial<Campaign>
): Promise<{ campaign: Campaign }> {
  return request<{ campaign: Campaign }>(`/admin/clients/${encodeURIComponent(clientId)}/campaigns`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCampaign(
  campaignId: string,
  payload: Partial<Campaign>
): Promise<{ campaign: Campaign }> {
  return request<{ campaign: Campaign }>(`/admin/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteCampaign(
  campaignId: string,
  purgeFiles = false
): Promise<{ ok: boolean; deletedFilesCount?: number; freedBytes?: number }> {
  const qs = purgeFiles ? '?purgeFiles=1' : '';
  return request<{ ok: boolean; deletedFilesCount?: number; freedBytes?: number }>(
    `/admin/campaigns/${encodeURIComponent(campaignId)}${qs}`,
    {
      method: 'DELETE',
    }
  );
}

export async function fetchCampaignStorage(campaignId: string): Promise<{
  campaignId: string;
  postsCount: number;
  filesCount: number;
  totalBytes: number;
}> {
  return request(`/admin/campaigns/${encodeURIComponent(campaignId)}/storage`);
}

export async function downloadCampaignBackup(
  campaignId: string,
  fallbackName = 'backup-mes.zip'
): Promise<{ filename: string; sizeBytes: number }> {
  if (IS_DEMO_MODE) {
    throw new Error('O download de backup .zip completo requer o servidor Node ou HostGator (PHP).');
  }
  const headers = new Headers();
  const adminToken = getAdminToken();
  if (adminToken) headers.set('Authorization', `Bearer ${adminToken}`);

  const res = await fetch(`${API_BASE}/admin/campaigns/${encodeURIComponent(campaignId)}/backup`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    let msg = `Erro ao gerar backup (HTTP ${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const disp = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(disp);
  const filename = match ? match[1] : fallbackName;

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

  return { filename, sizeBytes: blob.size };
}

export async function restoreCampaignBackup(
  clientId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ campaign: Campaign; postsRestored: number; filesRestored: number }> {
  if (IS_DEMO_MODE) {
    throw new Error('A restauração de backup .zip requer o servidor Node ou HostGator (PHP).');
  }
  const form = new FormData();
  form.append('file', file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/admin/clients/${encodeURIComponent(clientId)}/campaigns/restore`);
    const adminToken = getAdminToken();
    if (adminToken) xhr.setRequestHeader('Authorization', `Bearer ${adminToken}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) {
        resolve(data as { campaign: Campaign; postsRestored: number; filesRestored: number });
      } else {
        const msg =
          data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
            ? (data as { error: string }).error
            : `Erro ao restaurar backup (HTTP ${xhr.status})`;
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Falha de conexão ao restaurar o arquivo de backup.'));
    xhr.send(form);
  });
}

// ---------- Admin: Calendar ----------
export async function fetchAdminCalendar(params?: {
  clientId?: string;
  campaignId?: string;
  month?: string;
}): Promise<{ posts: PostItem[]; campaigns: Campaign[] }> {
  const qs = new URLSearchParams();
  if (params?.clientId) qs.set('clientId', params.clientId);
  if (params?.campaignId) qs.set('campaignId', params.campaignId);
  if (params?.month) qs.set('month', params.month);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<{ posts: PostItem[]; campaigns: Campaign[] }>(`/admin/calendar${suffix}`);
}

// ---------- Admin: Posts ----------
export async function fetchAdminPosts(campaignId: string): Promise<{ posts: PostItem[] }> {
  return request<{ posts: PostItem[] }>(`/admin/campaigns/${encodeURIComponent(campaignId)}/posts`);
}

export async function createPost(
  campaignId: string,
  payload: {
    format: PostFormat;
    title: string;
    category: string;
    caption: string;
    scheduledDate: string;
    scheduledTime?: string;
    highResUrl?: string;
    publishStatus?: PublishStatus;
    instagramPermalink?: string;
    media: Omit<MediaItem, 'id'>[];
  }
): Promise<{ post: PostItem }> {
  return request<{ post: PostItem }>(`/admin/campaigns/${encodeURIComponent(campaignId)}/posts`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePost(
  postId: string,
  payload: Partial<{
    format: PostFormat;
    title: string;
    category: string;
    caption: string;
    scheduledDate: string;
    scheduledTime: string;
    highResUrl: string;
    status: PostStatus;
    publishStatus: PublishStatus;
    publishedAt: string | null;
    instagramPermalink: string;
    gridOrder: number;
    media: Omit<MediaItem, 'id'>[];
    revisionNote: string;
  }>
): Promise<{ post: PostItem }> {
  return request<{ post: PostItem }>(`/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function reorderPosts(campaignId: string, orderedPostIds: string[]): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/admin/campaigns/${encodeURIComponent(campaignId)}/reorder`, {
    method: 'POST',
    body: JSON.stringify({ orderedPostIds }),
  });
}

export async function deletePost(postId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}

export async function fetchDemoLink(): Promise<{ slug: string; token: string; url: string } | null> {
  try {
    return await request<{ slug: string; token: string; url: string }>('/demo-link');
  } catch {
    return null;
  }
}

// ---------- Admin: Creative Requests (Caixa de Solicitações) ----------
export async function fetchAdminCreativeRequests(params?: {
  clientId?: string;
  status?: CreativeRequestStatus;
}): Promise<{ requests: CreativeRequest[] }> {
  const qs = new URLSearchParams();
  if (params?.clientId) qs.set('clientId', params.clientId);
  if (params?.status) qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<{ requests: CreativeRequest[] }>(`/admin/requests${suffix}`);
}

export async function updateAdminCreativeRequest(
  requestId: string,
  payload: Partial<{
    status: CreativeRequestStatus;
    priority: CreativeRequestPriority;
    adminNotes: string;
    agencyResponse: string;
    linkedPostId: string | null;
  }>
): Promise<{ request: CreativeRequest }> {
  return request<{ request: CreativeRequest }>(`/admin/requests/${encodeURIComponent(requestId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminCreativeRequest(requestId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/admin/requests/${encodeURIComponent(requestId)}`, {
    method: 'DELETE',
  });
}
