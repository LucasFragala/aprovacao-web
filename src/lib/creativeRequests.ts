import type {
  CreativeRequest,
  CreativeRequestFormat,
  CreativeRequestGoal,
  CreativeRequestPriority,
  CreativeRequestStatus,
} from '../types';

export const REQUEST_FORMAT_META: Record<
  CreativeRequestFormat,
  { label: string; shortLabel: string; description: string; unitLabel: string }
> = {
  feed: {
    label: 'Post Feed',
    shortLabel: 'Feed',
    description: 'Arte única vertical (4:5) ou quadrada',
    unitLabel: 'arte(s)',
  },
  carousel: {
    label: 'Carrossel',
    shortLabel: 'Carrossel',
    description: 'Sequência de slides para aprofundar o tema',
    unitLabel: 'slide(s)',
  },
  reels: {
    label: 'Reels / Vídeo',
    shortLabel: 'Reels',
    description: 'Edição, roteiro visual ou capa de vídeo',
    unitLabel: 'vídeo(s)',
  },
  story: {
    label: 'Stories 9:16',
    shortLabel: 'Stories',
    description: 'Telas verticais para avisos, bastidores e links',
    unitLabel: 'tela(s)',
  },
  combo: {
    label: 'Combo / Campanha',
    shortLabel: 'Combo',
    description: 'Pacote com Feed + Stories ou vários formatos',
    unitLabel: 'peça(s)',
  },
  other: {
    label: 'Outro formato',
    shortLabel: 'Outro',
    description: 'Banner, capa, cartão, impresso ou peça avulsa',
    unitLabel: 'peça(s)',
  },
};

export const REQUEST_GOAL_META: Record<
  CreativeRequestGoal,
  { label: string; hint: string }
> = {
  vender: { label: 'Vender / Promoção', hint: 'Oferta, produto, desconto ou condição especial' },
  divulgar_evento: { label: 'Divulgar Evento / Data', hint: 'Lançamento, agenda, feriado ou evento' },
  educar_autoridade: { label: 'Educar / Autoridade', hint: 'Dicas, conteúdo técnico ou bastidores' },
  engajar: { label: 'Engajar / Comunidade', hint: 'Perguntas, enquetes, depoimentos ou interação' },
  institucional: { label: 'Institucional / Marca', hint: 'Apresentação da empresa, equipe ou valores' },
  outro: { label: 'Outro objetivo', hint: 'Descreva nos detalhes do briefing' },
};

export const REQUEST_PRIORITY_META: Record<
  CreativeRequestPriority,
  { label: string; description: string; badgeCls: string; activeCls: string }
> = {
  normal: {
    label: 'Normal',
    description: 'Prazo padrão do calendário',
    badgeCls: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    activeCls: 'bg-neutral-900 text-white border-neutral-900',
  },
  alta: {
    label: 'Alta',
    description: 'Prioridade nesta semana',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    activeCls: 'bg-amber-600 text-white border-amber-600',
  },
  urgente: {
    label: 'Urgente',
    description: 'Ação rápida / data próxima',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
    activeCls: 'bg-rose-600 text-white border-rose-600',
  },
};

export const REQUEST_STATUS_META: Record<
  CreativeRequestStatus,
  { label: string; clientLabel: string; badgeCls: string; dotCls: string }
> = {
  new: {
    label: 'Nova',
    clientLabel: 'Recebida · Aguardando equipe',
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
    dotCls: 'bg-blue-500',
  },
  in_review: {
    label: 'Em análise',
    clientLabel: 'Em análise pela agência',
    badgeCls: 'bg-violet-50 text-violet-700 border-violet-200',
    dotCls: 'bg-violet-500',
  },
  in_production: {
    label: 'Em produção',
    clientLabel: 'Em produção',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    dotCls: 'bg-amber-500',
  },
  delivered: {
    label: 'Entregue',
    clientLabel: 'Enviado para aprovação',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotCls: 'bg-emerald-500',
  },
  archived: {
    label: 'Arquivada',
    clientLabel: 'Concluída',
    badgeCls: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    dotCls: 'bg-neutral-400',
  },
};

export const CTA_SUGGESTIONS = [
  'Chame no WhatsApp',
  'Clique no link da bio',
  'Agende seu horário',
  'Envie uma mensagem no Direct',
  'Garanta sua vaga',
  'Saiba mais nos comentários',
];

export function formatDatePtBr(dateStr?: string): string {
  if (!dateStr) return 'Sem data definida';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimePtBr(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function buildBriefingCopyText(req: CreativeRequest, clientName?: string): string {
  const lines: string[] = [
    `SOLICITAÇÃO DE CRIATIVO — ${req.title.toUpperCase()}`,
    clientName ? `Cliente: ${clientName}` : '',
    `Solicitante: ${req.requesterName}`,
    `Formato: ${REQUEST_FORMAT_META[req.format]?.label || req.format}${req.quantity > 1 ? ` (${req.quantity} ${REQUEST_FORMAT_META[req.format]?.unitLabel || 'peça(s)'})` : ''}`,
    req.priority !== 'normal' ? `Prioridade: ${REQUEST_PRIORITY_META[req.priority]?.label || req.priority}` : '',
    req.desiredDate ? `Data ideal: ${formatDatePtBr(req.desiredDate)}` : '',
  ].filter(Boolean);

  if (req.briefingDetails) {
    lines.push('', 'IDEIA / INFORMAÇÕES DO CLIENTE:', req.briefingDetails);
  }
  if (req.headlineText) {
    lines.push('', 'TEXTO OBRIGATÓRIO NA ARTE:', req.headlineText);
  }
  if (req.cta) {
    lines.push('', `CTA: ${req.cta}`);
  }
  if (req.captionIdeas) {
    lines.push('', 'OBSERVAÇÕES PARA LEGENDA:', req.captionIdeas);
  }
  if (req.referenceLinks.length > 0) {
    lines.push('', 'LINKS DE REFERÊNCIA:', ...req.referenceLinks.map((l) => `- ${l}`));
  }
  if (req.attachments.length > 0) {
    lines.push('', `IMAGENS ANEXADAS: ${req.attachments.length} arquivo(s) no portal`);
  }
  return lines.join('\n');
}
