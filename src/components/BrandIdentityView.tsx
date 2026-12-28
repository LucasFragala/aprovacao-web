import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Expand,
  Instagram,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { BrandIdentityData, Campaign, ClientProfile, PostItem } from '../types';
import { createDefaultBrandIdentity } from '../lib/brandIdentityDefaults';
import { InstagramPhoneMockup } from './InstagramPhoneMockup';
import { StoryModalViewer } from './StoryModalViewer';

interface BrandIdentityViewProps {
  client: Omit<ClientProfile, 'notes'>;
  activeCampaign: Campaign | null;
  posts: PostItem[];
  onGoToApprovalPost: (postId?: string) => void;
}

function hexToRgbString(hex: string) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return '';
  return `RGB ${r} · ${g} · ${b}`;
}

function isLightHex(hex: string) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

export const BrandIdentityView: React.FC<BrandIdentityViewProps> = ({
  client,
  activeCampaign,
  posts,
  onGoToApprovalPost,
}) => {
  const brand: BrandIdentityData = useMemo(
    () => ({ ...createDefaultBrandIdentity(client), ...(client.brandIdentity || {}) }),
    [client]
  );

  const [scrollPct, setScrollPct] = useState(0);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [sampleWeight, setSampleWeight] = useState<number>(400);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [igPopupOpen, setIgPopupOpen] = useState(false);
  const [popupSelectedPostId, setPopupSelectedPostId] = useState<string | null>(null);
  const [storyModalId, setStoryModalId] = useState<string | null | undefined>(undefined);

  const stories = useMemo(() => posts.filter((p) => p.format === 'story'), [posts]);
  const feedPreviewPosts = useMemo(
    () => [...posts].sort((a, b) => a.gridOrder - b.gridOrder).filter((p) => p.format !== 'story').slice(0, 6),
    [posts]
  );

  // Combine gallery items + fallback to campaign media if gallery is empty
  const lightboxItems = useMemo(() => {
    const items: { url: string; title: string; caption: string }[] = [];
    for (const g of brand.galleryItems || []) {
      if (g.imageUrl) items.push({ url: g.imageUrl, title: g.title, caption: g.caption });
    }
    return items;
  }, [brand.galleryItems]);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const denom = Math.max(h.scrollHeight - h.clientHeight, 1);
      setScrollPct(Math.min(100, Math.max(0, (h.scrollTop / denom) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
        setIgPopupOpen(false);
      }
      if (lightboxIdx !== null && lightboxItems.length > 0) {
        if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? 0 : (i + 1) % lightboxItems.length));
        if (e.key === 'ArrowLeft')
          setLightboxIdx((i) => (i === null ? 0 : (i - 1 + lightboxItems.length) % lightboxItems.length));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, lightboxItems.length]);

  const copyHex = async (hexCode: string) => {
    try {
      await navigator.clipboard.writeText(hexCode);
    } catch {
      // ignore
    }
    setCopiedHex(hexCode);
    setTimeout(() => setCopiedHex((cur) => (cur === hexCode ? null : cur)), 1800);
  };

  const primary = brand.primaryColor || '#152840';
  const surface = brand.surfaceColor || '#FAF9F6';
  const accent = brand.accentColor || '#3282D8';
  const darkBg = brand.darkBgColor || '#0E1C2F';

  const totalProportion = Math.max(
    (brand.swatches || []).reduce((acc, s) => acc + (Number(s.proportionPct) || 0), 0),
    1
  );

  const selectedPopupPost = posts.find((p) => p.id === popupSelectedPostId) || null;

  return (
    <div style={{ backgroundColor: surface, color: primary }} className="min-h-screen relative">
      {/* Top Scroll Progress Bar */}
      <div
        className="fixed top-0 left-0 h-[3px] z-50 transition-all duration-75"
        style={{ width: `${scrollPct}%`, backgroundColor: accent }}
      />

      {/* Copy Toast */}
      {copiedHex && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-semibold tracking-wider shadow-xl flex items-center gap-2 text-white"
          style={{ backgroundColor: darkBg, border: `1px solid ${accent}` }}
        >
          <Check className="w-4 h-4" style={{ color: accent }} />
          <span>Cor {copiedHex} copiada!</span>
        </div>
      )}

      {/* Editorial Sub-Navigation */}
      <nav
        className="sticky top-[57px] z-30 backdrop-blur-md border-b"
        style={{
          backgroundColor: `${darkBg}EB`,
          borderColor: 'rgba(255,255,255,0.09)',
          color: surface,
        }}
      >
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-bold tracking-[0.18em] uppercase truncate">
              {client.name}
            </span>
            <span className="hidden sm:inline-block w-px h-4 bg-white/20" />
            <span className="hidden sm:inline-block text-[11px] tracking-[0.16em] uppercase text-white/65 truncate">
              {brand.agencyCredit || 'Brand Book'}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-5 text-[11px] font-semibold tracking-[0.14em] uppercase text-white/70">
            <a href="#id-conceito" className="hover:text-white transition">Conceito</a>
            <a href="#id-marca" className="hover:text-white transition">Marca</a>
            <a href="#id-paleta" className="hover:text-white transition">Paleta</a>
            <a href="#id-tipografia" className="hover:text-white transition">Tipografia</a>
            {lightboxItems.length > 0 && (
              <a href="#id-aplicacoes" className="hover:text-white transition">Aplicações</a>
            )}
            <a href="#id-digital" className="hover:text-white transition">Digital</a>
          </div>

          <button
            type="button"
            onClick={() => setIgPopupOpen(true)}
            className="px-3.5 py-1.5 rounded-full text-[11px] font-bold tracking-[0.12em] uppercase text-white inline-flex items-center gap-1.5 shadow-md hover:brightness-110 transition shrink-0"
            style={{ backgroundColor: accent }}
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>Mockup Instagram</span>
          </button>
        </div>
      </nav>

      {/* =====================================================================
          00 · CAPA EDITORIAL
         ===================================================================== */}
      <header className="relative overflow-hidden">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center relative z-10">
          <div
            className="rounded-[30px] px-6 sm:px-14 py-12 sm:py-16 shadow-[0_20px_50px_rgba(15,23,42,0.08)] border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.82)',
              borderColor: `${primary}18`,
            }}
          >
            <p
              className="text-[11px] font-bold tracking-[0.24em] uppercase mb-7"
              style={{ color: accent }}
            >
              {brand.kicker}
            </p>

            {brand.heroLogoUrl ? (
              <img
                src={brand.heroLogoUrl}
                alt={client.name}
                className="max-h-32 sm:max-h-40 w-auto mx-auto mb-7 rounded-2xl object-contain"
              />
            ) : (
              <h1
                className="text-4xl sm:text-6xl font-bold tracking-tight mb-6"
                style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif`, color: primary }}
              >
                {client.name}
              </h1>
            )}

            {brand.tagline && (
              <p
                className="text-xl sm:text-2xl italic max-w-2xl mx-auto leading-relaxed mb-7"
                style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif`, color: primary }}
              >
                {brand.tagline}
              </p>
            )}

            <div
              className="w-20 h-[3px] rounded-full mx-auto mb-6"
              style={{ backgroundColor: accent }}
            />

            <p className="text-[11px] font-semibold tracking-[0.22em] uppercase opacity-65">
              {brand.coverSubtitle}
            </p>
          </div>
        </div>

        {brand.coverPhotoUrl && (
          <div className="relative h-[280px] sm:h-[420px] w-full overflow-hidden" style={{ backgroundColor: darkBg }}>
            <img
              src={brand.coverPhotoUrl}
              alt={brand.coverPhotoCaption || client.name}
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 flex items-end"
              style={{
                background: `linear-gradient(to top, ${darkBg}E6 0%, ${darkBg}33 48%, transparent 100%)`,
              }}
            >
              <div className="max-w-[1260px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-wrap justify-between gap-2 text-white/90 text-[11px] font-semibold tracking-[0.18em] uppercase">
                <span>{brand.coverPhotoCaption || client.name}</span>
                <span>@{client.instagramHandle}</span>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* =====================================================================
          01 · CONCEITO & POSICIONAMENTO
         ===================================================================== */}
      <section id="id-conceito" className="py-20 sm:py-24">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
          <ChapterHeader
            num="01"
            tag="Conceito & Posicionamento"
            title={brand.conceptTitle}
            subtitle={brand.conceptSubtitle}
            primary={primary}
            accent={accent}
            displayFont={brand.displayFontName}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-10 items-stretch">
            <div className="flex flex-col justify-between gap-7">
              <p className="text-[15.5px] leading-[1.8] opacity-85 whitespace-pre-line">
                {brand.conceptStory}
              </p>

              <div className="space-y-3.5">
                {(brand.pillars || []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-5 p-5 rounded-2xl border transition hover:translate-x-1"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.68)',
                      borderColor: `${primary}1A`,
                    }}
                  >
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold shrink-0 text-white"
                      style={{
                        backgroundColor: primary,
                        fontFamily: `'${brand.displayFontName}', Georgia, serif`,
                      }}
                    >
                      {p.numeral}
                    </div>
                    <div>
                      <h3
                        className="text-lg font-bold"
                        style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
                      >
                        {p.title}
                      </h3>
                      <p className="text-sm opacity-75 mt-0.5 leading-relaxed">{p.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Manifesto Editorial Card */}
            <div
              className="relative rounded-3xl overflow-hidden min-h-[380px] flex items-end p-8 sm:p-10 shadow-lg"
              style={{ backgroundColor: primary }}
            >
              {brand.manifestoImageUrl && (
                <img
                  src={brand.manifestoImageUrl}
                  alt="Manifesto visual"
                  className="absolute inset-0 w-full h-full object-cover opacity-55"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top, ${primary}F5 0%, ${primary}99 45%, ${primary}22 100%)`,
                }}
              />
              <div className="relative z-10 text-white max-w-md">
                <div className="w-12 h-[2px] mb-5" style={{ backgroundColor: accent }} />
                <p
                  className="text-2xl sm:text-3xl italic leading-snug"
                  style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
                >
                  {brand.manifestoQuote || brand.tagline}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          02 · SISTEMA DE MARCA
         ===================================================================== */}
      {brand.logoVariants && brand.logoVariants.length > 0 && (
        <section
          id="id-marca"
          className="py-20 sm:py-24 text-white"
          style={{ backgroundColor: darkBg }}
        >
          <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
            <ChapterHeader
              num="02"
              tag="Sistema de Marca"
              title={brand.brandSystemTitle}
              subtitle={brand.brandSystemSubtitle}
              primary={primary}
              accent={accent}
              displayFont={brand.displayFontName}
              dark
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {brand.logoVariants.map((v) => {
                const lightCard = isLightHex(v.bgColor);
                return (
                  <div key={v.id} className="space-y-2.5">
                    <div
                      className="h-40 rounded-2xl flex items-center justify-center p-6 border transition hover:-translate-y-1"
                      style={{
                        backgroundColor: v.bgColor,
                        borderColor: lightCard ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)',
                      }}
                    >
                      {v.imageUrl ? (
                        <img
                          src={v.imageUrl}
                          alt={v.name}
                          className="max-h-24 w-auto object-contain rounded-lg"
                        />
                      ) : (
                        <span
                          className="text-2xl font-bold"
                          style={{
                            color: lightCard ? primary : '#FFFFFF',
                            fontFamily: `'${brand.displayFontName}', Georgia, serif`,
                          }}
                        >
                          {client.name}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-white">{v.name}</p>
                    <p className="text-xs text-white/60">{v.role}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          03 · PALETA CROMÁTICA INTERATIVA (COPIAR HEX)
         ===================================================================== */}
      {brand.swatches && brand.swatches.length > 0 && (
        <section id="id-paleta" className="py-20 sm:py-24">
          <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
            <ChapterHeader
              num="03"
              tag="Paleta Cromática"
              title={brand.paletteTitle}
              subtitle={brand.paletteSubtitle}
              primary={primary}
              accent={accent}
              displayFont={brand.displayFontName}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
              {brand.swatches.map((sw) => {
                const light = isLightHex(sw.hex);
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => copyHex(sw.hex)}
                    className="text-left bg-white rounded-2xl overflow-hidden border shadow-xs hover:-translate-y-1 hover:shadow-md transition group"
                    style={{ borderColor: `${primary}18` }}
                  >
                    <div
                      className="h-36 p-4 flex flex-col justify-between"
                      style={{
                        backgroundColor: sw.hex,
                        color: light ? primary : '#FFFFFF',
                        borderBottom: light ? `1px solid ${primary}14` : undefined,
                      }}
                    >
                      <span
                        className="self-end px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
                        style={{
                          backgroundColor: light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.18)',
                        }}
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </span>
                      <span className="text-base font-bold tracking-wider uppercase">{sw.hex}</span>
                    </div>
                    <div className="p-4">
                      <h4
                        className="text-lg font-bold"
                        style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
                      >
                        {sw.name}
                      </h4>
                      <p className="text-[11px] opacity-60 font-medium mt-0.5">
                        {hexToRgbString(sw.hex)}
                      </p>
                      <p className="text-xs opacity-80 mt-2 leading-relaxed">{sw.role}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Proportion Bar */}
            <div>
              <p className="text-[11px] font-bold tracking-[0.18em] uppercase opacity-60 mb-3">
                Proporção Recomendada de Aplicação
              </p>
              <div className="flex gap-1.5 h-7 mb-3">
                {brand.swatches.map((sw) => (
                  <span
                    key={sw.id}
                    style={{
                      width: `${Math.max(((Number(sw.proportionPct) || 10) / totalProportion) * 100, 5)}%`,
                      backgroundColor: sw.hex,
                      border: isLightHex(sw.hex) ? `1px solid ${primary}28` : undefined,
                    }}
                    className="rounded-md block h-full"
                    title={`${sw.name}: ${sw.proportionPct}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium opacity-80">
                {brand.swatches.map((sw) => (
                  <span key={sw.id}>
                    <strong>{sw.proportionPct}%</strong> {sw.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          04 · TIPOGRAFIA OFICIAL (INTERATIVA)
         ===================================================================== */}
      <section
        id="id-tipografia"
        className="py-20 sm:py-24 text-white"
        style={{ backgroundColor: primary }}
      >
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
          <ChapterHeader
            num="04"
            tag="Tipografia Oficial"
            title={brand.typoTitle}
            subtitle={brand.typoSubtitle}
            primary={primary}
            accent={accent}
            displayFont={brand.displayFontName}
            dark
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
            {/* Display Font Card */}
            <div
              className="rounded-3xl p-8 sm:p-10 border flex flex-col gap-5"
              style={{
                backgroundColor: darkBg,
                borderColor: 'rgba(255,255,255,0.12)',
              }}
            >
              <span
                className="self-start px-3.5 py-1 rounded-full text-[11px] font-bold tracking-[0.15em] uppercase text-white"
                style={{ backgroundColor: accent }}
              >
                {brand.displayFontRole || 'Display & Títulos'}
              </span>
              <h3
                className="text-3xl sm:text-4xl font-bold"
                style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
              >
                {brand.displayFontName}
              </h3>
              <div className="rounded-2xl p-6 bg-white/5 border border-white/10">
                <p
                  className="text-3xl sm:text-4xl italic leading-snug"
                  style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
                >
                  {brand.displayFontSample}
                </p>
              </div>
              <p className="text-sm text-white/75 leading-relaxed">{brand.displayFontNotes}</p>
            </div>

            {/* Body Font Card with Interactive Weight Switcher */}
            <div
              className="rounded-3xl p-8 sm:p-10 flex flex-col gap-5"
              style={{ backgroundColor: surface, color: primary }}
            >
              <span
                className="self-start px-3.5 py-1 rounded-full text-[11px] font-bold tracking-[0.15em] uppercase text-white"
                style={{ backgroundColor: primary }}
              >
                {brand.bodyFontRole || 'Corpo & Digital'}
              </span>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-3xl sm:text-4xl font-bold">{brand.bodyFontName}</h3>
                <span className="text-xl font-semibold" style={{ color: accent }}>
                  Aa Bb Cc 0123
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { w: 400, label: 'Regular' },
                  { w: 500, label: 'Medium' },
                  { w: 600, label: 'SemiBold' },
                  { w: 700, label: 'Bold' },
                ].map((opt) => (
                  <button
                    key={opt.w}
                    type="button"
                    onClick={() => setSampleWeight(opt.w)}
                    style={{
                      fontWeight: opt.w,
                      backgroundColor: sampleWeight === opt.w ? primary : 'rgba(255,255,255,0.8)',
                      color: sampleWeight === opt.w ? '#FFFFFF' : primary,
                      borderColor: `${primary}25`,
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs border transition"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div
                className="rounded-2xl p-5 bg-white border"
                style={{ borderColor: `${primary}1A` }}
              >
                <p
                  className="text-base leading-relaxed transition-all"
                  style={{ fontWeight: sampleWeight }}
                >
                  {brand.bodyFontSample}
                </p>
              </div>
              <p className="text-sm opacity-75 leading-relaxed">{brand.bodyFontNotes}</p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          05 · APLICAÇÕES & MOCKUPS (GALERIA LIGHTBOX)
         ===================================================================== */}
      {lightboxItems.length > 0 && (
        <section
          id="id-aplicacoes"
          className="py-20 sm:py-24 text-white"
          style={{ backgroundColor: darkBg }}
        >
          <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
            <ChapterHeader
              num="05"
              tag="Aplicações & Mockups"
              title={brand.galleryTitle}
              subtitle={brand.gallerySubtitle}
              primary={primary}
              accent={accent}
              displayFont={brand.displayFontName}
              dark
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {lightboxItems.map((item, idx) => (
                <button
                  key={`${item.url}-${idx}`}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="text-left rounded-2xl p-3.5 border border-white/12 bg-white/[0.04] hover:border-white/30 hover:-translate-y-1 transition group flex flex-col gap-3"
                >
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-black/40 w-full">
                    <img
                      src={item.url}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-semibold inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      <Expand className="w-3 h-3" />
                      <span>Ampliar</span>
                    </span>
                  </div>
                  <div className="px-1">
                    <h4 className="text-xs font-bold tracking-[0.14em] uppercase text-white">
                      {item.title}
                    </h4>
                    {item.caption && (
                      <p className="text-xs text-white/65 mt-1 leading-relaxed">{item.caption}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          06 · PRESENÇA DIGITAL + POP-UP LIVE DO MOCKUP DO INSTAGRAM
         ===================================================================== */}
      <section id="id-digital" className="py-20 sm:py-24">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <ChapterHeader
                num={lightboxItems.length > 0 ? '06' : '05'}
                tag="Presença Digital ao Vivo"
                title={brand.digitalTitle}
                subtitle={brand.digitalSubtitle}
                primary={primary}
                accent={accent}
                displayFont={brand.displayFontName}
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => setIgPopupOpen(true)}
              className="self-start lg:self-auto px-6 py-3.5 rounded-2xl text-white text-sm font-bold inline-flex items-center gap-2.5 shadow-lg hover:brightness-110 transition shrink-0"
              style={{ backgroundColor: accent }}
            >
              <Smartphone className="w-5 h-5" />
              <span>Abrir Mockup do Instagram ({posts.length} peças)</span>
            </button>
          </div>

          {/* Live Sync Banner Card + Preview of Current Month's Posts */}
          <div
            className="rounded-3xl p-6 sm:p-8 border shadow-sm"
            style={{ backgroundColor: 'rgba(255,255,255,0.85)', borderColor: `${primary}1A` }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2.5 h-2.5 rounded-full animate-pulse"
                  style={{ backgroundColor: '#10B981' }}
                />
                <span className="text-xs font-bold uppercase tracking-[0.15em]">
                  Sincronizado com o mês ativo:{' '}
                  <strong style={{ color: accent }}>
                    {activeCampaign?.title || 'Planejamento atual'}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => onGoToApprovalPost()}
                className="text-xs font-bold inline-flex items-center gap-1 hover:underline"
                style={{ color: accent }}
              >
                <span>Ir para aprovação das peças</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {feedPreviewPosts.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {feedPreviewPosts.map((p) => {
                  const first = p.media[0];
                  const imgSrc = first?.posterUrl || (first?.kind === 'image' ? first.url : '');
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPopupSelectedPostId(p.id);
                        setIgPopupOpen(true);
                      }}
                      className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200 group hover:-translate-y-1 transition shadow-xs"
                    >
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={p.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : first?.kind === 'video' ? (
                        <video
                          src={first.url}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-3.5 text-left opacity-0 group-hover:opacity-100 transition">
                        <p className="text-white text-xs font-semibold truncate">{p.title}</p>
                        <p className="text-white/75 text-[10px]">Ver no mockup do Instagram →</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-sm opacity-65">
                Clique em <strong>Abrir Mockup do Instagram</strong> para visualizar o perfil configurado.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          07 · FECHAMENTO INSTITUCIONAL
         ===================================================================== */}
      <footer className="py-20 text-center text-white" style={{ backgroundColor: primary }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          {brand.heroLogoUrl && (
            <img
              src={brand.heroLogoUrl}
              alt={client.name}
              className="max-h-24 w-auto mx-auto mb-6 rounded-xl bg-white/95 p-2.5 object-contain"
            />
          )}
          <p
            className="text-2xl sm:text-3xl italic mb-6"
            style={{ fontFamily: `'${brand.displayFontName}', Georgia, serif` }}
          >
            {brand.closingQuote}
          </p>
          <div className="w-16 h-[3px] rounded-full mx-auto mb-6" style={{ backgroundColor: accent }} />
          {brand.closingAddress && (
            <p className="text-xs tracking-[0.16em] uppercase text-white/70 mb-2">
              {brand.closingAddress}
            </p>
          )}
          {brand.closingContact && (
            <p className="text-sm font-medium text-white/90">{brand.closingContact}</p>
          )}
        </div>
      </footer>

      <div
        className="py-5 px-6 text-white/65 text-[11px] tracking-[0.16em] uppercase"
        style={{ backgroundColor: darkBg }}
      >
        <div className="max-w-[1260px] mx-auto flex flex-wrap justify-between items-center gap-2">
          <span>{client.name} · Identidade Visual</span>
          <strong className="text-white">{brand.agencyCredit || 'Brand Book Digital'}</strong>
        </div>
      </div>

      {/* Floating Persistent Instagram Mockup Trigger Button */}
      <button
        type="button"
        onClick={() => setIgPopupOpen(true)}
        className="fixed bottom-6 right-6 z-40 px-4 py-3 rounded-full text-white text-xs font-bold shadow-[0_14px_34px_rgba(0,0,0,0.32)] inline-flex items-center gap-2 hover:scale-[1.03] transition"
        style={{ backgroundColor: accent }}
        title="Abrir prévia ao vivo do Instagram"
      >
        <Sparkles className="w-4 h-4" />
        <span>Ver Instagram ao Vivo</span>
      </button>

      {/* =====================================================================
          POP-UP MODAL: LIVE INSTAGRAM MOCKUP (SYNCED WITH ACTIVE MONTH!)
         ===================================================================== */}
      {igPopupOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIgPopupOpen(false)}
        >
          <div
            className="bg-[#F7F7F9] rounded-3xl border border-neutral-200 max-w-4xl w-full p-6 sm:p-8 shadow-2xl relative my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIgPopupOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white border border-neutral-200 text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-[356px_1fr] gap-8 items-center">
              <div className="flex justify-center">
                <InstagramPhoneMockup
                  client={client}
                  posts={posts}
                  selectedPostId={popupSelectedPostId}
                  onSelectPost={(pid) => setPopupSelectedPostId(pid)}
                  onOpenStories={(storyId) => setStoryModalId(storyId || stories[0]?.id || null)}
                />
              </div>

              <div className="space-y-4">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: accent }}
                >
                  <Instagram className="w-3.5 h-3.5" />
                  <span>Mockup Atualizado em Tempo Real</span>
                </span>

                <h3 className="text-2xl font-extrabold text-neutral-950 leading-tight">
                  @{client.instagramHandle}
                </h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Esta prévia reflete automaticamente todas as publicações cadastradas na campanha{' '}
                  <strong>{activeCampaign?.title || 'atual'}</strong> ({posts.length}{' '}
                  {posts.length === 1 ? 'peça' : 'peças'}). Clique em qualquer miniatura no celular para inspecionar ou ir direto para a aprovação.
                </p>

                {selectedPopupPost && (
                  <div className="bg-white rounded-2xl border border-neutral-200 p-4 space-y-2 shadow-2xs">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Peça selecionada no mockup
                    </p>
                    <p className="text-base font-bold text-neutral-950">{selectedPopupPost.title}</p>
                    {selectedPopupPost.caption && (
                      <p className="text-xs text-neutral-600 line-clamp-3 whitespace-pre-line">
                        {selectedPopupPost.caption}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIgPopupOpen(false);
                        onGoToApprovalPost(selectedPopupPost.id);
                      }}
                      className="mt-2 px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 transition"
                      style={{ backgroundColor: primary }}
                    >
                      <span>Aprovar ou comentar esta peça</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIgPopupOpen(false);
                      onGoToApprovalPost();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-2 transition"
                  >
                    <span>Abrir aba Aprovação do Mês</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIgPopupOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-neutral-700 text-xs font-semibold hover:bg-neutral-50"
                  >
                    Continuar vendo a Identidade
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stories Modal triggered from inside the Popup Phone */}
      {storyModalId !== undefined && stories.length > 0 && (
        <StoryModalViewer
          client={client}
          stories={stories}
          initialStoryId={storyModalId}
          onClose={() => setStoryModalId(undefined)}
          onFocusPost={(pid) => {
            setIgPopupOpen(false);
            onGoToApprovalPost(pid);
          }}
        />
      )}

      {/* Fullscreen Lightbox for Applications Gallery */}
      {lightboxIdx !== null && lightboxItems[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex items-center justify-center p-6"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            className="fixed top-5 right-5 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          {lightboxItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + lightboxItems.length) % lightboxItems.length);
                }}
                className="fixed left-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % lightboxItems.length);
                }}
                className="fixed right-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div
            className="max-w-5xl max-h-[88vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxItems[lightboxIdx].url}
              alt={lightboxItems[lightboxIdx].title}
              className="max-h-[76vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
            />
            <div className="text-center text-white">
              <p className="text-sm font-bold tracking-wider uppercase">
                {lightboxItems[lightboxIdx].title}
              </p>
              {lightboxItems[lightboxIdx].caption && (
                <p className="text-xs text-white/75 mt-1">{lightboxItems[lightboxIdx].caption}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ChapterHeader: React.FC<{
  num: string;
  tag: string;
  title: string;
  subtitle: string;
  primary: string;
  accent: string;
  displayFont: string;
  dark?: boolean;
  compact?: boolean;
}> = ({ num, tag, title, subtitle, primary, accent, displayFont, dark, compact }) => (
  <div className={compact ? 'max-w-2xl' : 'max-w-3xl mb-12'}>
    <div className="flex items-center gap-3.5 mb-4">
      <span
        className="px-3.5 py-1 rounded-full text-xs font-bold tracking-widest text-white"
        style={{ backgroundColor: dark ? accent : primary }}
      >
        {num}
      </span>
      <span
        className="text-xs font-bold tracking-[0.2em] uppercase"
        style={{ color: dark ? 'rgba(255,255,255,0.72)' : accent }}
      >
        {tag}
      </span>
      <span
        className="w-16 h-[1.5px]"
        style={{ backgroundColor: dark ? 'rgba(255,255,255,0.22)' : `${primary}28` }}
      />
    </div>
    <h2
      className="text-3xl sm:text-5xl font-bold leading-tight mb-3"
      style={{ fontFamily: `'${displayFont}', Georgia, serif` }}
    >
      {title}
    </h2>
    {subtitle && (
      <p
        className="text-base leading-relaxed"
        style={{ color: dark ? 'rgba(255,255,255,0.75)' : `${primary}B3` }}
      >
        {subtitle}
      </p>
    )}
  </div>
);
