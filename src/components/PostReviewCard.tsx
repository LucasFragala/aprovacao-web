import React, { useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  MessageSquare,
  Paperclip,
  X,
} from 'lucide-react';
import type { CommentAttachment, PostItem, PostStatus } from '../types';
import { uploadFile } from '../lib/api';
import { MediaViewer } from './MediaViewer';

interface PostReviewCardProps {
  post: PostItem;
  indexNumber: number;
  isHighlighted: boolean;
  clientSlug: string;
  clientToken: string;
  reviewerName: string;
  onRequireName: () => void;
  onSubmitDecision: (params: {
    postId: string;
    action: 'approved' | 'changes_requested' | 'rejected' | 'comment';
    text: string;
    attachments: CommentAttachment[];
  }) => Promise<void>;
  onOpenStoryPreview?: (postId: string) => void;
}

const STATUS_META: Record<PostStatus, { label: string; badgeClass: string }> = {
  pending: {
    label: 'Pendente',
    badgeClass: 'bg-neutral-100 text-neutral-600 border border-neutral-200',
  },
  approved: {
    label: 'Aprovado',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  changes_requested: {
    label: 'Com ajustes',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  rejected: {
    label: 'Reprovado',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
};

const FORMAT_LABELS: Record<PostItem['format'], string> = {
  feed: 'FEED',
  carousel: 'CARROSSEL',
  reels: 'REELS',
  story: 'STORY',
};

const ACTION_LABELS: Record<string, string> = {
  approved: 'Aprovado',
  changes_requested: 'Pediu ajustes',
  rejected: 'Reprovado',
  comment: 'Comentário',
  revised: 'Nova versão enviada',
};

function formatDateBr(isoDate: string, time?: string) {
  if (!isoDate) return 'Data a definir';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const monthLabel = months[Number(m) - 1] || m;
  return `${d} ${monthLabel} ${y}${time ? ` · ${time}` : ''}`;
}

function formatTimestamp(iso: string) {
  try {
    const dt = new Date(iso);
    return dt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const PostReviewCard: React.FC<PostReviewCardProps> = ({
  post,
  indexNumber,
  isHighlighted,
  clientSlug,
  clientToken,
  reviewerName,
  onRequireName,
  onSubmitDecision,
  onOpenStoryPreview,
}) => {
  const [commentText, setCommentText] = useState('');
  const [attachments, setAttachments] = useState<CommentAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [zoomAttachment, setZoomAttachment] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const meta = STATUS_META[post.status];

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!arr.length) return;
    setLocalError(null);
    setUploading(true);
    try {
      const uploaded: CommentAttachment[] = [];
      for (const file of arr) {
        const res = await uploadFile(file, { clientSlug, clientToken });
        uploaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: res.url,
          name: res.name,
        });
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao enviar imagem de referência.');
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgs: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imgs.push(file);
      }
    }
    if (imgs.length > 0) {
      e.preventDefault();
      handleFiles(imgs);
    }
  };

  const handleAction = async (action: 'approved' | 'changes_requested' | 'rejected' | 'comment') => {
    setLocalError(null);
    if (!reviewerName.trim()) {
      setLocalError('Informe o seu nome no campo no topo da página antes de enviar.');
      onRequireName();
      return;
    }
    if (
      (action === 'changes_requested' || action === 'rejected' || action === 'comment') &&
      !commentText.trim() &&
      attachments.length === 0
    ) {
      setLocalError(
        action === 'comment'
          ? 'Escreva um comentário ou anexe uma imagem.'
          : 'Descreva o ajuste desejado ou anexe uma imagem de referência.'
      );
      return;
    }

    setSubmitting(action);
    try {
      await onSubmitDecision({
        postId: post.id,
        action,
        text: commentText.trim(),
        attachments,
      });
      setCommentText('');
      setAttachments([]);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Não foi possível registrar sua resposta.');
    } finally {
      setSubmitting(null);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(post.caption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <article
        id={`post-card-${post.id}`}
        className={`bg-white rounded-2xl border transition-all p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] ${
          isHighlighted
            ? 'border-blue-500 ring-2 ring-blue-500/20'
            : 'border-neutral-200/90 hover:border-neutral-300'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,330px)_1fr] gap-6 items-start">
          {/* Left: Interactive Dynamic Media */}
          <div>
            <MediaViewer
              media={post.media}
              format={post.format}
              title={post.title}
              onOpenStoryPreview={
                post.format === 'story' && onOpenStoryPreview
                  ? () => onOpenStoryPreview(post.id)
                  : undefined
              }
            />
          </div>

          {/* Right: Focused Publication Details + Actions */}
          <div className="flex flex-col min-w-0">
            {/* Top metadata bar */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-neutral-400">
                  <span>PUBLICAÇÃO {indexNumber}</span>
                  <span>·</span>
                  <span className="text-neutral-600">{FORMAT_LABELS[post.format]}</span>
                  {post.category && (
                    <>
                      <span>·</span>
                      <span>{post.category}</span>
                    </>
                  )}
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-neutral-950 mt-1 leading-snug">
                  {post.title}
                </h3>
              </div>

              <span className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${meta.badgeClass}`}>
                {meta.label}
              </span>
            </div>

            {/* Scheduled Date Pill */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-700">
                <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                <span>Publicação prevista:</span>
                <strong className="text-neutral-900">{formatDateBr(post.scheduledDate, post.scheduledTime)}</strong>
              </span>
            </div>

            {/* Caption Box */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Legenda da publicação
                </span>
                {post.caption && (
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-900 transition"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-600">Copiada</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar legenda</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="text-[14px] leading-relaxed text-neutral-700 whitespace-pre-line bg-[#FAFAFC] border border-neutral-100 rounded-xl p-3.5">
                {post.caption || <span className="italic text-neutral-400">Sem legenda informada.</span>}
              </div>
            </div>

            {/* Comments & Revision Timeline */}
            {post.comments.length > 0 && (
              <div className="mt-4 space-y-2.5">
                {post.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl px-3.5 py-2.5 text-[13px] border ${
                      c.authorRole === 'admin'
                        ? 'bg-blue-50/60 border-blue-100 text-neutral-800'
                        : 'bg-neutral-100/80 border-neutral-200/70 text-neutral-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 mb-1">
                      <span>{formatTimestamp(c.createdAt)}</span>
                      <span>·</span>
                      <span className="font-semibold text-neutral-700">{c.authorName}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          c.action === 'approved'
                            ? 'text-emerald-700'
                            : c.action === 'changes_requested'
                            ? 'text-amber-700'
                            : c.action === 'rejected'
                            ? 'text-rose-700'
                            : c.action === 'revised'
                            ? 'text-blue-700'
                            : 'text-neutral-600'
                        }`}
                      >
                        {ACTION_LABELS[c.action] || c.action}
                      </span>
                    </div>
                    {c.text && <p className="whitespace-pre-line leading-relaxed">{c.text}</p>}
                    {c.attachments && c.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {c.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => setZoomAttachment(att.url)}
                            className="group relative w-20 h-20 rounded-lg overflow-hidden border border-neutral-300 bg-white shadow-sm hover:ring-2 hover:ring-blue-500 transition"
                            title="Clique para ampliar imagem anexada"
                          >
                            <img src={att.url} alt={att.name || 'Anexo'} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Adjustment / Comment Composer */}
            <div className="mt-4 pt-3 border-t border-neutral-100">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onPaste={handlePaste}
                rows={2}
                placeholder="Comentário ou ajuste (obrigatório para ajustes ou reprovação · você também pode colar um print com Ctrl+V)"
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-400 focus:ring-2 focus:ring-neutral-200/60 resize-y"
              />

              {/* Attached reference images preview */}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-50"
                    >
                      <img src={att.url} alt={att.name || 'Referência'} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-black"
                        title="Remover anexo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Attach Image Toolbar */}
              <div className="flex items-center justify-between gap-2 mt-2">
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-950 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 transition disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    <span>{uploading ? 'Enviando imagem...' : 'Anexar imagem de ajuste'}</span>
                  </button>
                </div>

                {attachments.length > 0 && (
                  <span className="text-[11px] text-neutral-500 inline-flex items-center gap-1">
                    <Paperclip className="w-3 h-3" />
                    {attachments.length} {attachments.length === 1 ? 'imagem anexada' : 'imagens anexadas'}
                  </span>
                )}
              </div>

              {localError && (
                <p className="mt-2 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {localError}
                </p>
              )}

              {/* Decision Buttons (matching Cortes de Lisboa reference clarity) */}
              <div className="flex flex-wrap items-center gap-2 mt-3.5">
                <button
                  type="button"
                  disabled={Boolean(submitting) || uploading}
                  onClick={() => handleAction('approved')}
                  className="px-4 py-2 rounded-lg bg-[#1B7A43] hover:bg-[#166537] text-white text-xs sm:text-sm font-semibold transition shadow-sm disabled:opacity-50"
                >
                  {submitting === 'approved' ? 'Salvando...' : 'Aprovar'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(submitting) || uploading}
                  onClick={() => handleAction('changes_requested')}
                  className="px-4 py-2 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#854D0E] border border-[#F59E0B]/60 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
                >
                  {submitting === 'changes_requested' ? 'Enviando...' : 'Pedir ajustes'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(submitting) || uploading}
                  onClick={() => handleAction('rejected')}
                  className="px-4 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
                >
                  {submitting === 'rejected' ? 'Enviando...' : 'Reprovar'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(submitting) || uploading}
                  onClick={() => handleAction('comment')}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 text-xs sm:text-sm font-medium transition inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Só comentar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>

      {zoomAttachment && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomAttachment(null)}
        >
          <button
            type="button"
            onClick={() => setZoomAttachment(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomAttachment}
            alt="Imagem de referência ampliada"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};
