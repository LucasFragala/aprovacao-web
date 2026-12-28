import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function writeSvg(uploadsDir, filename, svg) {
  const fullPath = path.join(uploadsDir, filename);
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, svg.trim(), 'utf8');
  }
  return `/uploads/${filename}`;
}

function makeArtSvg({ w = 1080, h = 1350, bg1, bg2, accent, ink, eyebrow, titleLines, subtitle, footer }) {
  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="90" y="${Math.round(h * 0.42) + idx * 96}" font-family="Georgia, serif" font-size="78" font-weight="600" fill="${
          idx === titleLines.length - 1 ? accent : ink
        }">${line}</text>`
    )
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="20%" r="60%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <rect x="44" y="44" width="${w - 88}" height="${h - 88}" rx="28" fill="none" stroke="${ink}" stroke-opacity="0.12" stroke-width="2"/>
  <circle cx="${w - 190}" cy="${Math.round(h * 0.24)}" r="150" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M0 ${Math.round(h * 0.78)} C ${Math.round(w * 0.35)} ${Math.round(h * 0.7)}, ${Math.round(w * 0.65)} ${Math.round(h * 0.88)}, ${w} ${Math.round(h * 0.74)}" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="3"/>
  <text x="90" y="130" font-family="Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="5" fill="${accent}">${eyebrow}</text>
  ${titleSvg}
  <text x="90" y="${Math.round(h * 0.42) + titleLines.length * 96 + 44}" font-family="Arial, sans-serif" font-size="30" fill="${ink}" fill-opacity="0.72">${subtitle}</text>
  <line x1="90" y1="${h - 150}" x2="${w - 90}" y2="${h - 150}" stroke="${ink}" stroke-opacity="0.15" stroke-width="2"/>
  <text x="90" y="${h - 94}" font-family="Arial, sans-serif" font-size="24" font-weight="600" letter-spacing="2" fill="${ink}" fill-opacity="0.65">${footer}</text>
</svg>`;
}

export function createDemoBrandIdentity({ avatarUrl, bannerUrl, feed1Url, feed2Url, car1Url }) {
  return {
    primaryColor: '#152840',
    surfaceColor: '#FAF9F6',
    accentColor: '#3282D8',
    darkBgColor: '#0E1C2F',
    agencyCredit: 'Apresentação de Identidade de Marca',
    kicker: 'Apresentação de Identidade Visual · Araraquara, SP',
    heroLogoUrl: avatarUrl,
    tagline: '“Cuidar da mente é o primeiro passo para viver melhor.”',
    coverSubtitle: 'Identidade Visual · Sistema Gráfico · Paleta · Tipografia · Presença Digital',
    coverPhotoUrl: bannerUrl,
    coverPhotoCaption: 'Clínica Adeifa · Psicologia e Bem-Estar · Araraquara - SP',
    conceptTitle: 'Calma Editorial & Autoridade Acolhedora',
    conceptSubtitle:
      'Uma identidade minimalista que traduz segurança emocional, escuta qualificada e elegância discreta em cada ponto de contato.',
    conceptStory:
      'A identidade de Alexsandra Clemente substitui o excesso de ruído visual por respiro, tipografia editorial de alto contraste e um azul assinatura sereno. O resultado comunica acolhimento humano com firmeza profissional — tanto no consultório quanto no Instagram.',
    pillars: [
      {
        id: 'p1',
        numeral: 'I',
        title: 'Acolhimento Seguro',
        description: 'Base porcelana quente que transmite calma, luz natural e espaço de escuta sem frieza clínica.',
      },
      {
        id: 'p2',
        numeral: 'II',
        title: 'Autoridade Serena',
        description: 'Azul-marinho profundo e linhas arquitetônicas finas que elevam o posicionamento profissional.',
      },
      {
        id: 'p3',
        numeral: 'III',
        title: 'Assinatura Memorável',
        description: 'O monograma Ψ+A e o azul #3282D8 criam unidade imediata entre feed, carrosséis, reels e papelaria.',
      },
    ],
    manifestoImageUrl: car1Url,
    manifestoQuote: '“Você não precisa passar por tudo isso sozinha. Estou aqui para caminhar com você.”',
    brandSystemTitle: 'Monograma & Aplicações Cromáticas',
    brandSystemSubtitle:
      'O símbolo Ψ+A une o ícone clássico da psicologia à inicial da marca, com versões previstas para fundos claros, escuros e assinatura.',
    logoVariants: [
      {
        id: 'lv1',
        name: 'Porcelana Quente',
        role: 'Principal · Feed & Papelaria',
        bgColor: '#FAF9F6',
        imageUrl: avatarUrl,
      },
      {
        id: 'lv2',
        name: 'Azul-Marinho Editorial',
        role: 'Posts Dark & Destaques',
        bgColor: '#152840',
        imageUrl: avatarUrl,
      },
      {
        id: 'lv3',
        name: 'Azul Assinatura',
        role: 'Selos, CTAs & Campanhas',
        bgColor: '#3282D8',
        imageUrl: avatarUrl,
      },
    ],
    paletteTitle: 'Cores de Calma, Confiança & Presença',
    paletteSubtitle:
      'Clique em qualquer swatch para copiar o código HEX oficial da marca.',
    swatches: [
      {
        id: 'sw1',
        name: 'Porcelana Quente',
        hex: '#FAF9F6',
        role: 'Fundo principal, leveza visual e respiro editorial',
        proportionPct: 48,
      },
      {
        id: 'sw2',
        name: 'Azul-Marinho Profundo',
        hex: '#152840',
        role: 'Leitura principal, títulos e contraste de autoridade',
        proportionPct: 28,
      },
      {
        id: 'sw3',
        name: 'Azul Assinatura',
        hex: '#3282D8',
        role: 'Monograma, ênfases em itálico, ícones e botões de agendamento',
        proportionPct: 16,
      },
      {
        id: 'sw4',
        name: 'Névoa Celeste',
        hex: '#E6F0FA',
        role: 'Arcos arquitetônicos e camadas sutis de fundo',
        proportionPct: 8,
      },
    ],
    typoTitle: 'Diálogo entre Poesia & Clareza',
    typoSubtitle:
      'A serifa editorial Cormorant Garamond traz sensibilidade artística, enquanto a Plus Jakarta Sans garante leitura impecável em telas móveis.',
    displayFontName: 'Cormorant Garamond',
    displayFontRole: 'Display, Manchetes & Assinatura',
    displayFontSample: 'Invista na sua saúde mental.',
    displayFontNotes:
      'Aplicada em títulos de impacto e frases emocionais, alternando peso Regular no marinho e SemiBold Italic no azul assinatura.',
    bodyFontName: 'Plus Jakarta Sans',
    bodyFontRole: 'Micro-títulos, Legendas & Contatos',
    bodyFontSample:
      'Atendimento presencial na Clínica Adeifa (Araraquara - SP) e online. Agende sua consulta pelo WhatsApp (16) 98815-4180.',
    bodyFontNotes:
      'Usada com tracking aberto em caixa alta para categorias/etiquetas e em pesos Medium/SemiBold para máxima legibilidade no celular.',
    galleryTitle: 'Aplicações da Identidade',
    gallerySubtitle:
      'Desdobramentos editoriais aplicados em peças reais da marca. Clique em qualquer arte para ampliar.',
    galleryItems: [
      {
        id: 'g1',
        title: 'Post Institucional · Porcelana Editorial',
        caption: 'Composição assimétrica com arco arquitetônico e bloco unificado de agendamento.',
        imageUrl: feed1Url,
      },
      {
        id: 'g2',
        title: 'Post Reflexivo · Saúde Emocional',
        caption: 'Tipografia centralizada com ênfase poética em azul assinatura.',
        imageUrl: feed2Url,
      },
      {
        id: 'g3',
        title: 'Variação Editorial Dark · Ritmo de Grade',
        caption: 'Inversão controlada da paleta para dar contraste ao grid do Instagram.',
        imageUrl: car1Url,
      },
    ],
    digitalTitle: 'Presença Digital & Mockup do Instagram ao Vivo',
    digitalSubtitle:
      'O pop-up abaixo sincroniza automaticamente com todas as publicações preenchidas na campanha do mês — clique para navegar pela grade, reels e stories.',
    closingQuote: '“Sua saúde mental importa.”',
    closingAddress: 'Av. Prof. Jorge Corrêa, 1691 · São Geraldo · Araraquara - SP',
    closingContact: 'WhatsApp (16) 98815-4180 · @alexsandraclemente.psi',
  };
}

export function createSeedDatabase(uploadsDir) {
  fs.mkdirSync(uploadsDir, { recursive: true });

  const bannerUrl = writeSvg(
    uploadsDir,
    'demo-banner.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="420" viewBox="0 0 1600 420">
      <defs>
        <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#152840"/>
          <stop offset="60%" stop-color="#1D3A5E"/>
          <stop offset="100%" stop-color="#3282D8"/>
        </linearGradient>
      </defs>
      <rect width="1600" height="420" fill="url(#b)"/>
      <circle cx="1320" cy="80" r="240" fill="#73B7FF" fill-opacity="0.14"/>
      <circle cx="240" cy="390" r="220" fill="#FAF9F6" fill-opacity="0.06"/>
      <path d="M0 300 C 420 220, 960 390, 1600 240" fill="none" stroke="#73B7FF" stroke-opacity="0.32" stroke-width="2"/>
      <text x="96" y="164" font-family="Arial, sans-serif" font-size="20" font-weight="700" letter-spacing="6" fill="#8DC6FF">CLÍNICA ADEIFA · PSICOLOGIA E BEM-ESTAR</text>
      <text x="96" y="252" font-family="Georgia, serif" font-size="84" font-weight="600" fill="#FAF9F6">Alexsandra Clemente</text>
      <text x="96" y="314" font-family="Arial, sans-serif" font-size="26" fill="#D5E5F6">Aprovação de Conteúdo · Instagram</text>
    </svg>`
  );

  const avatarUrl = writeSvg(
    uploadsDir,
    'demo-avatar.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
      <rect width="400" height="400" fill="#FAF9F6"/>
      <circle cx="200" cy="200" r="184" fill="#EBF3FC"/>
      <text x="200" y="222" text-anchor="middle" font-family="Georgia, serif" font-size="140" font-weight="600" fill="#3282D8">Ψ</text>
      <text x="200" y="294" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="5" fill="#152840">ALEXSANDRA</text>
    </svg>`
  );

  const feed1Url = writeSvg(
    uploadsDir,
    'demo-feed-1.svg',
    makeArtSvg({
      bg1: '#FAF9F6',
      bg2: '#EFECE5',
      accent: '#3282D8',
      ink: '#152840',
      eyebrow: 'PSICOTERAPIA · CLÍNICA ADEIFA',
      titleLines: ['Invista na sua', 'saúde mental.'],
      subtitle: 'Atendimento presencial e online · (16) 98815-4180',
      footer: 'ALEXSANDRA CLEMENTE · PSICÓLOGA',
    })
  );

  const feed2Url = writeSvg(
    uploadsDir,
    'demo-feed-2.svg',
    makeArtSvg({
      bg1: '#FAF9F6',
      bg2: '#E7EEF7',
      accent: '#3282D8',
      ink: '#152840',
      eyebrow: 'SAÚDE EMOCIONAL',
      titleLines: ['A ansiedade é um', 'turbilhão real', 'que afeta o corpo.'],
      subtitle: 'Você merece acolhimento e escuta qualificada.',
      footer: 'ALEXSANDRA CLEMENTE · PSICÓLOGA',
    })
  );

  const car1Url = writeSvg(
    uploadsDir,
    'demo-carousel-1.svg',
    makeArtSvg({
      bg1: '#172C47',
      bg2: '#0E1C2F',
      accent: '#73B7FF',
      ink: '#FAF9F6',
      eyebrow: 'CARROSSEL · 01 / 03',
      titleLines: ['Cuidar da mente', 'é o primeiro passo', 'para viver melhor.'],
      subtitle: 'Deslize para conhecer o processo terapêutico →',
      footer: 'CLÍNICA ADEIFA · ARARAQUARA',
    })
  );

  const car2Url = writeSvg(
    uploadsDir,
    'demo-carousel-2.svg',
    makeArtSvg({
      bg1: '#FAF9F6',
      bg2: '#EFECE5',
      accent: '#3282D8',
      ink: '#152840',
      eyebrow: 'CARROSSEL · 02 / 03',
      titleLines: ['Atendimento', 'psicológico para:'],
      subtitle: '01 Ansiedade · 02 Autoestima · 03 Relacionamentos',
      footer: 'ALEXSANDRA CLEMENTE · PSICÓLOGA',
    })
  );

  const car3Url = writeSvg(
    uploadsDir,
    'demo-carousel-3.svg',
    makeArtSvg({
      bg1: '#FAF9F6',
      bg2: '#E8F1FB',
      accent: '#3282D8',
      ink: '#152840',
      eyebrow: 'CARROSSEL · 03 / 03',
      titleLines: ['Estou aqui para', 'caminhar com você.'],
      subtitle: 'Agende seu horário pelo WhatsApp (16) 98815-4180',
      footer: 'CLÍNICA ADEIFA · PRESENCIAL E ONLINE',
    })
  );

  const reelsPosterUrl = writeSvg(
    uploadsDir,
    'demo-reels-cover.svg',
    makeArtSvg({
      w: 1080,
      h: 1920,
      bg1: '#152840',
      bg2: '#234C7C',
      accent: '#73B7FF',
      ink: '#FAF9F6',
      eyebrow: 'REELS · 3 SINAIS',
      titleLines: ['Quando a mente', 'pede pausa', 'em silêncio.'],
      subtitle: 'Suba um vídeo MP4 no ADM para testar o player real!',
      footer: 'ALEXSANDRA CLEMENTE · PSICÓLOGA',
    })
  );

  const story1Url = writeSvg(
    uploadsDir,
    'demo-story-1.svg',
    makeArtSvg({
      w: 1080,
      h: 1920,
      bg1: '#FAF9F6',
      bg2: '#E7EEF7',
      accent: '#3282D8',
      ink: '#152840',
      eyebrow: 'STORY · AGENDA ABERTA',
      titleLines: ['Horários', 'disponíveis', 'esta semana.'],
      subtitle: 'Clique no link da bio ou chame no WhatsApp.',
      footer: '(16) 98815-4180 · ARARAQUARA E ONLINE',
    })
  );

  const now = new Date().toISOString();
  const clientId = 'cli_demo_alexsandra';
  const campaignId = 'cmp_demo_dez2026';

  return {
    adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
    sessions: {},
    clients: [
      {
        id: clientId,
        name: 'Alexsandra Clemente · Psicóloga',
        slug: 'alexsandra-psicologa',
        token: 'demo2026token',
        instagramHandle: 'alexsandraclemente.psi',
        displayName: 'Alexsandra Clemente | Psicóloga',
        businessCategory: 'Saúde / Psicologia',
        bio: 'Psicoterapia Presencial e Online\nAcolhimento, escuta ativa e saúde emocional.\nAraraquara - SP · Clínica Adeifa',
        bioLink: 'wa.me/5516988154180',
        avatarUrl,
        bannerUrl,
        accentColor: '#3282D8',
        highlights: [
          { id: 'h1', label: 'Sobre mim', bgColor: '#E5EFFA' },
          { id: 'h2', label: 'Terapia', bgColor: '#152840' },
          { id: 'h3', label: 'Consultório', bgColor: '#3282D8' },
          { id: 'h4', label: 'Agendar', bgColor: '#DCE8F7' },
        ],
        brandIdentityEnabled: true,
        brandIdentity: createDemoBrandIdentity({
          avatarUrl,
          bannerUrl,
          feed1Url,
          feed2Url,
          car1Url,
        }),
        notes: 'Cliente demo inicial. Você pode editar ou cadastrar novos clientes livremente.',
        createdAt: now,
      },
    ],
    campaigns: [
      {
        id: campaignId,
        clientId,
        title: 'Dezembro 2026',
        subtitle: 'Aprovação do grid de dezembro',
        description:
          'Veja as publicações, carrosséis, reels e stories exatamente como vão aparecer no perfil e decida cada peça: Aprovar, Pedir ajustes (com texto e imagem de referência) ou Reprovar.',
        active: true,
        createdAt: now,
      },
    ],
    posts: [
      {
        id: 'post_demo_1',
        campaignId,
        clientId,
        format: 'feed',
        title: 'Invista na sua saúde mental',
        category: 'INSTITUCIONAL',
        caption:
          'Cuidar das suas emoções não é luxo — é o alicerce para viver com mais leveza, clareza e presença.\n\nAtendimento presencial na Clínica Adeifa (Araraquara) e online.\n\nAgende sua consulta pelo WhatsApp: (16) 98815-4180.',
        scheduledDate: '2026-12-10',
        scheduledTime: '18:00',
        status: 'approved',
        gridOrder: 1,
        media: [{ id: crypto.randomUUID(), url: feed1Url, kind: 'image', sortOrder: 0 }],
        comments: [
          {
            id: crypto.randomUUID(),
            postId: 'post_demo_1',
            authorName: 'Alexsandra',
            authorRole: 'client',
            action: 'approved',
            text: 'Adorei o visual minimalista e limpo! Pode agendar nessa data mesmo.',
            attachments: [],
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'post_demo_2',
        campaignId,
        clientId,
        format: 'carousel',
        title: 'Carrossel: Como funciona o atendimento',
        category: 'APRESENTAÇÃO',
        caption:
          'Deslize para conhecer como funciona o nosso espaço de acolhimento, escuta e transformação.\n\nVocê não precisa atravessar momentos difíceis sozinha.\n\nChame no link da bio ou pelo (16) 98815-4180.',
        scheduledDate: '2026-12-12',
        scheduledTime: '19:00',
        status: 'pending',
        gridOrder: 2,
        media: [
          { id: crypto.randomUUID(), url: car1Url, kind: 'image', sortOrder: 0 },
          { id: crypto.randomUUID(), url: car2Url, kind: 'image', sortOrder: 1 },
          { id: crypto.randomUUID(), url: car3Url, kind: 'image', sortOrder: 2 },
        ],
        comments: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'post_demo_3',
        campaignId,
        clientId,
        format: 'feed',
        title: 'Ansiedade: turbilhão emocional real',
        category: 'SAÚDE EMOCIONAL',
        caption:
          'A ansiedade não é frescura nem algo apenas imaginário. Ela se manifesta no corpo, no sono, na respiração e nos pensamentos.\n\nA psicoterapia oferece ferramentas reais para acolher e regular esse turbilhão.',
        scheduledDate: '2026-12-15',
        scheduledTime: '18:30',
        status: 'changes_requested',
        gridOrder: 3,
        media: [{ id: crypto.randomUUID(), url: feed2Url, kind: 'image', sortOrder: 0 }],
        comments: [
          {
            id: crypto.randomUUID(),
            postId: 'post_demo_3',
            authorName: 'Alexsandra',
            authorRole: 'client',
            action: 'changes_requested',
            text: 'A arte ficou linda! Só gostaria de acrescentar uma frase no final da legenda convidando para salvar o post.',
            attachments: [],
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'post_demo_4',
        campaignId,
        clientId,
        format: 'reels',
        title: 'Reels: 3 sinais de sobrecarga emocional',
        category: 'REELS EDUCATIVO',
        caption:
          'Às vezes o cansaço não passa dormindo porque é emocional.\n\nSalve este Reels e envie para alguém que precisa ouvir isso hoje.',
        scheduledDate: '2026-12-18',
        scheduledTime: '19:30',
        status: 'pending',
        gridOrder: 4,
        media: [{ id: crypto.randomUUID(), url: reelsPosterUrl, kind: 'image', sortOrder: 0 }],
        comments: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'post_demo_5',
        campaignId,
        clientId,
        format: 'story',
        title: 'Story: Agenda aberta da semana',
        category: 'CONVERSÃO',
        caption: 'Sequência de Stories com caixinha de perguntas e link direto para agendamento no WhatsApp.',
        scheduledDate: '2026-12-19',
        scheduledTime: '10:00',
        status: 'pending',
        gridOrder: 5,
        media: [{ id: crypto.randomUUID(), url: story1Url, kind: 'image', sortOrder: 0 }],
        comments: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}
