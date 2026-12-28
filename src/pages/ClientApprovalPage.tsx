import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Focus,
  LayoutGrid,
  LayoutList,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { ClientPortalPayload, CommentAttachment, PostFormat, PostStatus } from '../types';
import { fetchClientPortal, submitClientDecision } from '../lib/api';
import { InstagramPhoneMockup } from '../components/InstagramPhoneMockup';
import { PostReviewCard } from '../components/PostReviewCard';
import { StoryModalViewer } from '../components/StoryModalViewer';
import { BrandIdentityView } from '../components/BrandIdentityView';
import { ClientCreativeRequestsView } from '../components/ClientCreativeRequestsView';

export const ClientApprovalPage: React.FC = () => {
  const { slug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const token = searchParams.get('t') || '';
  const campaignIdParam = searchParams.get('campaignId') || undefined;
  const viewParam = searchParams.get('view');

  const [data, setData] = useState<ClientPortalPayload | null>(null);
  const [activeView, setActiveView] = useState<'approval' | 'requests' | 'identity'>(() => {
    if (viewParam === 'identidade') return 'identity';
    if (viewParam === 'solicitar') return 'requests';
    return 'approval';
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState<string>(
    () => localStorage.getItem(`aprovacao_reviewer_${slug}`) || ''
  );
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all');
  const [formatFilter, setFormatFilter] = useState<PostFormat | 'all'>('all');
  const [focusOnly, setFocusOnly] = useState(false);
  const [storyModalId, setStoryModalId] = useState<string | null | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const loadPortal = useCallback(async () => {
    if (!slug || !token) {
      setError('Link de aprovação incompleto. Verifique o endereço enviado pela agência.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchClientPortal(slug, token, campaignIdParam);
      setData(payload);
      if (payload.posts.length > 0 && !selectedPostId) {
        setSelectedPostId(payload.posts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar este portal.');
    } finally {
      setLoading(false);
    }
  }, [slug, token, campaignIdParam]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  useEffect(() => {
    if (slug) localStorage.setItem(`aprovacao_reviewer_${slug}`, reviewerName);
  }, [slug, reviewerName]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const posts = data?.posts || [];
  const stories = useMemo(() => posts.filter((p) => p.format === 'story'), [posts]);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, changes_requested: 0, rejected: 0 };
    for (const p of posts) c[p.status] += 1;
    return c;
  }, [posts]);

  const indexMap = useMemo(() => {
    const m = new Map<string, number>();
    posts.forEach((p, idx) => m.set(p.id, idx + 1));
    return m;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    let list = posts;
    if (statusFilter !== 'all') list = list.filter((p) => p.status === statusFilter);
    if (formatFilter !== 'all') list = list.filter((p) => p.format === formatFilter);
    if (focusOnly && selectedPostId) {
      const match = posts.find((p) => p.id === selectedPostId);
      if (match) return [match];
    }
    return list;
  }, [posts, statusFilter, formatFilter, focusOnly, selectedPostId]);

  const handleSelectFromPhone = (postId: string) => {
    setSelectedPostId(postId);
    if (!focusOnly) {
      setStatusFilter('all');
      setFormatFilter('all');
      setTimeout(() => {
        const el = document.getElementById(`post-card-${postId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  };

  const handleDecision = async (params: {
    postId: string;
    action: 'approved' | 'changes_requested' | 'rejected' | 'comment';
    text: string;
    attachments: CommentAttachment[];
  }) => {
    const res = await submitClientDecision({
      slug,
      token,
      postId: params.postId,
      authorName: reviewerName.trim(),
      action: params.action,
      text: params.text,
      attachments: params.attachments,
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            posts: prev.posts.map((p) => (p.id === res.post.id ? res.post : p)),
          }
        : prev
    );
    const msgs: Record<typeof params.action, string> = {
      approved: 'Publicação aprovada com sucesso!',
      changes_requested: 'Solicitação de ajuste enviada à agência!',
      rejected: 'Publicação marcada como reprovada.',
      comment: 'Comentário registrado.',
    };
    showToast(msgs[params.action]);
  };

  const handleCampaignChange = (nextId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('campaignId', nextId);
    setSelectedPostId(null);
    setSearchParams(next);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-neutral-500 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-neutral-800" />
        <p className="text-sm font-medium">Carregando área de aprovação...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F7F9]">
        <div className="max-w-md w-full bg-white rounded-2xl border border-neutral-200 p-7 text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-neutral-900">Link não encontrado</h1>
          <p className="text-sm text-neutral-600 mt-2 leading-relaxed">
            {error || 'Não foi possível localizar a área deste cliente.'}
          </p>
        </div>
      </div>
    );
  }

  const { client, campaigns, activeCampaign } = data;
  const canShowIdentity = Boolean(client.brandIdentityEnabled);
  const currentView =
    activeView === 'identity' && !canShowIdentity ? 'approval' : activeView;

  const switchView = (nextView: 'approval' | 'requests' | 'identity') => {
    setActiveView(nextView);
    const next = new URLSearchParams(searchParams);
    if (nextView === 'identity') next.set('view', 'identidade');
    else if (nextView === 'requests') next.set('view', 'solicitar');
    else next.delete('view');
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F7F7F9]">
      {/* Top Portal Switcher (Aprovação do Mês | Solicitar Criativo | Identidade Visual) */}
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200/90">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {client.avatarUrl && (
              <img
                src={client.avatarUrl}
                alt={client.name}
                className="w-7 h-7 rounded-full object-cover border border-neutral-200 shrink-0"
              />
            )}
            <span className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
              {client.name}
            </span>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 border border-neutral-200/70">
            <button
              type="button"
              onClick={() => switchView('approval')}
              className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                currentView === 'approval'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Aprovação do Mês</span>
            </button>
            <button
              type="button"
              onClick={() => switchView('requests')}
              className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                currentView === 'requests'
                  ? 'bg-neutral-950 text-white shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Solicitar Criativo</span>
            </button>
            {canShowIdentity && (
              <button
                type="button"
                onClick={() => switchView('identity')}
                className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  currentView === 'identity'
                    ? 'bg-neutral-950 text-white shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Identidade Visual</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-neutral-950 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {currentView === 'requests' ? (
        <ClientCreativeRequestsView
          client={client}
          clientSlug={slug}
          clientToken={token}
          reviewerName={reviewerName}
          onReviewerNameChange={setReviewerName}
          onGoToApproval={() => switchView('approval')}
          onNotify={showToast}
        />
      ) : currentView === 'identity' ? (
        <BrandIdentityView
          client={client}
          activeCampaign={activeCampaign}
          posts={posts}
          onGoToApprovalPost={(postId) => {
            switchView('approval');
            if (postId) {
              setSelectedPostId(postId);
              setStatusFilter('all');
              setFormatFilter('all');
              setTimeout(() => {
                const el = document.getElementById(`post-card-${postId}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 160);
            }
          }}
        />
      ) : (
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-20">
        {/* Branded Cover Banner */}
        <header>
          {client.bannerUrl ? (
            <div className="relative w-full h-[170px] sm:h-[235px] rounded-2xl overflow-hidden shadow-sm border border-neutral-200/80 bg-neutral-900">
              <img
                src={client.bannerUrl}
                alt={client.name}
                className="w-full h-full object-cover"
              />
              {client.avatarUrl && (
                <div className="absolute bottom-4 right-4 w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white shadow-md overflow-hidden bg-white">
                  <img src={client.avatarUrl} alt={client.name} className="w-full h-full object-cover" />
                </div>
              )}
            </div>
          ) : (
            <div
              className="relative w-full h-[150px] sm:h-[190px] rounded-2xl overflow-hidden shadow-sm flex items-end p-6 sm:p-8"
              style={{
                background: `linear-gradient(135deg, ${client.accentColor || '#152840'} 0%, #0f172a 100%)`,
              }}
            >
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-white/70 font-semibold">
                  {client.instagramHandle}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">{client.name}</h2>
              </div>
              {client.avatarUrl && (
                <div className="ml-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white/80 overflow-hidden bg-white shrink-0">
                  <img src={client.avatarUrl} alt={client.name} className="w-full h-full object-cover" />
                </div>
              )}
            </div>
          )}

          {/* Campaign Title & Intro */}
          <div className="mt-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-neutral-500">
                {client.name.toUpperCase()} · INSTAGRAM
                {activeCampaign ? ` · ${activeCampaign.title.toUpperCase()}` : ''}
              </p>
              <h1 className="text-3xl sm:text-[38px] font-extrabold text-neutral-950 tracking-tight mt-1.5 leading-tight">
                {activeCampaign?.subtitle || 'Aprovação de conteúdo'}
              </h1>
              <p className="text-sm sm:text-[15px] text-neutral-600 mt-2 leading-relaxed">
                {activeCampaign?.description ||
                  'Veja as publicações e os stories como vão aparecer no perfil e decida cada peça: Aprovar, Pedir ajustes ou Reprovar.'}
              </p>
            </div>

            {campaigns.length > 1 && (
              <div className="shrink-0">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1">
                  Mês / Campanha
                </label>
                <select
                  value={activeCampaign?.id || ''}
                  onChange={(e) => handleCampaignChange(e.target.value)}
                  className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-semibold text-neutral-800 shadow-xs focus:outline-none focus:border-neutral-400"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Reviewer Name Input Bar + Quick Briefing CTA */}
          <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 max-w-xl bg-white rounded-2xl border border-neutral-200 px-4 py-3 flex items-center gap-3 shadow-[0_1px_6px_rgba(15,23,42,0.03)]">
              <label
                htmlFor="reviewer-name"
                className="text-sm font-semibold text-neutral-800 whitespace-nowrap"
              >
                O seu nome
              </label>
              <input
                ref={nameInputRef}
                id="reviewer-name"
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="Ex.: Maria Silva"
                className="w-full rounded-lg bg-[#F5F5F7] px-3.5 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 border border-transparent focus:border-neutral-300 focus:bg-white focus:outline-none transition"
              />
            </div>

            <button
              type="button"
              onClick={() => switchView('requests')}
              className="px-4 py-3 rounded-2xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition shrink-0"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Solicitar novo criativo</span>
            </button>
          </div>
        </header>

        {/* Main 2-Column Workspace: Sticky iPhone Mockup + Focused Review Feed */}
        <main className="mt-8 grid grid-cols-1 xl:grid-cols-[356px_1fr] gap-8 items-start">
          {/* Left Sticky Instagram Phone Mockup */}
          <aside className="xl:sticky xl:top-6 flex justify-center">
            <InstagramPhoneMockup
              client={client}
              posts={posts}
              selectedPostId={selectedPostId}
              onSelectPost={handleSelectFromPhone}
              onOpenStories={(storyId) => setStoryModalId(storyId || stories[0]?.id || null)}
            />
          </aside>

          {/* Right Review Column */}
          <section className="min-w-0">
            {/* Status Summary Pills + View/Format Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    statusFilter === 'pending'
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-neutral-100 text-neutral-700 border-neutral-200 hover:bg-neutral-200/70'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <strong>{counts.pending}</strong> pendentes
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    statusFilter === 'approved'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <strong>{counts.approved}</strong> aprovadas
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter(statusFilter === 'changes_requested' ? 'all' : 'changes_requested')
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    statusFilter === 'changes_requested'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <strong>{counts.changes_requested}</strong> com ajustes
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'rejected' ? 'all' : 'rejected')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    statusFilter === 'rejected'
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <strong>{counts.rejected}</strong> reprovadas
                </button>
              </div>

              {/* Format filter + Focus Mode toggle */}
              <div className="flex items-center gap-2">
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value as PostFormat | 'all')}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 focus:outline-none"
                >
                  <option value="all">Todos os formatos</option>
                  <option value="feed">Feed estático</option>
                  <option value="carousel">Carrossel</option>
                  <option value="reels">Reels</option>
                  <option value="story">Story</option>
                </select>

                <button
                  type="button"
                  onClick={() => setFocusOnly((f) => !f)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                    focusOnly
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                  }`}
                  title="Alternar entre exibir apenas a publicação clicada no celular ou toda a lista"
                >
                  {focusOnly ? <Focus className="w-3.5 h-3.5" /> : <LayoutList className="w-3.5 h-3.5" />}
                  <span>{focusOnly ? 'Em foco' : 'Lista completa'}</span>
                </button>
              </div>
            </div>

            {/* Publication Cards */}
            {filteredPosts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-neutral-200 p-12 text-center text-neutral-500 text-sm">
                Nenhuma publicação encontrada com os filtros atuais.
                {(statusFilter !== 'all' || formatFilter !== 'all' || focusOnly) && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setFormatFilter('all');
                        setFocusOnly(false);
                      }}
                      className="text-blue-600 font-semibold hover:underline"
                    >
                      Limpar filtros
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {filteredPosts.map((post) => (
                  <PostReviewCard
                    key={post.id}
                    post={post}
                    indexNumber={indexMap.get(post.id) ?? post.gridOrder}
                    isHighlighted={selectedPostId === post.id}
                    clientSlug={slug}
                    clientToken={token}
                    reviewerName={reviewerName}
                    onRequireName={() => {
                      nameInputRef.current?.focus();
                      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    onSubmitDecision={handleDecision}
                    onOpenStoryPreview={(pid) => setStoryModalId(pid)}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
      )}

      {/* Fullscreen Stories Modal */}
      {storyModalId !== undefined && stories.length > 0 && (
        <StoryModalViewer
          client={client}
          stories={stories}
          initialStoryId={storyModalId}
          onClose={() => setStoryModalId(undefined)}
          onFocusPost={(pid) => handleSelectFromPhone(pid)}
        />
      )}
    </div>
  );
};
