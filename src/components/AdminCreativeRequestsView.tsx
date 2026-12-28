import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Flame,
  Image as ImageIcon,
  Inbox,
  Layers,
  Link2,
  Loader2,
  MessageSquareText,
  Package,
  Paperclip,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  Smartphone,
  Sparkles,
  StickyNote,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  ClientProfile,
  CreativeRequest,
  CreativeRequestFormat,
  CreativeRequestPriority,
  CreativeRequestStatus,
} from '../types';
import {
  buildClientPortalUrl,
  deleteAdminCreativeRequest,
  updateAdminCreativeRequest,
} from '../lib/api';
import {
  REQUEST_FORMAT_META,
  REQUEST_PRIORITY_META,
  REQUEST_STATUS_META,
  buildBriefingCopyText,
  formatDatePtBr,
  formatDateTimePtBr,
} from '../lib/creativeRequests';

interface AdminCreativeRequestsViewProps {
  mode: 'client' | 'all';
  requests: CreativeRequest[];
  clients: ClientProfile[];
  activeClient?: ClientProfile | null;
  loading?: boolean;
  onRefresh: () => void;
  onRequestUpdated: (updated: CreativeRequest) => void;
  onRequestDeleted: (requestId: string) => void;
  onCreatePostFromRequest?: (req: CreativeRequest) => void;
  onOpenClient?: (clientId: string) => void;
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

const ALL_STATUSES: CreativeRequestStatus[] = [
  'new',
  'in_review',
  'in_production',
  'delivered',
  'archived',
];

export const AdminCreativeRequestsView: React.FC<AdminCreativeRequestsViewProps> = ({
  mode,
  requests,
  clients,
  activeClient,
  loading = false,
  onRefresh,
  onRequestUpdated,
  onRequestDeleted,
  onCreatePostFromRequest,
  onOpenClient,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<CreativeRequestStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<CreativeRequestPriority | 'all'>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Editable agency feedback & internal notes for selected request
  const [agencyResponse, setAgencyResponse] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedBriefingLink, setCopiedBriefingLink] = useState(false);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientProfile>();
    for (const c of clients) m.set(c.id, c);
    return m;
  }, [clients]);

  const statusCounts = useMemo(() => {
    const base =
      mode === 'all' && clientFilter !== 'all'
        ? requests.filter((r) => r.clientId === clientFilter)
        : requests;
    const c: Record<CreativeRequestStatus | 'all', number> = {
      all: base.length,
      new: 0,
      in_review: 0,
      in_production: 0,
      delivered: 0,
      archived: 0,
    };
    for (const r of base) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [requests, mode, clientFilter]);

  const filteredRequests = useMemo(() => {
    let list = requests;
    if (mode === 'all' && clientFilter !== 'all') {
      list = list.filter((r) => r.clientId === clientFilter);
    }
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (priorityFilter !== 'all') {
      list = list.filter((r) => r.priority === priorityFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        const cli = clientMap.get(r.clientId);
        return (
          r.title.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q) ||
          r.headlineText.toLowerCase().includes(q) ||
          r.briefingDetails.toLowerCase().includes(q) ||
          (cli?.name.toLowerCase().includes(q) ?? false)
        );
      });
    }
    return list;
  }, [requests, mode, clientFilter, statusFilter, priorityFilter, search, clientMap]);

  const selectedRequest = useMemo(() => {
    if (filteredRequests.length === 0) return null;
    return filteredRequests.find((r) => r.id === selectedId) || filteredRequests[0];
  }, [filteredRequests, selectedId]);

  useEffect(() => {
    if (selectedRequest) {
      setSelectedId(selectedRequest.id);
      setAgencyResponse(selectedRequest.agencyResponse || '');
      setAdminNotes(selectedRequest.adminNotes || '');
    } else {
      setAgencyResponse('');
      setAdminNotes('');
    }
  }, [selectedRequest?.id]);

  const handleStatusChange = async (req: CreativeRequest, nextStatus: CreativeRequestStatus) => {
    if (req.status === nextStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await updateAdminCreativeRequest(req.id, { status: nextStatus });
      onRequestUpdated(res.request);
      onNotify(`Status atualizado para "${REQUEST_STATUS_META[nextStatus].label}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handlePriorityChange = async (
    req: CreativeRequest,
    nextPriority: CreativeRequestPriority
  ) => {
    if (req.priority === nextPriority) return;
    try {
      const res = await updateAdminCreativeRequest(req.id, { priority: nextPriority });
      onRequestUpdated(res.request);
      onNotify(`Prioridade alterada para ${REQUEST_PRIORITY_META[nextPriority].label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alterar prioridade.');
    }
  };

  const handleSaveFeedback = async (req: CreativeRequest) => {
    setSavingNotes(true);
    try {
      const res = await updateAdminCreativeRequest(req.id, {
        agencyResponse: agencyResponse.trim(),
        adminNotes: adminNotes.trim(),
      });
      onRequestUpdated(res.request);
      onNotify('Retorno e anotações salvos!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar anotações.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDelete = async (req: CreativeRequest) => {
    if (!window.confirm(`Excluir a solicitação "${req.title}" permanentemente?`)) return;
    try {
      await deleteAdminCreativeRequest(req.id);
      onRequestDeleted(req.id);
      onNotify('Solicitação removida.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir solicitação.');
    }
  };

  const handleCopyBriefing = async (req: CreativeRequest) => {
    const cli = clientMap.get(req.clientId) || activeClient;
    const text = buildBriefingCopyText(req, cli?.name);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(req.id);
      onNotify('Briefing completo copiado!');
      setTimeout(() => setCopiedId((cur) => (cur === req.id ? null : cur)), 2000);
    } catch {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  const handleCopyHeadline = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Texto da arte copiado!');
    } catch {
      // ignore
    }
  };

  const briefingDirectUrl = activeClient
    ? buildClientPortalUrl(activeClient.slug, activeClient.token, { view: 'solicitar' })
    : '';

  const handleCopyDirectBriefingLink = async () => {
    if (!briefingDirectUrl) return;
    try {
      await navigator.clipboard.writeText(briefingDirectUrl);
      setCopiedBriefingLink(true);
      onNotify('Link direto do formulário de briefing copiado!');
      setTimeout(() => setCopiedBriefingLink(false), 2200);
    } catch {
      onNotify('Copie o link manualmente.');
    }
  };

  const selectedClient = selectedRequest
    ? clientMap.get(selectedRequest.clientId) || activeClient || null
    : null;

  const hasUnsavedFeedback =
    selectedRequest &&
    (agencyResponse.trim() !== (selectedRequest.agencyResponse || '').trim() ||
      adminNotes.trim() !== (selectedRequest.adminNotes || '').trim());

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-4 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                statusFilter === 'all'
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
              }`}
            >
              Todas ({statusCounts.all})
            </button>
            {ALL_STATUSES.map((st) => {
              const meta = REQUEST_STATUS_META[st];
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(active ? 'all' : st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : `${meta.badgeCls} hover:opacity-85`
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : meta.dotCls}`}
                  />
                  <span>{meta.label}</span>
                  <span className="opacity-80">({statusCounts[st]})</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'client' && activeClient && (
              <>
                <button
                  type="button"
                  onClick={handleCopyDirectBriefingLink}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  {copiedBriefingLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedBriefingLink ? 'Link do briefing copiado!' : 'Copiar link de briefing'}
                  </span>
                </button>
                <a
                  href={briefingDirectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir formulário</span>
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 inline-flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {/* Search & Secondary Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, solicitante, texto da arte..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-neutral-100 text-xs text-neutral-800 placeholder:text-neutral-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-200"
            />
          </div>

          {mode === 'all' && (
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 focus:outline-none"
            >
              <option value="all">Todos os clientes</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as CreativeRequestPriority | 'all')}
            className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 focus:outline-none"
          >
            <option value="all">Todas prioridades</option>
            <option value="urgente">Urgente</option>
            <option value="alta">Alta</option>
            <option value="normal">Normal</option>
          </select>
        </div>
      </div>

      {/* Inbox Body */}
      {loading && requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-14 text-center">
          <Inbox className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
          <p className="text-sm font-extrabold text-neutral-800">
            {requests.length === 0
              ? 'Nenhuma solicitação de criativo recebida ainda'
              : 'Nenhuma solicitação corresponde aos filtros atuais'}
          </p>
          <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto leading-relaxed">
            {requests.length === 0
              ? 'Envie o link da aba "Solicitar Criativo" para o cliente. Todo briefing preenchido por ele cairá automaticamente nesta caixa.'
              : 'Tente limpar a busca ou mudar o filtro de status.'}
          </p>
          {requests.length === 0 && mode === 'client' && activeClient && (
            <button
              type="button"
              onClick={handleCopyDirectBriefingLink}
              className="mt-4 px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Copiar link do formulário de briefing</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-5 items-start">
          {/* Left Column: Inbox Cards List */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-3 space-y-2 max-h-[76vh] overflow-y-auto shadow-2xs">
            {filteredRequests.map((req) => {
              const cli = clientMap.get(req.clientId);
              const statusMeta = REQUEST_STATUS_META[req.status];
              const priorityMeta = REQUEST_PRIORITY_META[req.priority];
              const formatMeta = REQUEST_FORMAT_META[req.format];
              const isSelected = selectedRequest?.id === req.id;

              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedId(req.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition ${
                    isSelected
                      ? 'bg-neutral-950 text-white border-neutral-950 shadow-sm'
                      : req.status === 'new'
                      ? 'bg-blue-50/40 hover:bg-blue-50/80 text-neutral-900 border-blue-200/80'
                      : 'bg-white hover:bg-neutral-50 text-neutral-900 border-neutral-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isSelected ? 'bg-white/15 text-white border-white/20' : statusMeta.badgeCls
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : statusMeta.dotCls
                        }`}
                      />
                      {statusMeta.label}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {req.priority !== 'normal' && (
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isSelected
                              ? 'bg-white/15 text-amber-200 border-white/20'
                              : priorityMeta.badgeCls
                          }`}
                        >
                          {req.priority === 'urgente' && <Flame className="w-2.5 h-2.5" />}
                          {priorityMeta.label}
                        </span>
                      )}
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-white/60' : 'text-neutral-400'
                        }`}
                      >
                        {formatDateTimePtBr(req.createdAt).split(' ')[0]}
                      </span>
                    </div>
                  </div>

                  {mode === 'all' && cli && (
                    <div className="flex items-center gap-1.5 mt-2">
                      {cli.avatarUrl ? (
                        <img
                          src={cli.avatarUrl}
                          alt={cli.name}
                          className="w-4 h-4 rounded-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-4 h-4 rounded-full text-[8px] font-bold text-white flex items-center justify-center"
                          style={{ backgroundColor: cli.accentColor || '#152840' }}
                        >
                          {cli.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-bold truncate ${
                          isSelected ? 'text-white/85' : 'text-neutral-600'
                        }`}
                      >
                        {cli.name}
                      </span>
                    </div>
                  )}

                  <p className="text-sm font-extrabold mt-1.5 leading-snug line-clamp-2">
                    {req.title}
                  </p>

                  <p
                    className={`text-[11px] mt-1 line-clamp-2 leading-relaxed ${
                      isSelected ? 'text-white/75' : 'text-neutral-500'
                    }`}
                  >
                    {req.briefingDetails || req.headlineText}
                  </p>

                  <div
                    className={`flex flex-wrap items-center gap-2.5 mt-2.5 text-[11px] ${
                      isSelected ? 'text-white/75' : 'text-neutral-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {FORMAT_ICONS[req.format]}
                      {formatMeta.shortLabel}
                      {req.quantity > 1 ? ` (${req.quantity})` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {req.requesterName}
                    </span>
                    {req.desiredDate && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDatePtBr(req.desiredDate)}
                      </span>
                    )}
                    {req.attachments.length > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Paperclip className="w-3 h-3" />
                        {req.attachments.length}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Detailed Structured Briefing Inspector */}
          {selectedRequest && (
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
              {/* Detail Header */}
              <div className="p-5 sm:p-6 border-b border-neutral-100 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {selectedClient && (
                      <div className="flex items-center gap-2 mb-2">
                        {selectedClient.avatarUrl ? (
                          <img
                            src={selectedClient.avatarUrl}
                            alt={selectedClient.name}
                            className="w-6 h-6 rounded-full object-cover border border-neutral-200"
                          />
                        ) : (
                          <span
                            className="w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                            style={{ backgroundColor: selectedClient.accentColor || '#152840' }}
                          >
                            {selectedClient.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="text-xs font-extrabold text-neutral-800">
                          {selectedClient.name}
                        </span>
                        <span className="text-xs text-neutral-400">
                          @{selectedClient.instagramHandle}
                        </span>
                        {mode === 'all' && onOpenClient && (
                          <button
                            type="button"
                            onClick={() => onOpenClient(selectedClient.id)}
                            className="text-[11px] font-bold text-blue-600 hover:underline ml-1"
                          >
                            Abrir cliente
                          </button>
                        )}
                      </div>
                    )}

                    <h3 className="text-xl font-extrabold text-neutral-950 leading-tight">
                      {selectedRequest.title}
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1">
                      Enviado por <strong className="text-neutral-800">{selectedRequest.requesterName}</strong> em{' '}
                      {formatDateTimePtBr(selectedRequest.createdAt)}
                    </p>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyBriefing(selectedRequest)}
                      className="px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-700 inline-flex items-center gap-1.5 transition"
                    >
                      {copiedId === selectedRequest.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === selectedRequest.id ? 'Copiado!' : 'Copiar briefing'}
                      </span>
                    </button>

                    {onCreatePostFromRequest && (
                      <button
                        type="button"
                        onClick={() => onCreatePostFromRequest(selectedRequest)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Criar publicação</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(selectedRequest)}
                      className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition"
                      title="Excluir solicitação"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Status Workflow Pills + Priority Selector */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                      Andamento:
                    </span>
                    {ALL_STATUSES.map((st) => {
                      const meta = REQUEST_STATUS_META[st];
                      const active = selectedRequest.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => handleStatusChange(selectedRequest, st)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                            active
                              ? 'bg-neutral-950 text-white border-neutral-950 shadow-2xs'
                              : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Prioridade:
                    </span>
                    <select
                      value={selectedRequest.priority}
                      onChange={(e) =>
                        handlePriorityChange(
                          selectedRequest,
                          e.target.value as CreativeRequestPriority
                        )
                      }
                      className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-bold text-neutral-700"
                    >
                      <option value="normal">Normal</option>
                      <option value="alta">Alta</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Detail Content */}
              <div className="p-5 sm:p-6 space-y-5">
                {/* Key Meta Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Formato
                    </p>
                    <p className="text-xs font-extrabold text-neutral-900 mt-1 flex items-center gap-1.5">
                      {FORMAT_ICONS[selectedRequest.format]}
                      <span>
                        {REQUEST_FORMAT_META[selectedRequest.format].label}
                        {selectedRequest.quantity > 1 ? ` (${selectedRequest.quantity})` : ''}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Data ideal
                    </p>
                    <p className="text-xs font-extrabold text-neutral-900 mt-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                      <span>{formatDatePtBr(selectedRequest.desiredDate)}</span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3 col-span-2 sm:col-span-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Prioridade
                    </p>
                    <p className="text-xs font-extrabold text-neutral-900 mt-1">
                      {REQUEST_PRIORITY_META[selectedRequest.priority].label}
                    </p>
                  </div>
                </div>

                {/* Main Idea / Client Request */}
                {selectedRequest.briefingDetails && (
                  <div className="rounded-2xl border border-neutral-200 bg-amber-50/35 p-4">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                        Ideia e informações do cliente
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopyHeadline(selectedRequest.briefingDetails)}
                        className="text-[11px] font-bold text-amber-800 hover:underline inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar texto</span>
                      </button>
                    </div>
                    <p className="text-sm text-neutral-900 whitespace-pre-wrap leading-relaxed">
                      {selectedRequest.briefingDetails}
                    </p>
                  </div>
                )}

                {/* Legacy / optional extra fields (only shown when populated) */}
                {selectedRequest.headlineText && (
                  <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500">
                        Texto obrigatório na arte
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopyHeadline(selectedRequest.headlineText)}
                        className="text-[11px] font-bold text-neutral-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </button>
                    </div>
                    <p className="text-sm text-neutral-800 whitespace-pre-wrap leading-relaxed">
                      {selectedRequest.headlineText}
                    </p>
                  </div>
                )}

                {/* CTA + Caption ideas + Goal (if present) */}
                {(selectedRequest.cta || selectedRequest.captionIdeas) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedRequest.cta && (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Chamada para ação (CTA)
                        </p>
                        <p className="text-sm font-bold text-neutral-900 mt-1">
                          {selectedRequest.cta}
                        </p>
                      </div>
                    )}
                    {selectedRequest.captionIdeas && (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Ideias / pontos para legenda
                        </p>
                        <p className="text-xs text-neutral-800 mt-1 whitespace-pre-wrap leading-relaxed">
                          {selectedRequest.captionIdeas}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Reference Links */}
                {selectedRequest.referenceLinks.length > 0 && (
                  <div className="rounded-2xl border border-neutral-200 p-4">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 mb-2">
                      Links de referência ({selectedRequest.referenceLinks.length})
                    </p>
                    <div className="space-y-1.5">
                      {selectedRequest.referenceLinks.map((lnk, idx) => (
                        <a
                          key={idx}
                          href={lnk}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50/60 hover:bg-blue-50 border border-blue-200/70 text-xs font-semibold text-blue-700 transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{lnk}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Attached Images */}
                {selectedRequest.attachments.length > 0 && (
                  <div className="rounded-2xl border border-neutral-200 p-4">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 mb-2.5">
                      Imagens e prints anexados ({selectedRequest.attachments.length})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {selectedRequest.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="group relative rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 aspect-square"
                        >
                          <img
                            src={att.url}
                            alt={att.name || 'Referência'}
                            onClick={() => setZoomImage(att.url)}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                          <a
                            href={att.url}
                            download={att.name || 'referencia.png'}
                            className="absolute bottom-1.5 right-1.5 p-1.5 rounded-lg bg-black/75 text-white opacity-90 hover:bg-black transition"
                            title="Baixar imagem"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Agency Response (visible to client) + Internal Notes (admin only) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
                  <div className="rounded-2xl border border-blue-200/80 bg-blue-50/35 p-4 space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-blue-900">
                      <MessageSquareText className="w-3.5 h-3.5 text-blue-600" />
                      <span>Retorno para o cliente (visível no portal)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={agencyResponse}
                      onChange={(e) => setAgencyResponse(e.target.value)}
                      placeholder="Ex.: Briefing recebido! Vamos produzir e enviar para sua aprovação até quinta-feira."
                      className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-neutral-800">
                      <StickyNote className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Notas internas da equipe (só o ADM vê)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Ex.: Designer responsável, pasta no Drive, observações de produção..."
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-neutral-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={savingNotes || !hasUnsavedFeedback}
                    onClick={() => handleSaveFeedback(selectedRequest)}
                    className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-40"
                  >
                    {savingNotes ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Salvar retorno e notas</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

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
