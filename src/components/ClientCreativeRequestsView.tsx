import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Film,
  Flame,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  MessageSquareText,
  Package,
  Paperclip,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ClientProfile,
  CommentAttachment,
  CreativeRequest,
  CreativeRequestFormat,
} from '../types';
import {
  createClientCreativeRequest,
  fetchClientCreativeRequests,
  uploadFile,
} from '../lib/api';
import {
  REQUEST_FORMAT_META,
  REQUEST_STATUS_META,
  formatDatePtBr,
  formatDateTimePtBr,
} from '../lib/creativeRequests';

interface ClientCreativeRequestsViewProps {
  client: Omit<ClientProfile, 'notes'>;
  clientSlug: string;
  clientToken: string;
  reviewerName: string;
  onReviewerNameChange: (name: string) => void;
  onGoToApproval: () => void;
  onNotify: (msg: string) => void;
}

const FORMAT_ICONS: Record<CreativeRequestFormat, React.ReactNode> = {
  feed: <ImageIcon className="w-3.5 h-3.5" />,
  carousel: <Layers className="w-3.5 h-3.5" />,
  reels: <Film className="w-3.5 h-3.5" />,
  story: <Smartphone className="w-3.5 h-3.5" />,
  combo: <Package className="w-3.5 h-3.5" />,
  other: <Sparkles className="w-3.5 h-3.5" />,
};

export const ClientCreativeRequestsView: React.FC<ClientCreativeRequestsViewProps> = ({
  client,
  clientSlug,
  clientToken,
  reviewerName,
  onReviewerNameChange,
  onGoToApproval,
  onNotify,
}) => {
  const [requests, setRequests] = useState<CreativeRequest[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // Streamlined, fast form state (only the essentials)
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<CreativeRequestFormat>('feed');
  const [briefingDetails, setBriefingDetails] = useState('');
  const [desiredDate, setDesiredDate] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [referenceLinks, setReferenceLinks] = useState<string[]>([]);
  const [newLinkInput, setNewLinkInput] = useState('');
  const [attachments, setAttachments] = useState<CommentAttachment[]>([]);

  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<CreativeRequest | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const loadRequests = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetchClientCreativeRequests(clientSlug, clientToken);
      setRequests(res.requests);
    } catch {
      // ignore initial load error
    } finally {
      setLoadingList(false);
    }
  }, [clientSlug, clientToken]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleUploadImages = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArr.length === 0) {
      setError('Envie imagens (JPG, PNG, WebP ou print colado com Ctrl+V).');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      for (const file of fileArr) {
        setUploadPct(0);
        const uploaded = await uploadFile(file, {
          clientSlug,
          clientToken,
          onProgress: (pct) => setUploadPct(pct),
        });
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            url: uploaded.url,
            name: uploaded.name,
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      handleUploadImages(files);
    }
  };

  const handleAddLink = () => {
    const raw = newLinkInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!referenceLinks.includes(normalized)) {
      setReferenceLinks((prev) => [...prev, normalized]);
    }
    setNewLinkInput('');
  };

  const resetForm = () => {
    setTitle('');
    setFormat('feed');
    setBriefingDetails('');
    setDesiredDate('');
    setIsUrgent(false);
    setReferenceLinks([]);
    setNewLinkInput('');
    setAttachments([]);
    setError(null);
    setSubmittedRequest(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!reviewerName.trim()) {
      setError('Informe o seu nome antes de enviar.');
      nameInputRef.current?.focus();
      return;
    }
    if (!title.trim()) {
      setError('Diga em poucas palavras o assunto do criativo.');
      return;
    }
    if (!briefingDetails.trim()) {
      setError('Conte rapidinho sua ideia ou o que precisa aparecer na arte.');
      return;
    }

    const finalLinks = [...referenceLinks];
    if (newLinkInput.trim()) {
      const normalized = /^https?:\/\//i.test(newLinkInput.trim())
        ? newLinkInput.trim()
        : `https://${newLinkInput.trim()}`;
      if (!finalLinks.includes(normalized)) finalLinks.push(normalized);
    }

    setSubmitting(true);
    try {
      const res = await createClientCreativeRequest({
        slug: clientSlug,
        token: clientToken,
        requesterName: reviewerName.trim(),
        title: title.trim(),
        format,
        quantity: 1,
        goal: 'outro',
        desiredDate: desiredDate || undefined,
        priority: isUrgent ? 'urgente' : 'normal',
        headlineText: '',
        briefingDetails: briefingDetails.trim(),
        cta: '',
        referenceLinks: finalLinks,
        attachments,
      });
      setRequests((prev) => [res.request, ...prev]);
      setSubmittedRequest(res.request);
      setExpandedId(res.request.id);
      onNotify('Solicitação enviada para a agência!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar sua solicitação.');
    } finally {
      setSubmitting(false);
    }
  };

  const accent = client.accentColor || '#152840';

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-20">
      {/* Compact Hero */}
      <div
        className="rounded-3xl px-6 py-5 sm:px-7 sm:py-6 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          background: `linear-gradient(135deg, ${accent} 0%, #0f172a 100%)`,
        }}
      >
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
            {client.name} · Novo Pedido
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Solicitar criativo
          </h1>
          <p className="text-xs sm:text-sm text-white/80 mt-1 max-w-xl">
            Mande sua ideia de forma rápida — nossa equipe lapida o conteúdo, cria o design e envia para sua aprovação.
          </p>
        </div>

        {client.avatarUrl && (
          <img
            src={client.avatarUrl}
            alt={client.name}
            className="w-12 h-12 rounded-2xl object-cover border-2 border-white/70 bg-white shrink-0 hidden sm:block"
          />
        )}
      </div>

      {/* Main Layout */}
      <div className="mt-6 grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
        {/* LEFT: Single Clean Fast Form */}
        <div>
          {submittedRequest ? (
            <div className="bg-white rounded-3xl border border-emerald-200 p-7 sm:p-9 shadow-2xs text-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-4">
                Pedido enviado para a agência!
              </h2>
              <p className="text-sm text-neutral-600 mt-2 max-w-md mx-auto leading-relaxed">
                Recebemos <strong>"{submittedRequest.title}"</strong>. Agora deixa com a gente — assim que ficar pronto, aparece na aba de Aprovação.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-bold inline-flex items-center gap-2 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Enviar outro pedido</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToApproval}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-200 text-sm font-semibold transition"
                >
                  Voltar para Aprovação
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              onPaste={handlePaste}
              className="bg-white rounded-3xl border border-neutral-200/90 p-5 sm:p-7 shadow-[0_1px_8px_rgba(15,23,42,0.03)] space-y-5"
            >
              {/* Row 1: Name + Subject */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    Seu nome *
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    required
                    value={reviewerName}
                    onChange={(e) => onReviewerNameChange(e.target.value)}
                    placeholder="Ex.: Maria Silva"
                    className="w-full rounded-xl bg-[#F5F5F7] border border-transparent focus:border-neutral-400 focus:bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    O que você precisa? *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Promoção da semana, Aviso de feriado..."
                    className="w-full rounded-xl bg-[#F5F5F7] border border-transparent focus:border-neutral-400 focus:bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Row 2: Compact Format Pills */}
              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-2">
                  Formato
                </label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(REQUEST_FORMAT_META) as CreativeRequestFormat[]).map((key) => {
                    const active = format === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFormat(key)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                          active
                            ? 'bg-neutral-950 text-white border-neutral-950 shadow-2xs'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                        }`}
                      >
                        {FORMAT_ICONS[key]}
                        <span>{REQUEST_FORMAT_META[key].label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Single Idea / Details Textarea */}
              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                  Conte sua ideia e o que não pode faltar *
                </label>
                <textarea
                  rows={5}
                  required
                  value={briefingDetails}
                  onChange={(e) => setBriefingDetails(e.target.value)}
                  placeholder="Escreva do seu jeito: qual é a ideia, informações importantes (preço, data, horário, promoção, frase) ou quantos slides imagina. O resto a gente lapida!"
                  className="w-full rounded-xl bg-[#F5F5F7] border border-transparent focus:border-neutral-400 focus:bg-white px-3.5 py-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition leading-relaxed"
                />
              </div>

              {/* Row 4: Date + Urgent Toggle */}
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    Pra quando você precisa? <span className="font-normal text-neutral-400">(opcional)</span>
                  </label>
                  <input
                    type="date"
                    value={desiredDate}
                    onChange={(e) => setDesiredDate(e.target.value)}
                    className="w-full rounded-xl bg-[#F5F5F7] border border-transparent focus:border-neutral-400 focus:bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:outline-none transition"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setIsUrgent((u) => !u)}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition h-[42px] ${
                    isUrgent
                      ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                      : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{isUrgent ? 'Marcado como urgente' : 'É urgente?'}</span>
                </button>
              </div>

              {/* Row 5: Optional Attachments & Reference Link */}
              <div className="pt-3 border-t border-neutral-100 space-y-3">
                <p className="text-xs font-bold text-neutral-700">
                  Fotos, prints ou link de referência{' '}
                  <span className="font-normal text-neutral-400">(opcional)</span>
                </p>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <label
                    className={`px-4 py-2.5 rounded-xl border border-dashed text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition shrink-0 ${
                      uploading
                        ? 'border-blue-400 bg-blue-50 text-blue-700'
                        : 'border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-neutral-700'
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploading}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) handleUploadImages(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    {uploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Enviando{uploadPct > 0 ? ` ${uploadPct}%` : '...'}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Anexar fotos / prints (ou Ctrl+V)</span>
                      </>
                    )}
                  </label>

                  <div className="flex flex-1 gap-2">
                    <div className="relative flex-1">
                      <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={newLinkInput}
                        onChange={(e) => setNewLinkInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddLink();
                          }
                        }}
                        placeholder="Cole um link (Instagram, Drive, inspiração)..."
                        className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-transparent focus:border-neutral-400 focus:bg-white text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition"
                      />
                    </div>
                    {newLinkInput.trim() && (
                      <button
                        type="button"
                        onClick={handleAddLink}
                        className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold shrink-0"
                      >
                        + Link
                      </button>
                    )}
                  </div>
                </div>

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100"
                      >
                        <img
                          src={att.url}
                          alt={att.name || 'Anexo'}
                          onClick={() => setZoomImage(att.url)}
                          className="w-full h-full object-cover cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600"
                          title="Remover"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {referenceLinks.length > 0 && (
                  <div className="space-y-1.5">
                    {referenceLinks.map((link, idx) => (
                      <div
                        key={`${link}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs"
                      >
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-700 hover:underline truncate inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{link}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setReferenceLinks((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-neutral-400 hover:text-rose-600 p-0.5 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="w-full sm:w-auto px-7 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Enviar solicitação</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* RIGHT: Sent Requests Tracker */}
        <aside className="xl:sticky xl:top-20">
          <div className="bg-white rounded-3xl border border-neutral-200/90 p-5 shadow-[0_1px_8px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-neutral-800" />
                <h2 className="text-sm font-extrabold text-neutral-950">
                  Seus pedidos
                </h2>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                {requests.length}
              </span>
            </div>

            {loadingList ? (
              <div className="py-10 flex justify-center text-neutral-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : requests.length === 0 ? (
              <div className="py-10 text-center">
                <ClipboardList className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-neutral-700">
                  Nenhum pedido enviado ainda
                </p>
                <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                  Os pedidos que você enviar aparecem aqui com o status e o retorno da agência.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {requests.map((req) => {
                  const statusMeta = REQUEST_STATUS_META[req.status];
                  const formatMeta = REQUEST_FORMAT_META[req.format];
                  const isOpen = expandedId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-neutral-200 bg-neutral-50/50 hover:bg-white transition overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : req.id)}
                        className="w-full p-3.5 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${statusMeta.badgeCls}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotCls}`} />
                            {statusMeta.clientLabel}
                          </span>
                          <span className="text-[10px] text-neutral-400 whitespace-nowrap">
                            {formatDateTimePtBr(req.createdAt).split(' ')[0]}
                          </span>
                        </div>

                        <p className="text-xs font-extrabold text-neutral-900 mt-2 leading-snug">
                          {req.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-neutral-500">
                          <span className="inline-flex items-center gap-1 font-medium text-neutral-700">
                            {FORMAT_ICONS[req.format]}
                            {formatMeta.shortLabel}
                          </span>
                          {req.desiredDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDatePtBr(req.desiredDate)}
                            </span>
                          )}
                          {req.attachments.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Paperclip className="w-3 h-3" />
                              {req.attachments.length}
                            </span>
                          )}
                        </div>

                        {req.agencyResponse && (
                          <div className="mt-2.5 rounded-xl bg-blue-50 border border-blue-200/80 px-3 py-2 text-[11px] text-blue-900">
                            <p className="font-bold text-blue-700 flex items-center gap-1 mb-0.5">
                              <MessageSquareText className="w-3 h-3" />
                              <span>Retorno da agência:</span>
                            </p>
                            <p className="leading-relaxed whitespace-pre-wrap">
                              {req.agencyResponse}
                            </p>
                          </div>
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-neutral-200/70 bg-white space-y-2.5 text-xs">
                          <p className="text-[11px] text-neutral-500">
                            Enviado por <strong className="text-neutral-800">{req.requesterName}</strong> em{' '}
                            {formatDateTimePtBr(req.createdAt)}
                          </p>
                          {req.briefingDetails && (
                            <p className="text-neutral-800 whitespace-pre-wrap leading-relaxed">
                              {req.briefingDetails}
                            </p>
                          )}
                          {req.headlineText && (
                            <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed">
                              {req.headlineText}
                            </p>
                          )}
                          {req.referenceLinks.length > 0 && (
                            <div className="space-y-1">
                              {req.referenceLinks.map((lnk, i) => (
                                <a
                                  key={i}
                                  href={lnk}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block text-[11px] text-blue-600 hover:underline truncate"
                                >
                                  {lnk}
                                </a>
                              ))}
                            </div>
                          )}
                          {req.attachments.length > 0 && (
                            <div className="grid grid-cols-4 gap-1.5 pt-1">
                              {req.attachments.map((att) => (
                                <img
                                  key={att.id}
                                  src={att.url}
                                  alt={att.name || 'Anexo'}
                                  onClick={() => setZoomImage(att.url)}
                                  className="w-full aspect-square object-cover rounded-lg border border-neutral-200 cursor-zoom-in"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Image Lightbox */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImage}
            alt="Referência ampliada"
            className="max-w-full max-h-[90vh] rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
