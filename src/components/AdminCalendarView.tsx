import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Link2,
  List as ListIcon,
  Loader2,
  Plus,
  Search,
  Send,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Campaign,
  ClientProfile,
  PostFormat,
  PostItem,
  PostStatus,
  PublishStatus,
} from '../types';
import { buildClientPortalUrl, updatePost } from '../lib/api';
import {
  downloadAllPostAssets,
  downloadAssetUrl,
  getPostDownloadableFiles,
} from '../lib/download';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const STATUS_META: Record<
  PostStatus,
  { label: string; badgeCls: string; dotCls: string; pillBorderCls: string }
> = {
  pending: {
    label: 'Pendente',
    badgeCls: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    dotCls: 'bg-neutral-400',
    pillBorderCls: 'border-neutral-200 bg-neutral-50/80 hover:bg-neutral-100/80',
  },
  approved: {
    label: 'Aprovado',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotCls: 'bg-emerald-500',
    pillBorderCls: 'border-emerald-200/90 bg-emerald-50/55 hover:bg-emerald-50',
  },
  changes_requested: {
    label: 'Com ajustes',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    dotCls: 'bg-amber-500',
    pillBorderCls: 'border-amber-200/90 bg-amber-50/60 hover:bg-amber-50',
  },
  rejected: {
    label: 'Reprovado',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
    dotCls: 'bg-rose-500',
    pillBorderCls: 'border-rose-200/90 bg-rose-50/55 hover:bg-rose-50',
  },
};

const FORMAT_META: Record<PostFormat, { label: string; icon: React.ReactNode }> = {
  feed: { label: 'Feed', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  carousel: { label: 'Carrossel', icon: <Layers className="w-3.5 h-3.5" /> },
  reels: { label: 'Reels', icon: <Film className="w-3.5 h-3.5" /> },
  story: { label: 'Story', icon: <Smartphone className="w-3.5 h-3.5" /> },
};

export const PUBLISH_STATUS_META: Record<
  PublishStatus,
  { label: string; shortLabel: string; badgeCls: string }
> = {
  not_scheduled: {
    label: 'Não agendado',
    shortLabel: 'Não agendado',
    badgeCls: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  },
  scheduled: {
    label: 'Agendado',
    shortLabel: 'Agendado',
    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  published: {
    label: 'Publicado',
    shortLabel: 'Publicado',
    badgeCls: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  failed: {
    label: 'Falha ao publicar',
    shortLabel: 'Falha',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function formatDatePtLong(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || 'Sem data';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatMonthLabel(year: number, monthIndex: number): string {
  const dt = new Date(year, monthIndex, 1);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatShortMonthKey(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const dt = new Date(y, m - 1, 1);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' }).format(dt);
  return label.replace('.', '');
}

function sortPostsChrono(a: PostItem, b: PostItem): number {
  const ka = `${a.scheduledDate || '9999-99-99'} ${a.scheduledTime || '23:59'}`;
  const kb = `${b.scheduledDate || '9999-99-99'} ${b.scheduledTime || '23:59'}`;
  if (ka !== kb) return ka < kb ? -1 : 1;
  return a.gridOrder - b.gridOrder;
}

/* ============================================================================
 * MODAL: KIT DE POSTAGEM (Peça em Alta / Drive / Download Direto / Legenda)
 * ==========================================================================*/
export const PostPublishingKitModal: React.FC<{
  post: PostItem;
  client?: ClientProfile | null;
  campaign?: Campaign | null;
  onClose: () => void;
  onEdit: (post: PostItem) => void;
  onPostUpdated?: (updated: PostItem) => void;
  onNotify?: (msg: string) => void;
}> = ({ post, client, campaign, onClose, onEdit, onPostUpdated, onNotify }) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [copiedDrive, setCopiedDrive] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>(
    post.publishStatus || 'not_scheduled'
  );
  const [igPermalink, setIgPermalink] = useState(post.instagramPermalink || '');
  const [savingPublish, setSavingPublish] = useState(false);

  useEffect(() => {
    setPublishStatus(post.publishStatus || 'not_scheduled');
    setIgPermalink(post.instagramPermalink || '');
  }, [post.id, post.publishStatus, post.instagramPermalink]);

  const handleQuickPublishStatus = async (next: PublishStatus) => {
    setSavingPublish(true);
    try {
      const res = await updatePost(post.id, {
        publishStatus: next,
        instagramPermalink: igPermalink.trim(),
      });
      setPublishStatus(res.post.publishStatus || next);
      onPostUpdated?.(res.post);
      onNotify?.(
        next === 'published'
          ? 'Marcado como Publicado!'
          : next === 'scheduled'
          ? 'Marcado como Agendado!'
          : 'Status de publicação resetado para Não agendado.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao atualizar status de publicação.');
    } finally {
      setSavingPublish(false);
    }
  };

  const handleSavePermalink = async () => {
    setSavingPublish(true);
    try {
      const res = await updatePost(post.id, {
        publishStatus,
        instagramPermalink: igPermalink.trim(),
      });
      onPostUpdated?.(res.post);
      onNotify?.('Link do post no Instagram salvo!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao salvar link.');
    } finally {
      setSavingPublish(false);
    }
  };

  const downloadableFiles = useMemo(() => getPostDownloadableFiles(post), [post]);
  const activeMedia = post.media[slideIdx] || post.media[0];
  const st = STATUS_META[post.status];
  const fmt = FORMAT_META[post.format];

  const portalUrl = client
    ? buildClientPortalUrl(client.slug, client.token, { campaignId: post.campaignId })
    : null;

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(post.caption || '');
      setCopiedCaption(true);
      onNotify?.('Legenda copiada para a área de transferência!');
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      onNotify?.('Não foi possível copiar automaticamente.');
    }
  };

  const handleCopyDrive = async () => {
    if (!post.highResUrl) return;
    try {
      await navigator.clipboard.writeText(post.highResUrl);
      setCopiedDrive(true);
      onNotify?.('Link do Drive copiado!');
      setTimeout(() => setCopiedDrive(false), 2000);
    } catch {
      onNotify?.('Não foi possível copiar o link.');
    }
  };

  const handleDownloadAll = async () => {
    if (downloadableFiles.length === 0) return;
    setDownloadingAll(true);
    try {
      const count = await downloadAllPostAssets(post);
      onNotify?.(
        count === 1
          ? 'Download da peça iniciado!'
          : `Download de ${count} arquivos iniciado!`
      );
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadSingle = async (key: string, url: string, filename: string) => {
    setDownloadingKey(key);
    try {
      await downloadAssetUrl(url, filename);
      onNotify?.(`Baixando ${filename}`);
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-neutral-200 w-full max-w-4xl shadow-2xl my-6 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {client?.avatarUrl ? (
              <img
                src={client.avatarUrl}
                alt={client.name}
                className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-full text-white font-bold text-sm flex items-center justify-center shrink-0"
                style={{ backgroundColor: client?.accentColor || '#152840' }}
              >
                {(client?.name || 'C').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-neutral-950 truncate">
                  {post.title}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${st.badgeCls}`}
                >
                  {st.label}
                </span>
                {publishStatus !== 'not_scheduled' && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${PUBLISH_STATUS_META[publishStatus].badgeCls}`}
                  >
                    {publishStatus === 'published' ? (
                      <CheckCheck className="w-3 h-3" />
                    ) : (
                      <CalendarCheck className="w-3 h-3" />
                    )}
                    {PUBLISH_STATUS_META[publishStatus].label}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-0.5">
                {client && <span className="font-semibold text-neutral-700">{client.name}</span>}
                {client && <span>·</span>}
                <span className="inline-flex items-center gap-1 font-medium text-neutral-700">
                  {fmt.icon}
                  {fmt.label}
                </span>
                {campaign && (
                  <>
                    <span>·</span>
                    <span>{campaign.title}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] max-h-[78vh] overflow-y-auto">
          {/* Left: Preview */}
          <div className="bg-neutral-950 p-4 flex flex-col items-center justify-center relative min-h-[300px]">
            {activeMedia ? (
              <div className="w-full relative flex items-center justify-center">
                {activeMedia.kind === 'video' ? (
                  <video
                    key={activeMedia.url}
                    src={activeMedia.url}
                    poster={activeMedia.posterUrl}
                    controls
                    playsInline
                    className="max-h-[420px] w-auto max-w-full rounded-xl bg-black"
                  />
                ) : (
                  <img
                    src={activeMedia.url}
                    alt={post.title}
                    className="max-h-[420px] w-auto max-w-full rounded-xl object-contain"
                  />
                )}

                {post.media.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSlideIdx((i) => (i > 0 ? i - 1 : post.media.length - 1))
                      }
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center"
                      title="Slide anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSlideIdx((i) => (i < post.media.length - 1 ? i + 1 : 0))
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center"
                      title="Próximo slide"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="text-neutral-500 text-xs flex flex-col items-center gap-2">
                <ImageIcon className="w-8 h-8" />
                <span>Sem mídia cadastrada</span>
              </div>
            )}

            {post.media.length > 1 && (
              <div className="mt-3 flex items-center gap-1.5">
                {post.media.map((m, idx) => (
                  <button
                    key={m.id || idx}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slideIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                    }`}
                    title={`Slide ${idx + 1}`}
                  />
                ))}
                <span className="ml-2 text-[11px] font-semibold text-white/75">
                  {slideIdx + 1}/{post.media.length}
                </span>
              </div>
            )}
          </div>

          {/* Right: Publishing Kit Details */}
          <div className="p-6 space-y-5">
            {/* Schedule Highlight */}
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Agendamento previsto
                  </p>
                  <p className="text-sm font-bold text-neutral-900">
                    {formatDatePtLong(post.scheduledDate)}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-sm font-extrabold text-neutral-900">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>{post.scheduledTime || 'Sem horário'}</span>
              </div>
            </div>

            {/* Operational Publish Status Control (Agendado / Publicado) */}
            <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-neutral-900">
                    Controle no Instagram (Operação ADM)
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Marque quando já estiver agendado ou publicado no perfil do cliente.
                  </p>
                </div>
                {savingPublish && <Loader2 className="w-4 h-4 animate-spin text-neutral-400" />}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={savingPublish}
                  onClick={() => handleQuickPublishStatus('not_scheduled')}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    publishStatus === 'not_scheduled'
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Não agendado</span>
                </button>
                <button
                  type="button"
                  disabled={savingPublish}
                  onClick={() => handleQuickPublishStatus('scheduled')}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    publishStatus === 'scheduled'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-indigo-50/50 text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                  }`}
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  <span>Agendado</span>
                </button>
                <button
                  type="button"
                  disabled={savingPublish}
                  onClick={() => handleQuickPublishStatus('published')}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    publishStatus === 'published'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                      : 'bg-teal-50/50 text-teal-800 border-teal-200 hover:bg-teal-50'
                  }`}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Publicado</span>
                </button>
              </div>

              {publishStatus === 'published' && (
                <div className="pt-2 border-t border-neutral-100 flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={igPermalink}
                      onChange={(e) => setIgPermalink(e.target.value)}
                      placeholder="Link do post no Instagram (opcional)..."
                      className="w-full rounded-lg border border-neutral-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingPublish}
                    onClick={handleSavePermalink}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    Salvar link
                  </button>
                  {igPermalink.trim() && (
                    <a
                      href={igPermalink.trim()}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      <span>Abrir</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* High-Res Google Drive Card */}
            <div
              className={`rounded-xl border p-4 ${
                post.highResUrl
                  ? 'border-blue-200 bg-blue-50/50'
                  : 'border-dashed border-neutral-300 bg-neutral-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      post.highResUrl
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-200 text-neutral-500'
                    }`}
                  >
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-neutral-900">
                      Peça em Alta Qualidade (Google Drive / Pasta)
                    </p>
                    {post.highResUrl ? (
                      <p className="text-[11px] text-blue-700 truncate max-w-[290px] mt-0.5">
                        {post.highResUrl}
                      </p>
                    ) : (
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Nenhum link externo vinculado. Você pode adicionar o link do Drive editando a publicação.
                      </p>
                    )}
                  </div>
                </div>

                {post.highResUrl ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyDrive}
                      className="px-2.5 py-2 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                      title="Copiar link do Drive"
                    >
                      {copiedDrive ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedDrive ? 'Copiado' : 'Copiar'}</span>
                    </button>
                    <a
                      href={post.highResUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir no Drive</span>
                    </a>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(post);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-700 shrink-0"
                  >
                    + Adicionar link
                  </button>
                )}
              </div>
            </div>

            {/* Direct Downloads from Portal */}
            <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-neutral-900">
                    Download direto dos arquivos do portal
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Os arquivos sobem sem recomprimir — baixe já com data e horário no nome.
                  </p>
                </div>
                {downloadableFiles.length > 0 && (
                  <button
                    type="button"
                    disabled={downloadingAll}
                    onClick={handleDownloadAll}
                    className="px-3.5 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    {downloadingAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {downloadableFiles.length === 1
                        ? 'Baixar peça'
                        : `Baixar todos (${downloadableFiles.length})`}
                    </span>
                  </button>
                )}
              </div>

              {downloadableFiles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {downloadableFiles.map((file) => (
                    <div
                      key={file.key}
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-neutral-50 border border-neutral-200/80"
                    >
                      <div className="w-9 h-9 rounded-md overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                        {file.kind === 'video' ? (
                          <Film className="w-4 h-4 text-white" />
                        ) : (
                          <img
                            src={file.url}
                            alt={file.label}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-neutral-800 truncate">
                          {file.label}
                        </p>
                        <p className="text-[10px] text-neutral-500 truncate">{file.filename}</p>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingKey === file.key}
                        onClick={() => handleDownloadSingle(file.key, file.url, file.filename)}
                        className="p-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 shrink-0"
                        title={`Baixar ${file.label}`}
                      >
                        {downloadingKey === file.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Caption Ready to Copy */}
            <div className="rounded-xl border border-neutral-200 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-neutral-900">
                  Legenda da publicação
                </p>
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  {copiedCaption ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCaption ? 'Legenda copiada!' : 'Copiar legenda'}</span>
                </button>
              </div>
              <div className="rounded-lg bg-neutral-50 border border-neutral-100 p-3 text-xs text-neutral-700 whitespace-pre-line max-h-40 overflow-y-auto">
                {post.caption?.trim() ? (
                  post.caption
                ) : (
                  <span className="italic text-neutral-400">Sem legenda cadastrada.</span>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-2 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2">
              {portalUrl ? (
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ver no portal do cliente</span>
                </a>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(post);
                  }}
                  className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar publicação</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * MAIN COMPONENT: ADMIN CALENDAR VIEW (Visão Geral e Visão por Cliente)
 * ==========================================================================*/
interface AdminCalendarViewProps {
  mode: 'all' | 'client';
  posts: PostItem[];
  clients: ClientProfile[];
  campaigns?: Campaign[];
  activeClient?: ClientProfile | null;
  activeCampaign?: Campaign | null;
  loading?: boolean;
  clientScope?: 'campaign' | 'all_campaigns';
  onClientScopeChange?: (scope: 'campaign' | 'all_campaigns') => void;
  onCreatePostForDate?: (ymd: string) => void;
  onEditPost: (post: PostItem) => void;
  onPostUpdated?: (updated: PostItem) => void;
  onNotify?: (msg: string) => void;
}

export const AdminCalendarView: React.FC<AdminCalendarViewProps> = ({
  mode,
  posts,
  clients,
  campaigns = [],
  activeClient,
  activeCampaign,
  loading = false,
  clientScope = 'campaign',
  onClientScopeChange,
  onCreatePostForDate,
  onEditPost,
  onPostUpdated,
  onNotify,
}) => {
  const todayYmd = useMemo(() => getTodayYmd(), []);
  const now = useMemo(() => new Date(), []);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-based
  const [layoutMode, setLayoutMode] = useState<'grid' | 'agenda'>('grid');

  // Filters
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all');
  const [publishFilter, setPublishFilter] = useState<PublishStatus | 'all'>('all');
  const [formatFilter, setFormatFilter] = useState<PostFormat | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected post for Publishing Kit modal
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const clientMap = useMemo(() => {
    const map = new Map<string, ClientProfile>();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const campaignMap = useMemo(() => {
    const map = new Map<string, Campaign>();
    for (const c of campaigns) map.set(c.id, c);
    return map;
  }, [campaigns]);

  // Auto-focus month when switching context (client/campaign/mode) if current month has no posts
  const contextKey = `${mode}:${activeClient?.id || 'all'}:${activeCampaign?.id || 'all'}:${clientScope}`;
  const [lastAutoFocusedContext, setLastAutoFocusedContext] = useState<string>('');

  useEffect(() => {
    if (loading) return;
    if (lastAutoFocusedContext === contextKey) return;
    if (posts.length === 0) {
      setLastAutoFocusedContext(contextKey);
      return;
    }

    const currentYm = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
    const hasInCurrentMonth = posts.some((p) => (p.scheduledDate || '').startsWith(currentYm));
    if (hasInCurrentMonth) {
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    } else {
      const dated = posts
        .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.scheduledDate || ''))
        .sort(sortPostsChrono);
      if (dated.length > 0) {
        const [y, m] = dated[0].scheduledDate.split('-').map(Number);
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
    setLastAutoFocusedContext(contextKey);
  }, [contextKey, lastAutoFocusedContext, loading, now, posts]);

  const activeYm = `${viewYear}-${pad2(viewMonth + 1)}`;

  // Apply non-month filters first so we can see which months have matching posts
  const filteredAllMonths = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (mode === 'all' && clientFilter !== 'all' && p.clientId !== clientFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      const pubSt: PublishStatus = p.publishStatus || 'not_scheduled';
      if (publishFilter !== 'all' && pubSt !== publishFilter) return false;
      if (formatFilter !== 'all' && p.format !== formatFilter) return false;
      if (q) {
        const clientName = clientMap.get(p.clientId)?.name?.toLowerCase() || '';
        const match =
          p.title.toLowerCase().includes(q) ||
          p.caption.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          clientName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [clientFilter, clientMap, formatFilter, mode, posts, publishFilter, searchQuery, statusFilter]);

  const monthPosts = useMemo(
    () =>
      filteredAllMonths
        .filter((p) => (p.scheduledDate || '').startsWith(activeYm))
        .sort(sortPostsChrono),
    [activeYm, filteredAllMonths]
  );

  // Quick month pills where posts exist
  const availableMonths = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of filteredAllMonths) {
      const ym = (p.scheduledDate || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        counts.set(ym, (counts.get(ym) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }, [filteredAllMonths]);

  // Posts grouped by YYYY-MM-DD
  const postsByDay = useMemo(() => {
    const map = new Map<string, PostItem[]>();
    for (const p of monthPosts) {
      const key = p.scheduledDate;
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [monthPosts]);

  // Month stats
  const monthStats = useMemo(() => {
    const s = {
      total: monthPosts.length,
      approved: 0,
      pending: 0,
      changes: 0,
      rejected: 0,
      scheduled: 0,
      published: 0,
      withDrive: 0,
    };
    for (const p of monthPosts) {
      if (p.status === 'approved') s.approved += 1;
      else if (p.status === 'pending') s.pending += 1;
      else if (p.status === 'changes_requested') s.changes += 1;
      else if (p.status === 'rejected') s.rejected += 1;
      if (p.publishStatus === 'scheduled') s.scheduled += 1;
      else if (p.publishStatus === 'published') s.published += 1;
      if (p.highResUrl) s.withDrive += 1;
    }
    return s;
  }, [monthPosts]);

  // Calendar grid cells (always complete weeks, 35 or 42 cells)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const cells: { dateStr: string; dayNum: number; inMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i += 1) {
      const dt = new Date(viewYear, viewMonth, i - startWeekday + 1);
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const d = dt.getDate();
      cells.push({
        dateStr: `${y}-${pad2(m + 1)}-${pad2(d)}`,
        dayNum: d,
        inMonth: m === viewMonth && y === viewYear,
      });
    }
    return cells;
  }, [viewMonth, viewYear]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const d = new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const jumpToYm = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId]
  );

  // Days with posts for Agenda layout
  const agendaDays = useMemo(() => {
    return [...postsByDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }, [postsByDay]);

  return (
    <div className="space-y-4">
      {/* Top Toolbar Card */}
      <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Month Navigation */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-neutral-200 bg-neutral-50 p-0.5">
              <button
                type="button"
                onClick={goPrevMonth}
                className="p-2 rounded-lg text-neutral-600 hover:text-neutral-950 hover:bg-white transition"
                title="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-sm font-extrabold text-neutral-950 min-w-[155px] text-center">
                {formatMonthLabel(viewYear, viewMonth)}
              </span>
              <button
                type="button"
                onClick={goNextMonth}
                className="p-2 rounded-lg text-neutral-600 hover:text-neutral-950 hover:bg-white transition"
                title="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={goToday}
              className="px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition"
            >
              Hoje
            </button>

            {mode === 'client' && onClientScopeChange && (
              <div className="inline-flex items-center rounded-xl border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => onClientScopeChange('campaign')}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold transition ${
                    clientScope === 'campaign'
                      ? 'bg-white text-neutral-950 shadow-2xs'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  Só campanha atual
                </button>
                <button
                  type="button"
                  onClick={() => onClientScopeChange('all_campaigns')}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold transition ${
                    clientScope === 'all_campaigns'
                      ? 'bg-white text-neutral-950 shadow-2xs'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  Todos os meses do cliente
                </button>
              </div>
            )}
          </div>

          {/* Right Controls: Grid vs Agenda */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                  layoutMode === 'grid'
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Grade</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('agenda')}
                className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                  layoutMode === 'agenda'
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
                <span>Agenda</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-neutral-100">
          {mode === 'all' && (
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 focus:outline-none focus:border-neutral-900"
            >
              <option value="all">Todos os clientes ({clients.length})</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (@{c.instagramHandle})
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PostStatus | 'all')}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 focus:outline-none focus:border-neutral-900"
          >
            <option value="all">Aprovação: Todos</option>
            <option value="approved">Aprovados</option>
            <option value="pending">Pendentes</option>
            <option value="changes_requested">Com ajustes</option>
            <option value="rejected">Reprovados</option>
          </select>

          <select
            value={publishFilter}
            onChange={(e) => setPublishFilter(e.target.value as PublishStatus | 'all')}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 focus:outline-none focus:border-neutral-900"
          >
            <option value="all">Publicação: Todos</option>
            <option value="not_scheduled">Não agendados</option>
            <option value="scheduled">Agendados</option>
            <option value="published">Publicados</option>
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as PostFormat | 'all')}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 focus:outline-none focus:border-neutral-900"
          >
            <option value="all">Todos os formatos</option>
            <option value="feed">Feed</option>
            <option value="carousel">Carrossel</option>
            <option value="reels">Reels</option>
            <option value="story">Story</option>
          </select>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar post, legenda ou cliente..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-neutral-900 focus:outline-none"
            />
          </div>

          {/* Quick Month Jumpers when posts exist in other months */}
          {availableMonths.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              <span className="text-[11px] font-semibold text-neutral-400">Com posts:</span>
              {availableMonths.slice(0, 6).map(([ym, cnt]) => (
                <button
                  key={ym}
                  type="button"
                  onClick={() => jumpToYm(ym)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
                    ym === activeYm
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  {formatShortMonthKey(ym)} ({cnt})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Month Summary Pills */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-700">
            {monthStats.total} {monthStats.total === 1 ? 'post neste mês' : 'posts neste mês'}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            {monthStats.approved} aprovado(s)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-neutral-50 text-neutral-600 border border-neutral-200/80 inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {monthStats.pending} pendente(s)
          </span>
          {monthStats.changes > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 inline-flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {monthStats.changes} com ajustes
            </span>
          )}
          {monthStats.rejected > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 inline-flex items-center gap-1">
              <XCircle className="w-3 h-3" />
              {monthStats.rejected} reprovado(s)
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 inline-flex items-center gap-1">
            <CalendarCheck className="w-3 h-3" />
            {monthStats.scheduled} agendado(s)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200/80 inline-flex items-center gap-1">
            <CheckCheck className="w-3 h-3" />
            {monthStats.published} publicado(s)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 inline-flex items-center gap-1 ml-auto">
            <HardDrive className="w-3 h-3" />
            {monthStats.withDrive} com link do Drive
          </span>
        </div>
      </section>

      {/* Main Calendar Body */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
        </div>
      ) : layoutMode === 'grid' ? (
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Weekday Headers */}
            <div className="grid grid-cols-7 border-b border-neutral-200 bg-neutral-50/90">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 text-center border-r last:border-r-0 border-neutral-200/70"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Day Cells */}
            <div className="grid grid-cols-7">
              {calendarCells.map((cell) => {
                const dayPosts = cell.inMonth ? postsByDay.get(cell.dateStr) || [] : [];
                const isToday = cell.dateStr === todayYmd;

                return (
                  <div
                    key={cell.dateStr}
                    className={`min-h-[132px] p-2 border-r border-b border-neutral-200/70 [&:nth-child(7n)]:border-r-0 flex flex-col group transition ${
                      cell.inMonth ? 'bg-white' : 'bg-neutral-50/65 text-neutral-400'
                    } ${isToday ? 'ring-1 ring-inset ring-blue-400/70 bg-blue-50/15' : ''}`}
                  >
                    {/* Day Number + Add Button */}
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className={`text-xs font-bold inline-flex items-center justify-center ${
                          isToday
                            ? 'w-6 h-6 rounded-full bg-neutral-950 text-white'
                            : cell.inMonth
                            ? 'text-neutral-800 px-1'
                            : 'text-neutral-400 px-1'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {cell.inMonth && onCreatePostForDate && (
                        <button
                          type="button"
                          onClick={() => onCreatePostForDate(cell.dateStr)}
                          title={`Agendar nova publicação em ${cell.dateStr.split('-').reverse().join('/')}`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-neutral-400 hover:text-emerald-700 hover:bg-emerald-50 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Posts inside this day */}
                    <div className="space-y-1.5 flex-1">
                      {dayPosts.map((post) => {
                        const st = STATUS_META[post.status];
                        const fmt = FORMAT_META[post.format];
                        const postClient = clientMap.get(post.clientId);
                        const thumb = post.media[0];

                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => setSelectedPostId(post.id)}
                            style={
                              mode === 'all' && postClient?.accentColor
                                ? { borderLeftColor: postClient.accentColor, borderLeftWidth: 3 }
                                : undefined
                            }
                            className={`w-full text-left rounded-lg border px-2 py-1.5 transition cursor-pointer shadow-2xs ${st.pillBorderCls}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-neutral-900">
                                <Clock className="w-2.5 h-2.5 text-neutral-500 shrink-0" />
                                {post.scheduledTime || '--:--'}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {post.highResUrl && (
                                  <span
                                    title="Link do Drive (Alta qualidade) vinculado"
                                    className="text-blue-600"
                                  >
                                    <HardDrive className="w-3 h-3" />
                                  </span>
                                )}
                                <span className="text-neutral-500" title={fmt.label}>
                                  {fmt.icon}
                                </span>
                                <span
                                  className={`w-2 h-2 rounded-full ${st.dotCls}`}
                                  title={st.label}
                                />
                              </div>
                            </div>

                            {mode === 'all' && postClient && (
                              <p className="text-[10px] font-bold text-neutral-500 truncate mt-0.5">
                                {postClient.name}
                              </p>
                            )}

                            <div className="flex items-center gap-1.5 mt-0.5">
                              {thumb && (
                                <div className="w-5 h-5 rounded overflow-hidden bg-neutral-200 shrink-0">
                                  {thumb.posterUrl ? (
                                    <img
                                      src={thumb.posterUrl}
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  ) : thumb.kind === 'video' ? (
                                    <div className="w-full h-full bg-neutral-800 flex items-center justify-center">
                                      <Film className="w-2.5 h-2.5 text-white" />
                                    </div>
                                  ) : (
                                    <img
                                      src={thumb.url}
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                              )}
                              <p className="text-[11px] font-semibold text-neutral-800 truncate leading-tight">
                                {post.title}
                              </p>
                            </div>

                            {post.publishStatus && post.publishStatus !== 'not_scheduled' && (
                              <div className="mt-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                    PUBLISH_STATUS_META[post.publishStatus].badgeCls
                                  }`}
                                >
                                  {post.publishStatus === 'published' ? (
                                    <CheckCheck className="w-2.5 h-2.5" />
                                  ) : (
                                    <CalendarCheck className="w-2.5 h-2.5" />
                                  )}
                                  {PUBLISH_STATUS_META[post.publishStatus].shortLabel}
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Agenda Layout (Chronological List by Day) */
        <div className="space-y-3">
          {agendaDays.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-12 text-center">
              <CalendarIcon className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-neutral-800">
                Nenhuma publicação agendada em {formatMonthLabel(viewYear, viewMonth)}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Use as setas acima para navegar entre meses ou clique em um mês com posts.
              </p>
            </div>
          ) : (
            agendaDays.map(([dateStr, dayPosts]) => (
              <div
                key={dateStr}
                className="bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-2xs"
              >
                <div className="px-4 py-2.5 bg-neutral-50 border-b border-neutral-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-extrabold ${
                        dateStr === todayYmd ? 'text-blue-700' : 'text-neutral-900'
                      }`}
                    >
                      {formatDatePtLong(dateStr)}
                    </span>
                    {dateStr === todayYmd && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                        HOJE
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-400">
                    {dayPosts.length} {dayPosts.length === 1 ? 'post' : 'posts'}
                  </span>
                </div>

                <div className="divide-y divide-neutral-100">
                  {dayPosts.map((post) => {
                    const st = STATUS_META[post.status];
                    const fmt = FORMAT_META[post.format];
                    const postClient = clientMap.get(post.clientId);
                    const thumb = post.media[0];

                    return (
                      <div
                        key={post.id}
                        className="p-3.5 sm:px-4 flex flex-wrap items-center gap-3 hover:bg-neutral-50/70 transition"
                      >
                        <div className="w-16 shrink-0">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-900 text-white text-xs font-extrabold">
                            <Clock className="w-3 h-3" />
                            {post.scheduledTime || '--:--'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedPostId(post.id)}
                          className="w-11 h-14 rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0"
                        >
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
                          ) : null}
                        </button>

                        <div
                          onClick={() => setSelectedPostId(post.id)}
                          className="flex-1 min-w-[200px] cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mode === 'all' && postClient && (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded-md">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: postClient.accentColor || '#152840' }}
                                />
                                {postClient.name}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600 text-[11px] font-semibold">
                              {fmt.icon}
                              {fmt.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeCls}`}
                            >
                              {st.label}
                            </span>
                            {post.publishStatus && post.publishStatus !== 'not_scheduled' && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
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
                          </div>
                          <p className="text-sm font-bold text-neutral-950 mt-1 truncate">
                            {post.title}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                          {post.highResUrl && (
                            <a
                              href={post.highResUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold inline-flex items-center gap-1 transition"
                              title="Abrir peça em alta no Drive"
                            >
                              <HardDrive className="w-3.5 h-3.5" />
                              <span>Drive</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedPostId(post.id)}
                            className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Kit / Baixar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Publishing Kit Modal */}
      {selectedPost && (
        <PostPublishingKitModal
          post={selectedPost}
          client={clientMap.get(selectedPost.clientId) || activeClient}
          campaign={campaignMap.get(selectedPost.campaignId) || activeCampaign}
          onClose={() => setSelectedPostId(null)}
          onEdit={onEditPost}
          onPostUpdated={onPostUpdated}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
