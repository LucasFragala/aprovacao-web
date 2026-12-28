import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Film,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Inbox,
  Layers,
  List as ListIcon,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Campaign,
  ClientProfile,
  CreativeRequest,
  HighlightItem,
  MediaItem,
  PostFormat,
  PostItem,
  PostStatus,
  PublishStatus,
} from '../types';
import {
  adminVerify,
  buildClientPortalUrl,
  createCampaign,
  createClient,
  createPost,
  deleteCampaign,
  deleteClient,
  deletePost,
  downloadCampaignBackup,
  fetchAdminCalendar,
  fetchAdminCampaigns,
  fetchAdminClients,
  fetchAdminCreativeRequests,
  fetchAdminPosts,
  fetchCampaignStorage,
  hasAdminToken,
  regenerateClientToken,
  reorderPosts,
  restoreCampaignBackup,
  setAdminToken,
  updateAdminCreativeRequest,
  updateCampaign,
  updateClient,
  updatePost,
  uploadFile,
} from '../lib/api';
import { AdminMediaUploader } from '../components/AdminMediaUploader';
import {
  AdminCalendarView,
  PostPublishingKitModal,
  PUBLISH_STATUS_META,
} from '../components/AdminCalendarView';
import { AdminCreativeRequestsView } from '../components/AdminCreativeRequestsView';
import { InstagramPhoneMockup } from '../components/InstagramPhoneMockup';
import { BrandIdentityEditorModal } from '../components/BrandIdentityEditorModal';

const STATUS_BADGE: Record<PostStatus, { label: string; cls: string }> = {
  pending: { label: 'Pendente', cls: 'bg-neutral-100 text-neutral-700 border-neutral-200' },
  approved: { label: 'Aprovado', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  changes_requested: { label: 'Com ajustes', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  rejected: { label: 'Reprovado', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const FORMAT_META: Record<PostFormat, { label: string; icon: React.ReactNode }> = {
  feed: { label: 'Feed', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  carousel: { label: 'Carrossel', icon: <Layers className="w-3.5 h-3.5" /> },
  reels: { label: 'Reels', icon: <Film className="w-3.5 h-3.5" /> },
  story: { label: 'Story', icon: <Smartphone className="w-3.5 h-3.5" /> },
};

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);

  // Core state
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [activeClientId, setActiveClientId] = useState<string | null>(null);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showPreviewPhone, setShowPreviewPhone] = useState(true);

  // Calendar views, Creative Requests Inbox & Publishing Kit state
  const [adminSection, setAdminSection] = useState<'client' | 'global_calendar' | 'global_requests'>('client');
  const [clientViewMode, setClientViewMode] = useState<'list' | 'calendar' | 'requests'>('list');
  const [clientCalendarScope, setClientCalendarScope] = useState<'campaign' | 'all_campaigns'>('campaign');
  const [globalCalendarPosts, setGlobalCalendarPosts] = useState<PostItem[]>([]);
  const [globalCalendarCampaigns, setGlobalCalendarCampaigns] = useState<Campaign[]>([]);
  const [loadingGlobalCalendar, setLoadingGlobalCalendar] = useState(false);
  const [clientAllPosts, setClientAllPosts] = useState<PostItem[]>([]);
  const [loadingClientAllPosts, setLoadingClientAllPosts] = useState(false);
  const [creativeRequests, setCreativeRequests] = useState<CreativeRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [sourceRequestForPost, setSourceRequestForPost] = useState<CreativeRequest | null>(null);
  const [defaultPostDate, setDefaultPostDate] = useState<string | undefined>(undefined);
  const [publishingKitPost, setPublishingKitPost] = useState<PostItem | null>(null);

  // Modals
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientProfile | null>(null);
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [togglingBrand, setTogglingBrand] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restorePct, setRestorePct] = useState(0);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  // Auth guard
  useEffect(() => {
    if (!hasAdminToken()) {
      navigate('/admin/login', { replace: true });
      return;
    }
    adminVerify()
      .then(() => setAuthChecked(true))
      .catch(() => {
        setAdminToken(null);
        navigate('/admin/login', { replace: true });
      });
  }, [navigate]);

  const loadClients = useCallback(async () => {
    const res = await fetchAdminClients();
    setClients(res.clients);
    setActiveClientId((prev) =>
      prev && res.clients.some((c) => c.id === prev) ? prev : res.clients[0]?.id || null
    );
  }, []);

  const loadCreativeRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const res = await fetchAdminCreativeRequests();
      setCreativeRequests(res.requests);
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    if (authChecked) {
      loadClients();
      loadCreativeRequests();
    }
  }, [authChecked, loadClients, loadCreativeRequests]);

  const activeClient = useMemo(
    () => clients.find((c) => c.id === activeClientId) || null,
    [clients, activeClientId]
  );

  // Load campaigns when client changes
  const loadCampaigns = useCallback(async (clientId: string) => {
    const res = await fetchAdminCampaigns(clientId);
    setCampaigns(res.campaigns);
    setActiveCampaignId((prev) =>
      prev && res.campaigns.some((c) => c.id === prev) ? prev : res.campaigns[0]?.id || null
    );
  }, []);

  useEffect(() => {
    if (activeClientId) {
      loadCampaigns(activeClientId);
    } else {
      setCampaigns([]);
      setActiveCampaignId(null);
      setPosts([]);
    }
  }, [activeClientId, loadCampaigns]);

  // Load posts when campaign changes
  const loadPosts = useCallback(async (campaignId: string) => {
    setLoadingPosts(true);
    try {
      const res = await fetchAdminPosts(campaignId);
      setPosts(res.posts);
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    if (activeCampaignId) loadPosts(activeCampaignId);
    else setPosts([]);
  }, [activeCampaignId, loadPosts]);

  // Load global calendar (all clients)
  const loadGlobalCalendar = useCallback(async () => {
    setLoadingGlobalCalendar(true);
    try {
      const res = await fetchAdminCalendar();
      setGlobalCalendarPosts(res.posts);
      setGlobalCalendarCampaigns(res.campaigns);
    } finally {
      setLoadingGlobalCalendar(false);
    }
  }, []);

  useEffect(() => {
    if (authChecked && adminSection === 'global_calendar') {
      loadGlobalCalendar();
    }
  }, [authChecked, adminSection, loadGlobalCalendar]);

  // Load all campaigns posts for active client when scope = all_campaigns
  const loadClientAllPosts = useCallback(async (clientId: string) => {
    setLoadingClientAllPosts(true);
    try {
      const res = await fetchAdminCalendar({ clientId });
      setClientAllPosts(res.posts);
    } finally {
      setLoadingClientAllPosts(false);
    }
  }, []);

  useEffect(() => {
    if (
      authChecked &&
      adminSection === 'client' &&
      clientViewMode === 'calendar' &&
      clientCalendarScope === 'all_campaigns' &&
      activeClientId
    ) {
      loadClientAllPosts(activeClientId);
    }
  }, [authChecked, adminSection, clientViewMode, clientCalendarScope, activeClientId, loadClientAllPosts]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.instagramHandle.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeCampaignId) || null,
    [campaigns, activeCampaignId]
  );

  const clientPortalUrl = activeClient
    ? buildClientPortalUrl(activeClient.slug, activeClient.token, {
        campaignId: activeCampaign?.id,
      })
    : '';

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, changes_requested: 0, rejected: 0 };
    for (const p of posts) c[p.status] += 1;
    return c;
  }, [posts]);

  const newRequestsCountByClient = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of creativeRequests) {
      if (r.status === 'new') {
        map.set(r.clientId, (map.get(r.clientId) || 0) + 1);
      }
    }
    return map;
  }, [creativeRequests]);

  const totalNewRequestsCount = useMemo(
    () => creativeRequests.filter((r) => r.status === 'new').length,
    [creativeRequests]
  );

  const activeClientRequests = useMemo(
    () => (activeClientId ? creativeRequests.filter((r) => r.clientId === activeClientId) : []),
    [creativeRequests, activeClientId]
  );

  const handleRequestUpdated = useCallback((updated: CreativeRequest) => {
    setCreativeRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  }, []);

  const handleRequestDeleted = useCallback((requestId: string) => {
    setCreativeRequests((prev) => prev.filter((r) => r.id !== requestId));
  }, []);

  const handleCreatePostFromRequest = useCallback(
    async (req: CreativeRequest) => {
      if (req.clientId !== activeClientId) {
        setAdminSection('client');
        setActiveClientId(req.clientId);
        const campsRes = await fetchAdminCampaigns(req.clientId);
        setCampaigns(campsRes.campaigns);
        const targetCamp = campsRes.campaigns[0] || null;
        setActiveCampaignId(targetCamp?.id || null);
        if (!targetCamp) {
          showToast('Crie uma campanha/mês para este cliente antes de gerar a publicação.');
          return;
        }
      } else if (!activeCampaign) {
        showToast('Crie uma campanha/mês para este cliente antes de gerar a publicação.');
        return;
      }
      setEditingPost(null);
      setDefaultPostDate(req.desiredDate || undefined);
      setSourceRequestForPost(req);
      setPostModalOpen(true);
    },
    [activeClientId, activeCampaign]
  );

  const handleCopyLink = async () => {
    if (!clientPortalUrl) return;
    try {
      await navigator.clipboard.writeText(clientPortalUrl);
      setCopiedLink(true);
      showToast('Link exclusivo do cliente copiado!');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Copie o link manualmente pela barra de endereço.');
    }
  };

  const handleMovePost = async (index: number, dir: -1 | 1) => {
    if (!activeCampaignId) return;
    const target = index + dir;
    if (target < 0 || target >= posts.length) return;
    const copy = [...posts];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const reordered = copy.map((p, i) => ({ ...p, gridOrder: i + 1 }));
    setPosts(reordered);
    await reorderPosts(
      activeCampaignId,
      reordered.map((p) => p.id)
    );
  };

  const handleDeletePost = async (post: PostItem) => {
    if (!window.confirm(`Excluir a publicação "${post.title}"?`)) return;
    await deletePost(post.id);
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
    setGlobalCalendarPosts((prev) => prev.filter((p) => p.id !== post.id));
    setClientAllPosts((prev) => prev.filter((p) => p.id !== post.id));
    showToast('Publicação removida.');
  };

  const handleSyncUpdatedPost = useCallback((updated: PostItem) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setGlobalCalendarPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setClientAllPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setPublishingKitPost((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const handleLogout = () => {
    setAdminToken(null);
    navigate('/admin/login');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-neutral-500">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col lg:flex-row">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-neutral-950 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Left Sidebar: Base de Clientes */}
      <aside className="w-full lg:w-[290px] bg-white border-b lg:border-b-0 lg:border-r border-neutral-200 flex flex-col shrink-0 lg:h-screen lg:sticky lg:top-0">
        <div className="p-5 border-b border-neutral-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-neutral-950 text-white flex items-center justify-center font-bold text-sm">
                AP
              </div>
              <div>
                <h1 className="text-sm font-extrabold text-neutral-950 leading-tight">
                  Painel ADM
                </h1>
                <p className="text-[11px] text-neutral-500">Aprovação de Artes</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              className="p-2 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingClient(null);
              setClientModalOpen(true);
            }}
            className="mt-4 w-full py-2.5 px-3.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar novo cliente</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSection('global_calendar')}
            className={`mt-2.5 w-full py-2.5 px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border transition ${
              adminSection === 'global_calendar'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-blue-50/70 hover:bg-blue-50 text-blue-800 border-blue-200/80'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4" />
              <span>Calendário Geral</span>
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                adminSection === 'global_calendar'
                  ? 'bg-white/20 text-white'
                  : 'bg-blue-100 text-blue-700'
              }`}
            >
              Todos
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminSection('global_requests');
              loadCreativeRequests();
            }}
            className={`mt-2 w-full py-2.5 px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border transition ${
              adminSection === 'global_requests'
                ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                : 'bg-violet-50/70 hover:bg-violet-50 text-violet-900 border-violet-200/80'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Inbox className="w-4 h-4" />
              <span>Caixa de Solicitações</span>
            </span>
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                adminSection === 'global_requests'
                  ? 'bg-white/20 text-white'
                  : totalNewRequestsCount > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-violet-100 text-violet-700'
              }`}
            >
              {totalNewRequestsCount > 0 ? `${totalNewRequestsCount} nova(s)` : creativeRequests.length}
            </span>
          </button>

          <div className="relative mt-3">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Buscar cliente..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-neutral-100 text-xs text-neutral-800 placeholder:text-neutral-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-200"
            />
          </div>
        </div>

        <div className="p-3 flex-1 overflow-y-auto space-y-1">
          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Users className="w-3 h-3" />
            <span>Base de Clientes ({clients.length})</span>
          </p>
          {filteredClients.length === 0 ? (
            <p className="px-3 py-6 text-xs text-neutral-400 text-center">
              Nenhum cliente encontrado.
            </p>
          ) : (
            filteredClients.map((c) => {
              const isSelected = adminSection === 'client' && c.id === activeClientId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setAdminSection('client');
                    setActiveClientId(c.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                    isSelected
                      ? 'bg-neutral-950 text-white shadow-sm'
                      : 'hover:bg-neutral-100 text-neutral-800'
                  }`}
                >
                  {c.avatarUrl ? (
                    <img
                      src={c.avatarUrl}
                      alt={c.name}
                      className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/20 bg-white"
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: c.accentColor || '#152840' }}
                    >
                      {c.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{c.name}</p>
                    <p
                      className={`text-[11px] truncate ${
                        isSelected ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      @{c.instagramHandle}
                    </p>
                  </div>
                  {(newRequestsCountByClient.get(c.id) || 0) > 0 && (
                    <span
                      className={`shrink-0 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                        isSelected
                          ? 'bg-amber-400 text-neutral-950'
                          : 'bg-violet-600 text-white'
                      }`}
                      title="Novas solicitações de criativos"
                    >
                      {newRequestsCountByClient.get(c.id)}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-5 sm:p-7">
        {adminSection === 'global_requests' ? (
          <div className="max-w-[1440px] mx-auto space-y-5">
            <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                  <Inbox className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-neutral-950">
                    Caixa de Solicitações de Criativos
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Todos os briefings enviados pelos clientes caem aqui. Atualize o andamento, responda ao cliente ou transforme o briefing em uma publicação.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {totalNewRequestsCount > 0 && (
                  <span className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
                    {totalNewRequestsCount} nova(s) aguardando leitura
                  </span>
                )}
              </div>
            </div>

            <AdminCreativeRequestsView
              mode="all"
              requests={creativeRequests}
              clients={clients}
              loading={loadingRequests}
              onRefresh={loadCreativeRequests}
              onRequestUpdated={handleRequestUpdated}
              onRequestDeleted={handleRequestDeleted}
              onCreatePostFromRequest={handleCreatePostFromRequest}
              onOpenClient={(cid) => {
                setAdminSection('client');
                setActiveClientId(cid);
                setClientViewMode('requests');
              }}
              onNotify={showToast}
            />
          </div>
        ) : adminSection === 'global_calendar' ? (
          <div className="max-w-[1440px] mx-auto space-y-5">
            <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-neutral-950">
                    Calendário Geral de Postagens
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Visualize todos os clientes, dias, horários, links do Drive em alta e faça download direto das peças.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={loadGlobalCalendar}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingGlobalCalendar ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>

            <AdminCalendarView
              mode="all"
              posts={globalCalendarPosts}
              clients={clients}
              campaigns={globalCalendarCampaigns}
              loading={loadingGlobalCalendar}
              onEditPost={(post) => {
                setDefaultPostDate(undefined);
                setEditingPost(post);
                setPostModalOpen(true);
              }}
              onPostUpdated={handleSyncUpdatedPost}
              onNotify={showToast}
            />
          </div>
        ) : !activeClient ? (
          <div className="max-w-lg mx-auto mt-20 bg-white rounded-2xl border border-neutral-200 p-10 text-center">
            <Users className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-neutral-900">Cadastre seu primeiro cliente</h2>
            <p className="text-sm text-neutral-500 mt-1.5">
              Adicione os dados do perfil do Instagram para gerar o link exclusivo de aprovação.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingClient(null);
                setClientModalOpen(true);
              }}
              className="mt-5 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800"
            >
              + Cadastrar cliente
            </button>
          </div>
        ) : (
          <div className="max-w-[1440px] mx-auto space-y-6">
            {/* Active Client Header */}
            <section className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-2xs">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  {activeClient.avatarUrl ? (
                    <img
                      src={activeClient.avatarUrl}
                      alt={activeClient.name}
                      className="w-14 h-14 rounded-2xl object-cover border border-neutral-200 bg-white shrink-0"
                    />
                  ) : (
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-lg shrink-0"
                      style={{ backgroundColor: activeClient.accentColor || '#152840' }}
                    >
                      {activeClient.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-xl font-extrabold text-neutral-950 truncate">
                      {activeClient.name}
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5 truncate">
                      @{activeClient.instagramHandle} · Portal isolado:{' '}
                      <code className="bg-neutral-100 px-1.5 py-0.5 rounded text-[11px] text-neutral-700">
                        /c/{activeClient.slug}
                      </code>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-xs"
                  >
                    {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Link copiado!' : 'Copiar link do cliente'}</span>
                  </button>
                  <a
                    href={clientPortalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir visão do cliente</span>
                  </a>
                  <button
                    type="button"
                    disabled={togglingBrand}
                    onClick={async () => {
                      setTogglingBrand(true);
                      try {
                        const nextEnabled = !activeClient.brandIdentityEnabled;
                        await updateClient(activeClient.id, { brandIdentityEnabled: nextEnabled });
                        await loadClients();
                        showToast(
                          nextEnabled
                            ? 'Identidade Visual ATIVADA na área do cliente!'
                            : 'Identidade Visual desativada para este cliente.'
                        );
                      } finally {
                        setTogglingBrand(false);
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition ${
                      activeClient.brandIdentityEnabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                    }`}
                    title="Ativar ou ocultar a aba Identidade Visual no portal deste cliente"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        activeClient.brandIdentityEnabled ? 'bg-emerald-500' : 'bg-neutral-400'
                      }`}
                    />
                    <span>
                      ID Visual: {activeClient.brandIdentityEnabled ? 'Ativa' : 'Inativa'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrandModalOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Editar ID Visual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingClient(activeClient);
                      setClientModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Editar cliente</span>
                  </button>
                </div>
              </div>

              {/* Campaign / Month Bar */}
              <div className="mt-5 pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                    Campanhas / Meses:
                  </span>
                  {campaigns.map((cmp) => (
                    <button
                      key={cmp.id}
                      type="button"
                      onClick={() => setActiveCampaignId(cmp.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                        cmp.id === activeCampaignId
                          ? 'bg-neutral-900 text-white border-neutral-900'
                          : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {cmp.title}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCampaign(null);
                      setCampaignModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1 transition"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Novo mês</span>
                  </button>
                  {activeCampaign && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCampaign(activeCampaign);
                          setCampaignModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-800 hover:bg-neutral-100"
                        title="Editar campanha atual"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBackupModalOpen(true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 inline-flex items-center gap-1.5 transition"
                        title="Baixar backup (.zip) e liberar espaço no servidor"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Backup / Arquivar mês</span>
                      </button>
                    </>
                  )}
                  <label
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-200 inline-flex items-center gap-1.5 transition cursor-pointer ${
                      restoringBackup ? 'opacity-60 pointer-events-none' : ''
                    }`}
                    title="Subir um arquivo backup_*.zip salvo no seu HD para restaurar um mês"
                  >
                    {restoringBackup ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {restoringBackup
                        ? `Restaurando${restorePct > 0 ? ` ${restorePct}%` : '...'}`
                        : 'Restaurar backup (.zip)'}
                    </span>
                    <input
                      type="file"
                      accept=".zip,application/zip"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file || !activeClient) return;
                        setRestoringBackup(true);
                        setRestorePct(0);
                        try {
                          const res = await restoreCampaignBackup(activeClient.id, file, (pct) =>
                            setRestorePct(pct)
                          );
                          await loadCampaigns(activeClient.id);
                          setActiveCampaignId(res.campaign.id);
                          showToast(
                            `Backup restaurado: "${res.campaign.title}" (${res.postsRestored} posts, ${res.filesRestored} mídia(s)).`
                          );
                        } catch (err) {
                          window.alert(
                            err instanceof Error ? err.message : 'Falha ao restaurar o arquivo de backup.'
                          );
                        } finally {
                          setRestoringBackup(false);
                          setRestorePct(0);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-xl border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setClientViewMode('list')}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                        clientViewMode === 'list'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      <ListIcon className="w-3.5 h-3.5" />
                      <span>Lista</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientViewMode('calendar')}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                        clientViewMode === 'calendar'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>Calendário</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setClientViewMode('requests');
                        loadCreativeRequests();
                      }}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                        clientViewMode === 'requests'
                          ? 'bg-violet-600 text-white'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      <Inbox className="w-3.5 h-3.5" />
                      <span>Solicitações</span>
                      {activeClientRequests.length > 0 && (
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full ${
                            clientViewMode === 'requests'
                              ? 'bg-white/20 text-white'
                              : (newRequestsCountByClient.get(activeClient.id) || 0) > 0
                              ? 'bg-violet-600 text-white'
                              : 'bg-neutral-200 text-neutral-700'
                          }`}
                        >
                          {(newRequestsCountByClient.get(activeClient.id) || 0) > 0
                            ? newRequestsCountByClient.get(activeClient.id)
                            : activeClientRequests.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {clientViewMode === 'list' && (
                    <button
                      type="button"
                      onClick={() => setShowPreviewPhone((s) => !s)}
                      className="hidden 2xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{showPreviewPhone ? 'Ocultar mockup' : 'Mostrar mockup'}</span>
                    </button>
                  )}
                  {activeCampaign && (
                    <button
                      type="button"
                      onClick={() => {
                        setDefaultPostDate(undefined);
                        setEditingPost(null);
                        setPostModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nova publicação</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Status Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-neutral-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-neutral-500 uppercase">Pendentes</p>
                  <p className="text-2xl font-extrabold text-neutral-900 mt-0.5">{counts.pending}</p>
                </div>
                <Clock className="w-5 h-5 text-neutral-400" />
              </div>
              <div className="bg-white rounded-xl border border-emerald-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-emerald-700 uppercase">Aprovadas</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-0.5">{counts.approved}</p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              </div>
              <div className="bg-white rounded-xl border border-amber-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-amber-700 uppercase">Com ajustes</p>
                  <p className="text-2xl font-extrabold text-amber-700 mt-0.5">
                    {counts.changes_requested}
                  </p>
                </div>
                <AlertCircle className="w-5 h-5 text-amber-500" />
              </div>
              <div className="bg-white rounded-xl border border-rose-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-rose-700 uppercase">Reprovadas</p>
                  <p className="text-2xl font-extrabold text-rose-700 mt-0.5">{counts.rejected}</p>
                </div>
                <XCircle className="w-5 h-5 text-rose-500" />
              </div>
            </div>

            {/* Posts List OR Client Calendar OR Client Creative Requests */}
            {clientViewMode === 'requests' ? (
              <AdminCreativeRequestsView
                mode="client"
                requests={activeClientRequests}
                clients={clients}
                activeClient={activeClient}
                loading={loadingRequests}
                onRefresh={loadCreativeRequests}
                onRequestUpdated={handleRequestUpdated}
                onRequestDeleted={handleRequestDeleted}
                onCreatePostFromRequest={handleCreatePostFromRequest}
                onNotify={showToast}
              />
            ) : clientViewMode === 'calendar' ? (
              <AdminCalendarView
                mode="client"
                posts={clientCalendarScope === 'all_campaigns' ? clientAllPosts : posts}
                clients={clients}
                campaigns={campaigns}
                activeClient={activeClient}
                activeCampaign={activeCampaign}
                loading={clientCalendarScope === 'all_campaigns' ? loadingClientAllPosts : loadingPosts}
                clientScope={clientCalendarScope}
                onClientScopeChange={setClientCalendarScope}
                onCreatePostForDate={
                  activeCampaign
                    ? (dateStr) => {
                        setDefaultPostDate(dateStr);
                        setEditingPost(null);
                        setPostModalOpen(true);
                      }
                    : undefined
                }
                onEditPost={(post) => {
                  setDefaultPostDate(undefined);
                  setEditingPost(post);
                  setPostModalOpen(true);
                }}
                onPostUpdated={handleSyncUpdatedPost}
                onNotify={showToast}
              />
            ) : (
            <div
              className={`grid grid-cols-1 ${
                showPreviewPhone ? '2xl:grid-cols-[1fr_356px]' : ''
              } gap-6 items-start`}
            >
              {/* Posts List */}
              <div className="space-y-3">
                {loadingPosts ? (
                  <div className="bg-white rounded-2xl border border-neutral-200 p-12 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
                  </div>
                ) : posts.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-12 text-center">
                    <ImageIcon className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
                    <p className="text-sm font-bold text-neutral-800">
                      Nenhuma publicação nesta campanha ainda
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Adicione posts de Feed, Carrossel, Reels ou Stories para montar o grid do cliente.
                    </p>
                    {activeCampaign && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPost(null);
                          setPostModalOpen(true);
                        }}
                        className="mt-4 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        + Adicionar primeira publicação
                      </button>
                    )}
                  </div>
                ) : (
                  posts.map((post, idx) => {
                    const thumb = post.media[0];
                    const st = STATUS_BADGE[post.status];
                    const fmt = FORMAT_META[post.format];
                    const latestClientComment = [...post.comments]
                      .reverse()
                      .find((c) => c.authorRole === 'client');

                    return (
                      <div
                        key={post.id}
                        className="bg-white rounded-2xl border border-neutral-200 p-4 flex flex-col sm:flex-row gap-4 items-start hover:border-neutral-300 transition shadow-2xs"
                      >
                        {/* Order controls + Thumbnail */}
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="flex flex-col items-center gap-1">
                            <span className="text-[11px] font-extrabold text-neutral-400">
                              #{idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMovePost(idx, -1)}
                              className="p-1 rounded-md border border-neutral-200 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 disabled:opacity-30"
                              title="Subir na ordem do grid"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === posts.length - 1}
                              onClick={() => handleMovePost(idx, 1)}
                              className="p-1 rounded-md border border-neutral-200 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 disabled:opacity-30"
                              title="Descer na ordem do grid"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="w-24 h-[120px] rounded-xl overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0 relative">
                            {thumb?.posterUrl ? (
                              <img
                                src={thumb.posterUrl}
                                alt={post.title}
                                className="w-full h-full object-cover"
                              />
                            ) : thumb?.kind === 'video' ? (
                              <video
                                src={thumb.url}
                                muted
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : thumb?.url ? (
                              <img
                                src={thumb.url}
                                alt={post.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-400">
                                Sem mídia
                              </div>
                            )}
                            {post.media.length > 1 && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold">
                                {post.media.length} slides
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 text-[11px] font-semibold">
                              {fmt.icon}
                              <span>{fmt.label}</span>
                            </span>
                            {post.category && (
                              <span className="text-[11px] font-semibold text-neutral-400 uppercase">
                                {post.category}
                              </span>
                            )}
                            <div className="ml-auto flex items-center gap-1.5">
                              {post.publishStatus && post.publishStatus !== 'not_scheduled' && (
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${
                                    PUBLISH_STATUS_META[post.publishStatus].badgeCls
                                  }`}
                                >
                                  {post.publishStatus === 'published' ? (
                                    <CheckCheck className="w-3 h-3" />
                                  ) : (
                                    <CalendarCheck className="w-3 h-3" />
                                  )}
                                  {PUBLISH_STATUS_META[post.publishStatus].label}
                                </span>
                              )}
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${st.cls}`}
                              >
                                {st.label}
                              </span>
                            </div>
                          </div>

                          <h3 className="text-base font-bold text-neutral-950 mt-1.5 truncate">
                            {post.title}
                          </h3>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {post.scheduledDate
                                ? post.scheduledDate.split('-').reverse().join('/')
                                : 'Sem data'}
                              {post.scheduledTime ? ` · ${post.scheduledTime}` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="w-3.5 h-3.5" />
                              {post.comments.length}{' '}
                              {post.comments.length === 1 ? 'interação' : 'interações'}
                            </span>
                            {post.highResUrl && (
                              <a
                                href={post.highResUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold transition"
                                title="Abrir peça em alta qualidade no Drive"
                              >
                                <HardDrive className="w-3 h-3" />
                                <span>Drive (Alta)</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>

                          <p className="text-xs text-neutral-600 mt-2 line-clamp-2 whitespace-pre-line">
                            {post.caption}
                          </p>

                          {/* Highlight latest client adjustment/comment */}
                          {latestClientComment && (
                            <div
                              className={`mt-2.5 rounded-xl px-3 py-2 text-xs border ${
                                post.status === 'changes_requested'
                                  ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                                  : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                              }`}
                            >
                              <p className="font-semibold text-[11px] mb-0.5">
                                Último retorno de {latestClientComment.authorName}:
                              </p>
                              {latestClientComment.text && <p>{latestClientComment.text}</p>}
                              {latestClientComment.attachments.length > 0 && (
                                <div className="flex gap-1.5 mt-1.5">
                                  {latestClientComment.attachments.map((att) => (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => setZoomImage(att.url)}
                                      className="w-12 h-12 rounded-lg overflow-hidden border border-amber-300 bg-white hover:ring-2 hover:ring-blue-500"
                                    >
                                      <img
                                        src={att.url}
                                        alt="Anexo do cliente"
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex sm:flex-col gap-2 shrink-0 w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            onClick={() => setPublishingKitPost(post)}
                            className="px-3 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                            title="Baixar peça em alta, abrir link do Drive e copiar legenda"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Kit / Baixar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDefaultPostDate(undefined);
                              setEditingPost(post);
                              setPostModalOpen(true);
                            }}
                            className="px-3 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar / Revisar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post)}
                            className="px-3 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Live Instagram Mockup Preview inside Admin */}
              {showPreviewPhone && (
                <div className="hidden 2xl:block sticky top-6">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 text-center mb-3">
                    Prévia em tempo real do grid
                  </p>
                  <InstagramPhoneMockup
                    client={activeClient}
                    posts={posts}
                    selectedPostId={null}
                    onSelectPost={(pid) => {
                      const p = posts.find((item) => item.id === pid);
                      if (p) {
                        setEditingPost(p);
                        setPostModalOpen(true);
                      }
                    }}
                    onOpenStories={() => {}}
                  />
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {clientModalOpen && (
        <ClientEditorModal
          client={editingClient}
          onClose={() => setClientModalOpen(false)}
          onSaved={async (saved) => {
            setClientModalOpen(false);
            await loadClients();
            setActiveClientId(saved.id);
            showToast(editingClient ? 'Perfil do cliente atualizado!' : 'Cliente cadastrado com sucesso!');
          }}
          onDeleted={async () => {
            setClientModalOpen(false);
            await loadClients();
            showToast('Cliente removido.');
          }}
        />
      )}

      {campaignModalOpen && activeClient && (
        <CampaignEditorModal
          clientId={activeClient.id}
          campaign={editingCampaign}
          onClose={() => setCampaignModalOpen(false)}
          onSaved={async (saved) => {
            setCampaignModalOpen(false);
            await loadCampaigns(activeClient.id);
            setActiveCampaignId(saved.id);
            showToast(editingCampaign ? 'Campanha atualizada!' : 'Nova campanha criada!');
          }}
          onDeleted={async () => {
            setCampaignModalOpen(false);
            await loadCampaigns(activeClient.id);
            showToast('Campanha excluída.');
          }}
        />
      )}

      {postModalOpen && (editingPost?.campaignId || activeCampaign?.id) && (
        <PostEditorModal
          campaignId={editingPost?.campaignId || activeCampaign!.id}
          post={editingPost}
          defaultScheduledDate={defaultPostDate}
          sourceRequest={sourceRequestForPost}
          onClose={() => {
            setPostModalOpen(false);
            setDefaultPostDate(undefined);
            setSourceRequestForPost(null);
          }}
          onSaved={async (createdPost) => {
            const linkedReq = sourceRequestForPost;
            setPostModalOpen(false);
            setDefaultPostDate(undefined);
            setSourceRequestForPost(null);
            if (linkedReq && createdPost) {
              try {
                const res = await updateAdminCreativeRequest(linkedReq.id, {
                  status: 'delivered',
                  linkedPostId: createdPost.id,
                });
                handleRequestUpdated(res.request);
              } catch {
                // ignore linking error
              }
            }
            if (activeCampaign) await loadPosts(activeCampaign.id);
            if (adminSection === 'global_calendar') await loadGlobalCalendar();
            if (
              adminSection === 'client' &&
              clientCalendarScope === 'all_campaigns' &&
              activeClient
            ) {
              await loadClientAllPosts(activeClient.id);
            }
            showToast(
              editingPost
                ? 'Publicação atualizada!'
                : linkedReq
                ? 'Publicação criada a partir do briefing e marcada como entregue!'
                : 'Publicação adicionada ao grid!'
            );
          }}
          onZoomImage={(url) => setZoomImage(url)}
        />
      )}

      {publishingKitPost && (
        <PostPublishingKitModal
          post={publishingKitPost}
          client={clients.find((c) => c.id === publishingKitPost.clientId) || activeClient}
          campaign={campaigns.find((c) => c.id === publishingKitPost.campaignId) || activeCampaign}
          onClose={() => setPublishingKitPost(null)}
          onEdit={(post) => {
            setDefaultPostDate(undefined);
            setEditingPost(post);
            setPostModalOpen(true);
          }}
          onPostUpdated={handleSyncUpdatedPost}
          onNotify={showToast}
        />
      )}

      {brandModalOpen && activeClient && (
        <BrandIdentityEditorModal
          client={activeClient}
          onClose={() => setBrandModalOpen(false)}
          onSaved={async () => {
            setBrandModalOpen(false);
            await loadClients();
            showToast('Identidade Visual salva com sucesso!');
          }}
        />
      )}

      {backupModalOpen && activeCampaign && activeClient && (
        <CampaignBackupModal
          client={activeClient}
          campaign={activeCampaign}
          onClose={() => setBackupModalOpen(false)}
          onPurged={async (info) => {
            setBackupModalOpen(false);
            await loadCampaigns(activeClient.id);
            const mb = ((info.freedBytes || 0) / (1024 * 1024)).toFixed(1);
            showToast(
              `Mês arquivado! ${info.deletedFilesCount || 0} arquivo(s) removido(s) (${mb} MB liberados).`
            );
          }}
        />
      )}

      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImage(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImage}
            alt="Anexo ampliado"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * MODAL 1: CLIENT EDITOR (CRUD completo + Avatar + Banner + Highlights + Token)
 * ==========================================================================*/
const ClientEditorModal: React.FC<{
  client: ClientProfile | null;
  onClose: () => void;
  onSaved: (c: ClientProfile) => void;
  onDeleted: () => void;
}> = ({ client, onClose, onSaved, onDeleted }) => {
  const [name, setName] = useState(client?.name || '');
  const [slug, setSlug] = useState(client?.slug || '');
  const [instagramHandle, setInstagramHandle] = useState(client?.instagramHandle || '');
  const [displayName, setDisplayName] = useState(client?.displayName || '');
  const [businessCategory, setBusinessCategory] = useState(client?.businessCategory || '');
  const [bio, setBio] = useState(client?.bio || '');
  const [bioLink, setBioLink] = useState(client?.bioLink || '');
  const [avatarUrl, setAvatarUrl] = useState(client?.avatarUrl || '');
  const [bannerUrl, setBannerUrl] = useState(client?.bannerUrl || '');
  const [accentColor, setAccentColor] = useState(client?.accentColor || '#152840');
  const [notes, setNotes] = useState(client?.notes || '');
  const [highlights, setHighlights] = useState<HighlightItem[]>(client?.highlights || []);
  const [newHighlightLabel, setNewHighlightLabel] = useState('');
  const [uploadingField, setUploadingField] = useState<'avatar' | 'banner' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUploadAsset = async (field: 'avatar' | 'banner', file: File) => {
    setUploadingField(field);
    setError(null);
    try {
      const res = await uploadFile(file);
      if (field === 'avatar') setAvatarUrl(res.url);
      else setBannerUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no upload.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: Partial<ClientProfile> = {
        name,
        slug: slug || undefined,
        instagramHandle,
        displayName: displayName || name,
        businessCategory,
        bio,
        bioLink,
        avatarUrl,
        bannerUrl,
        accentColor,
        highlights,
        notes,
      };
      const res = client
        ? await updateClient(client.id, payload)
        : await createClient(payload);
      onSaved(res.client);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenToken = async () => {
    if (!client) return;
    if (!window.confirm('Gerar um novo link privado? O link antigo deixará de funcionar.')) return;
    const res = await regenerateClientToken(client.id);
    onSaved(res.client);
  };

  const handleDelete = async () => {
    if (!client) return;
    if (
      !window.confirm(
        `Excluir definitivamente o cliente "${client.name}" e todas as campanhas/publicações?`
      )
    )
      return;
    await deleteClient(client.id);
    onDeleted();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-2xl shadow-2xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-neutral-950">
            {client ? 'Editar Perfil do Cliente' : 'Cadastrar Novo Cliente'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Nome do Cliente / Marca *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Alexsandra Clemente"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                @ do Instagram *
              </label>
              <input
                type="text"
                required
                value={instagramHandle}
                onChange={(e) => setInstagramHandle(e.target.value)}
                placeholder="Ex.: alexsandraclemente.psi"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Nome exibido no perfil (Mockup)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex.: Alexsandra Clemente | Psicóloga"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Categoria do negócio
              </label>
              <input
                type="text"
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                placeholder="Ex.: Saúde / Psicologia"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Slug da URL (opcional)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="gerado-automaticamente"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Link da bio
              </label>
              <input
                type="text"
                value={bioLink}
                onChange={(e) => setBioLink(e.target.value)}
                placeholder="Ex.: wa.me/5516988154180"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Bio do Instagram
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Texto da bio exibido no celular mockup..."
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          {/* Avatar & Banner Uploads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-neutral-200 rounded-xl p-3.5 bg-neutral-50/70">
              <p className="text-xs font-semibold text-neutral-700 mb-2">Foto de perfil (Avatar)</p>
              <div className="flex items-center gap-3">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Avatar"
                    className="w-12 h-12 rounded-full object-cover border border-neutral-200 bg-white"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-neutral-200 shrink-0" />
                )}
                <label className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingField === 'avatar' ? 'Enviando...' : 'Subir imagem'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset('avatar', f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="border border-neutral-200 rounded-xl p-3.5 bg-neutral-50/70">
              <p className="text-xs font-semibold text-neutral-700 mb-2">Banner de capa do portal</p>
              <div className="flex items-center gap-3">
                {bannerUrl ? (
                  <img
                    src={bannerUrl}
                    alt="Banner"
                    className="w-20 h-12 rounded-lg object-cover border border-neutral-200 bg-white"
                  />
                ) : (
                  <div className="w-20 h-12 rounded-lg bg-neutral-200 shrink-0" />
                )}
                <label className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingField === 'banner' ? 'Enviando...' : 'Subir banner'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset('banner', f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Highlights */}
          <div className="border border-neutral-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-neutral-700 mb-2">
              Destaques (Highlights do perfil)
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              {highlights.map((h) => (
                <span
                  key={h.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 text-xs font-medium text-neutral-800"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: h.bgColor || accentColor }}
                  />
                  <span>{h.label}</span>
                  <button
                    type="button"
                    onClick={() => setHighlights((prev) => prev.filter((item) => item.id !== h.id))}
                    className="text-neutral-400 hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newHighlightLabel}
                onChange={(e) => setNewHighlightLabel(e.target.value)}
                placeholder="Ex.: Sobre mim, Serviços, Contato..."
                className="flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:outline-none focus:border-neutral-800"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newHighlightLabel.trim()) return;
                  setHighlights((prev) => [
                    ...prev,
                    { id: `hl_${Date.now()}`, label: newHighlightLabel.trim(), bgColor: accentColor },
                  ]);
                  setNewHighlightLabel('');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-700"
              >
                Adicionar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4 items-start">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Cor da marca
              </label>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="w-full h-10 rounded-lg border border-neutral-200 cursor-pointer p-1 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Observações internas (só o ADM vê)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Aprova geralmente às sextas-feiras..."
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2">
            {client ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRegenToken}
                  className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Gerar novo link</span>
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-2 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir cliente</span>
                </button>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar cliente'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * MODAL 2: CAMPAIGN / MONTH EDITOR
 * ==========================================================================*/
const CampaignEditorModal: React.FC<{
  clientId: string;
  campaign: Campaign | null;
  onClose: () => void;
  onSaved: (c: Campaign) => void;
  onDeleted: () => void;
}> = ({ clientId, campaign, onClose, onSaved, onDeleted }) => {
  const [title, setTitle] = useState(campaign?.title || '');
  const [subtitle, setSubtitle] = useState(campaign?.subtitle || '');
  const [description, setDescription] = useState(
    campaign?.description ||
      'Veja as publicações e os stories como vão aparecer no perfil e decida cada uma: Aprovar, Pedir ajustes ou Reprovar.'
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = campaign
        ? await updateCampaign(campaign.id, { title, subtitle, description })
        : await createCampaign(clientId, { title, subtitle, description });
      onSaved(res.campaign);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-neutral-950">
            {campaign ? 'Editar Campanha / Mês' : 'Nova Campanha / Mês'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:bg-neutral-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Nome do lote / mês *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Janeiro 2027"
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Título grande no topo do portal
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ex.: Aprovação do grid de janeiro"
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Texto de orientação para o cliente
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between">
            {campaign ? (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Excluir esta campanha e todas as suas publicações?')) return;
                  await deleteCampaign(campaign.id);
                  onDeleted();
                }}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                Excluir campanha
              </button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * MODAL 3: POST EDITOR (Feed / Carrossel / Reels / Story + Revisão de Ajustes)
 * ==========================================================================*/
const PostEditorModal: React.FC<{
  campaignId: string;
  post: PostItem | null;
  defaultScheduledDate?: string;
  sourceRequest?: CreativeRequest | null;
  onClose: () => void;
  onSaved: (savedPost?: PostItem) => void;
  onZoomImage: (url: string) => void;
}> = ({ campaignId, post, defaultScheduledDate, sourceRequest, onClose, onSaved, onZoomImage }) => {
  const initialFormatFromReq: PostFormat =
    sourceRequest && ['feed', 'carousel', 'reels', 'story'].includes(sourceRequest.format)
      ? (sourceRequest.format as PostFormat)
      : 'feed';
  const initialCaptionFromReq = sourceRequest
    ? [sourceRequest.captionIdeas, sourceRequest.cta].filter(Boolean).join('\n\n')
    : '';
  const [format, setFormat] = useState<PostFormat>(post?.format || initialFormatFromReq);
  const [title, setTitle] = useState(post?.title || sourceRequest?.title || '');
  const [category, setCategory] = useState(post?.category || '');
  const [caption, setCaption] = useState(post?.caption || initialCaptionFromReq);
  const [scheduledDate, setScheduledDate] = useState(
    post?.scheduledDate ||
      defaultScheduledDate ||
      sourceRequest?.desiredDate ||
      new Date().toISOString().slice(0, 10)
  );
  const [scheduledTime, setScheduledTime] = useState(post?.scheduledTime || '18:00');
  const [highResUrl, setHighResUrl] = useState(post?.highResUrl || '');
  const [status, setStatus] = useState<PostStatus>(post?.status || 'pending');
  const [publishStatus, setPublishStatus] = useState<PublishStatus>(
    post?.publishStatus || 'not_scheduled'
  );
  const [instagramPermalink, setInstagramPermalink] = useState(post?.instagramPermalink || '');
  const [media, setMedia] = useState<Omit<MediaItem, 'id'>[]>(
    post ? post.media.map(({ url, kind, posterUrl, sortOrder }) => ({ url, kind, posterUrl, sortOrder })) : []
  );
  const [revisionNote, setRevisionNote] = useState('');
  const [resetToPending, setResetToPending] = useState(post?.status === 'changes_requested');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (media.length === 0) {
      setError('Envie ao menos uma imagem ou vídeo para esta publicação.');
      return;
    }
    setSaving(true);
    try {
      let savedPost: PostItem | undefined;
      if (post) {
        const res = await updatePost(post.id, {
          format,
          title,
          category,
          caption,
          scheduledDate,
          scheduledTime,
          highResUrl: highResUrl.trim(),
          status: resetToPending ? 'pending' : status,
          publishStatus,
          instagramPermalink: instagramPermalink.trim(),
          media,
          revisionNote: revisionNote.trim() || undefined,
        });
        savedPost = res.post;
      } else {
        const res = await createPost(campaignId, {
          format,
          title,
          category,
          caption,
          scheduledDate,
          scheduledTime,
          highResUrl: highResUrl.trim() || undefined,
          publishStatus,
          instagramPermalink: instagramPermalink.trim() || undefined,
          media,
        });
        savedPost = res.post;
      }
      onSaved(savedPost);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar publicação.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-2xl shadow-2xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-neutral-950">
            {post ? 'Editar Publicação / Enviar Revisão' : 'Nova Publicação'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:bg-neutral-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Format Selector */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-2">
              Formato da publicação *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['feed', 'carousel', 'reels', 'story'] as PostFormat[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    format === f
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {FORMAT_META[f].icon}
                  <span>{FORMAT_META[f].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Media Uploader */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Arquivos da arte / vídeo *
            </label>
            <AdminMediaUploader format={format} media={media} onChange={setMedia} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Título interno / destaque *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Carrossel — Ansiedade no dia a dia"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Tag / Categoria (opcional)
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex.: INSTITUCIONAL, NATAL, SERVIÇOS"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Data prevista de publicação *
              </label>
              <input
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Horário previsto
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          {/* High-res Google Drive / external folder link */}
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/35 p-3.5">
            <label className="flex items-center justify-between text-xs font-semibold text-neutral-800 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-blue-600" />
                <span>Link da peça em alta qualidade (Google Drive / pasta — opcional)</span>
              </span>
              {highResUrl.trim() && (
                <a
                  href={highResUrl.trim()}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  <span>Testar link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </label>
            <input
              type="url"
              value={highResUrl}
              onChange={(e) => setHighResUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/... ou link da pasta em alta"
              className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <p className="text-[11px] text-neutral-500 mt-1">
              Aparece direto no Calendário e no Kit de Postagem para a equipe abrir o arquivo original em 1 clique (visível só no ADM).
            </p>
          </div>

          {/* Operational Publish Status (Agendado / Publicado) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Status operacional no Instagram (ADM)
              </label>
              <select
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as PublishStatus)}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              >
                <option value="not_scheduled">Não agendado</option>
                <option value="scheduled">Agendado</option>
                <option value="published">Publicado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Link do post publicado (opcional)
              </label>
              <input
                type="url"
                value={instagramPermalink}
                onChange={(e) => setInstagramPermalink(e.target.value)}
                placeholder="https://www.instagram.com/p/..."
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Legenda da publicação
            </label>
            <textarea
              rows={5}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Escreva a legenda completa que será publicada no Instagram..."
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          {/* Client Feedback History + Revision Workflow when editing */}
          {post && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Histórico do Cliente ({post.comments.length})
                </p>
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as PostStatus);
                    setResetToPending(false);
                  }}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-700"
                >
                  <option value="pending">Status: Pendente</option>
                  <option value="approved">Status: Aprovado</option>
                  <option value="changes_requested">Status: Com ajustes</option>
                  <option value="rejected">Status: Reprovado</option>
                </select>
              </div>

              {post.comments.length > 0 && (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {post.comments.map((c) => (
                    <div key={c.id} className="bg-white rounded-lg border border-neutral-200 p-2.5 text-xs">
                      <p className="font-semibold text-neutral-800">
                        {c.authorName} · <span className="text-neutral-500 font-normal">{c.action}</span>
                      </p>
                      {c.text && <p className="text-neutral-600 mt-1 whitespace-pre-line">{c.text}</p>}
                      {c.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {c.attachments.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => onZoomImage(a.url)}
                              className="w-14 h-14 rounded-lg overflow-hidden border border-neutral-300"
                            >
                              <img src={a.url} alt="Anexo" className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nota da agência sobre a revisão (opcional — aparece na timeline do cliente)
                </label>
                <input
                  type="text"
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  placeholder="Ex.: Ajustamos o texto da legenda conforme solicitado!"
                  className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs focus:outline-none focus:border-neutral-800"
                />
              </div>

              {post.status === 'changes_requested' && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetToPending}
                    onChange={(e) => setResetToPending(e.target.checked)}
                    className="rounded border-neutral-300 text-blue-600"
                  />
                  <span>Voltar status para &quot;Pendente&quot; para nova aprovação do cliente</span>
                </label>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="pt-2 border-t border-neutral-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Salvando...' : post ? 'Salvar alterações' : 'Adicionar publicação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};


/* ============================================================================
 * MODAL 4: BACKUP & LIBERAR ESPAÇO DO MÊS (ZIP + Purge seguro)
 * ==========================================================================*/
const CampaignBackupModal: React.FC<{
  client: ClientProfile;
  campaign: Campaign;
  onClose: () => void;
  onPurged: (info: { deletedFilesCount?: number; freedBytes?: number }) => void;
}> = ({ client, campaign, onClose, onPurged }) => {
  const [storage, setStorage] = useState<{
    postsCount: number;
    filesCount: number;
    totalBytes: number;
  } | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [confirmSaved, setConfirmSaved] = useState(false);
  const [purging, setPurging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingStats(true);
    fetchCampaignStorage(campaign.id)
      .then((res) => setStorage(res))
      .catch(() => {})
      .finally(() => setLoadingStats(false));
  }, [campaign.id]);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleDownloadBackup = async () => {
    setError(null);
    setDownloading(true);
    try {
      const res = await downloadCampaignBackup(
        campaign.id,
        `backup_${client.slug}_${campaign.title.toLowerCase().replace(/\s+/g, '-')}.zip`
      );
      setDownloadedFile(`${res.filename} (${formatBytes(res.sizeBytes)})`);
      setConfirmSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar arquivo de backup.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePurge = async () => {
    setError(null);
    setPurging(true);
    try {
      const res = await deleteCampaign(campaign.id, true);
      onPurged(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir campanha.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-neutral-950">
                Backup &amp; Arquivamento do Mês
              </h3>
              <p className="text-xs text-neutral-500">
                {client.name} · {campaign.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Disk Usage Card */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <HardDrive className="w-6 h-6 text-neutral-600 shrink-0" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Espaço ocupado neste mês
                </p>
                {loadingStats ? (
                  <p className="text-sm text-neutral-500 mt-0.5">Calculando...</p>
                ) : (
                  <p className="text-sm font-semibold text-neutral-900 mt-0.5">
                    {storage?.postsCount ?? 0} publicações · {storage?.filesCount ?? 0} arquivos de mídia
                  </p>
                )}
              </div>
            </div>
            {!loadingStats && storage && (
              <span className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-sm font-extrabold text-neutral-950 shrink-0">
                {formatBytes(storage.totalBytes)}
              </span>
            )}
          </div>

          {/* Step 1: Download .zip */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Passo 1 · Salvar no seu HD
                </p>
                <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                  Gera um único arquivo <strong>.zip</strong> com todas as artes, vídeos, capas, legendas, datas e histórico de aprovação/comentários deste mês.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadBackup}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {downloading
                  ? 'Empacotando arquivos (.zip)...'
                  : downloadedFile
                  ? 'Baixar backup (.zip) novamente'
                  : 'Baixar Backup Completo (.zip)'}
              </span>
            </button>

            {downloadedFile && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Backup baixado: {downloadedFile}</span>
              </p>
            )}
          </div>

          {/* Step 2: Optional Purge to Free Server Disk Space */}
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/30 p-4 space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                Passo 2 · Liberar espaço no servidor (opcional)
              </p>
              <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                Exclui o mês <strong>{campaign.title}</strong> e apaga fisicamente do servidor as imagens e vídeos exclusivos dele. Para trazer de volta no futuro, basta usar o botão <strong>&quot;Restaurar backup (.zip)&quot;</strong>.
              </p>
            </div>

            <label className="flex items-start gap-2 text-xs text-neutral-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmSaved}
                onChange={(e) => setConfirmSaved(e.target.checked)}
                className="mt-0.5 rounded border-neutral-300 text-rose-600"
              />
              <span>
                Confirmo que o arquivo <strong>.zip</strong> de backup já foi salvo com segurança no meu computador.
              </span>
            </label>

            <button
              type="button"
              disabled={!confirmSaved || purging}
              onClick={handlePurge}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {purging ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span>
                {purging
                  ? 'Excluindo mês e liberando espaço...'
                  : 'Excluir este mês e liberar espaço no servidor'}
              </span>
            </button>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
