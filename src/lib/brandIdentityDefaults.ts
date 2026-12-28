import type { BrandIdentityData, ClientProfile } from '../types';

export function createDefaultBrandIdentity(
  client?: Partial<ClientProfile>
): BrandIdentityData {
  const brandName = client?.name || 'Sua Marca';
  const primary = client?.accentColor && client.accentColor !== '#3282D8' ? client.accentColor : '#152840';
  const accent = client?.accentColor || '#3282D8';

  return {
    primaryColor: primary,
    surfaceColor: '#FAF9F6',
    accentColor: accent,
    darkBgColor: '#0E1C2F',
    agencyCredit: 'Apresentação de Identidade de Marca',

    kicker: `Apresentação de Identidade Visual · ${brandName}`,
    heroLogoUrl: client?.avatarUrl || '',
    tagline: '“Uma identidade pensada para posicionar a marca com clareza, elegância e consistência.”',
    coverSubtitle: 'Identidade Visual · Sistema Gráfico · Paleta · Tipografia · Presença Digital',
    coverPhotoUrl: client?.bannerUrl || '',
    coverPhotoCaption: `${brandName} · Universo de Marca`,

    conceptTitle: 'Essência & Posicionamento',
    conceptSubtitle:
      'Cada decisão visual traduz o propósito da marca, equilibrando autoridade, acolhimento e reconhecimento imediato.',
    conceptStory:
      'Esta identidade foi construída para transmitir profissionalismo e sensibilidade em todos os pontos de contato — do ambiente físico ao feed do Instagram. Menos ruído visual, mais respiro, tipografia refinada e uma assinatura cromática memorável.',
    pillars: [
      {
        id: 'p1',
        numeral: 'I',
        title: 'Clareza & Autoridade',
        description: 'Comunicação direta, hierarquia limpa e presença segura que inspira confiança imediata.',
      },
      {
        id: 'p2',
        numeral: 'II',
        title: 'Acolhimento Humano',
        description: 'Tons equilibrados e composição respirável que criam proximidade sem perder sofisticação.',
      },
      {
        id: 'p3',
        numeral: 'III',
        title: 'Consistência Editorial',
        description: 'Sistema modular replicável para feed, carrosséis, reels, stories e materiais impressos.',
      },
    ],
    manifestoImageUrl: client?.bannerUrl || '',
    manifestoQuote: '“Minimalismo com alma, autoridade com acolhimento.”',

    brandSystemTitle: 'Marca & Aplicações Cromáticas',
    brandSystemSubtitle:
      'Versões oficiais previstas para manter legibilidade e impacto em fundos claros, escuros e fotográficos.',
    logoVariants: [
      {
        id: 'lv1',
        name: 'Fundo Claro Editorial',
        role: 'Principal · Papelaria e Feed',
        bgColor: '#FAF9F6',
        imageUrl: client?.avatarUrl || '',
      },
      {
        id: 'lv2',
        name: 'Fundo Escuro Profundo',
        role: 'Versão Institucional & Destaque',
        bgColor: '#152840',
        imageUrl: client?.avatarUrl || '',
      },
      {
        id: 'lv3',
        name: 'Cor Assinatura',
        role: 'Campanhas & Acentos Visuais',
        bgColor: accent,
        imageUrl: client?.avatarUrl || '',
      },
    ],

    paletteTitle: 'Sistema Cromático Oficial',
    paletteSubtitle:
      'Uma paleta equilibrada que une sofisticação, leitura confortável e identidade reconhecível. Clique em qualquer cor para copiar o código HEX.',
    swatches: [
      {
        id: 'sw1',
        name: 'Base Editorial',
        hex: '#FAF9F6',
        role: 'Fundo principal, respiro visual e sofisticação limpa',
        proportionPct: 48,
      },
      {
        id: 'sw2',
        name: 'Azul-Marinho Profundo',
        hex: '#152840',
        role: 'Títulos, leitura principal e fundos editoriais escuros',
        proportionPct: 28,
      },
      {
        id: 'sw3',
        name: 'Azul Assinatura',
        hex: accent,
        role: 'Destaques tipográficos, ícones, selos e CTAs',
        proportionPct: 16,
      },
      {
        id: 'sw4',
        name: 'Névoa Suave',
        hex: '#E6F0FA',
        role: 'Arcos arquitetônicos, cards sutis e apoio tonal',
        proportionPct: 8,
      },
    ],

    typoTitle: 'Hierarquia Tipográfica',
    typoSubtitle:
      'O diálogo entre a serifa editorial expressiva e a sans-serif geométrica garante personalidade e leitura perfeita em telas móveis.',
    displayFontName: 'Cormorant Garamond',
    displayFontRole: 'Display, Manchetes & Frases de Destaque',
    displayFontSample: 'Invista na sua saúde mental.',
    displayFontNotes:
      'Utilizada em títulos principais, citações e assinatura nominal. O uso do itálico na cor de destaque cria ritmo editorial elegante.',
    bodyFontName: 'Plus Jakarta Sans',
    bodyFontRole: 'Subtítulos, Corpo de Texto & Interface',
    bodyFontSample:
      'Comunicação clara, leve e altamente legível para descrições, datas, botões de contato e endereços.',
    bodyFontNotes:
      'Aplicada em etiquetas em caixa alta com espaçamento aberto e textos informativos de leitura rápida no celular.',

    galleryTitle: 'Aplicações & Universo Visual',
    gallerySubtitle:
      'Exemplos de como a marca ganha vida em peças digitais, papelaria e materiais de apoio. Clique em qualquer imagem para ampliar.',
    galleryItems: [],

    digitalTitle: 'Presença Digital & Instagram ao Vivo',
    digitalSubtitle:
      'Veja em tempo real como esta identidade visual está sendo aplicada no planejamento do Instagram deste mês — clique no botão abaixo para abrir o mockup interativo atualizado.',

    closingQuote: '“Consistência constrói marcas memoráveis.”',
    closingAddress: client?.bio?.split('\n').slice(-1)[0] || '',
    closingContact: client?.bioLink || `@${client?.instagramHandle || ''}`,
  };
}
