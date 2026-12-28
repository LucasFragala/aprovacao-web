import React, { useState } from 'react';
import {
  BookOpen,
  Image as ImageIcon,
  Loader2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { BrandIdentityData, ClientProfile } from '../types';
import { createDefaultBrandIdentity } from '../lib/brandIdentityDefaults';
import { updateClient, uploadFile } from '../lib/api';

interface BrandIdentityEditorModalProps {
  client: ClientProfile;
  onClose: () => void;
  onSaved: (updated: ClientProfile) => void;
}

type EditorTab = 'cover' | 'concept' | 'brand_palette' | 'typo_gallery';

export const BrandIdentityEditorModal: React.FC<BrandIdentityEditorModalProps> = ({
  client,
  onClose,
  onSaved,
}) => {
  const [enabled, setEnabled] = useState<boolean>(Boolean(client.brandIdentityEnabled));
  const [data, setData] = useState<BrandIdentityData>(() =>
    client.brandIdentity
      ? { ...createDefaultBrandIdentity(client), ...client.brandIdentity }
      : createDefaultBrandIdentity(client)
  );
  const [tab, setTab] = useState<EditorTab>('cover');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = <K extends keyof BrandIdentityData>(key: K, value: BrandIdentityData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const handleUpload = async (key: string, file: File, onUrl: (url: string) => void) => {
    setUploadingKey(key);
    setError(null);
    try {
      const res = await uploadFile(file);
      onUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no upload da imagem.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await updateClient(client.id, {
        brandIdentityEnabled: enabled,
        brandIdentity: data,
      });
      onSaved(res.client);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar Identidade Visual.');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: EditorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'cover', label: 'Tema & Capa', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'concept', label: 'Conceito & Pilares', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'brand_palette', label: 'Logos & Paleta', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'typo_gallery', label: 'Tipografia & Mockups', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-4xl shadow-2xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-lg font-extrabold text-neutral-950">
              Identidade Visual (Brand Book) · {client.name}
            </h3>
            <p className="text-xs text-neutral-500">
              Configure a apresentação de marca que o cliente verá na aba Identidade Visual (com pop-up do Instagram ao vivo).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-neutral-200 bg-neutral-50 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-neutral-300 text-blue-600"
              />
              <span className="text-xs font-bold text-neutral-800">
                {enabled ? 'Ativa para o cliente' : 'Desativada para o cliente'}
              </span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-neutral-50/50">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-t-xl text-xs font-bold inline-flex items-center gap-1.5 border-b-2 transition ${
                  tab === t.id
                    ? 'border-neutral-950 text-neutral-950 bg-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setData(createDefaultBrandIdentity(client))}
            className="text-[11px] font-semibold text-blue-600 hover:underline pb-2"
          >
            Restaurar modelo editorial padrão
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: TEMA & CAPA */}
          {tab === 'cover' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
                  Cores do Tema do Site (Brand Book)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'primaryColor' as const, label: 'Cor Principal (Títulos)' },
                    { key: 'surfaceColor' as const, label: 'Fundo Claro (Base)' },
                    { key: 'accentColor' as const, label: 'Cor Destaque (CTA)' },
                    { key: 'darkBgColor' as const, label: 'Fundo Escuro (Seções)' },
                  ].map((item) => (
                    <div key={item.key} className="border border-neutral-200 rounded-xl p-3 bg-neutral-50/60">
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1.5">
                        {item.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={data[item.key]}
                          onChange={(e) => patch(item.key, e.target.value)}
                          className="w-9 h-9 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={data[item.key]}
                          onChange={(e) => patch(item.key, e.target.value)}
                          className="w-full text-xs font-mono bg-white border border-neutral-200 rounded-lg px-2 py-1.5"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Sobretítulo da capa (Kicker)
                  </label>
                  <input
                    type="text"
                    value={data.kicker}
                    onChange={(e) => patch('kicker', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Crédito da agência (Navbar / Rodapé)
                  </label>
                  <input
                    type="text"
                    value={data.agencyCredit}
                    onChange={(e) => patch('agencyCredit', e.target.value)}
                    placeholder="Ex.: Um design por Fraga"
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Frase / Slogan principal da capa
                </label>
                <input
                  type="text"
                  value={data.tagline}
                  onChange={(e) => patch('tagline', e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Subtítulo de entregas (ex.: Identidade Visual · Papelaria · Digital)
                </label>
                <input
                  type="text"
                  value={data.coverSubtitle}
                  onChange={(e) => patch('coverSubtitle', e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                />
              </div>

              {/* Uploads: Hero Logo & Cover Photo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-neutral-200 rounded-xl p-4 bg-neutral-50/70">
                  <p className="text-xs font-semibold text-neutral-700 mb-2">Logo Principal (Capa)</p>
                  <div className="flex items-center gap-3">
                    {data.heroLogoUrl ? (
                      <img
                        src={data.heroLogoUrl}
                        alt="Logo"
                        className="w-16 h-16 rounded-xl object-contain bg-white border border-neutral-200 p-1"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-neutral-200 shrink-0" />
                    )}
                    <label className="px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer inline-flex items-center gap-1.5">
                      {uploadingKey === 'heroLogo' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Subir Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUpload('heroLogo', f, (url) => patch('heroLogoUrl', url));
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="border border-neutral-200 rounded-xl p-4 bg-neutral-50/70">
                  <p className="text-xs font-semibold text-neutral-700 mb-2">
                    Foto de Destaque / Fachada / Consultório
                  </p>
                  <div className="flex items-center gap-3">
                    {data.coverPhotoUrl ? (
                      <img
                        src={data.coverPhotoUrl}
                        alt="Capa"
                        className="w-24 h-16 rounded-xl object-cover bg-white border border-neutral-200"
                      />
                    ) : (
                      <div className="w-24 h-16 rounded-xl bg-neutral-200 shrink-0" />
                    )}
                    <label className="px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer inline-flex items-center gap-1.5">
                      {uploadingKey === 'coverPhoto' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Subir Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUpload('coverPhoto', f, (url) => patch('coverPhotoUrl', url));
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Legenda da foto de destaque
                  </label>
                  <input
                    type="text"
                    value={data.coverPhotoCaption}
                    onChange={(e) => patch('coverPhotoCaption', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Frase de fechamento (Rodapé do Brand Book)
                  </label>
                  <input
                    type="text"
                    value={data.closingQuote}
                    onChange={(e) => patch('closingQuote', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Endereço institucional (Rodapé)
                  </label>
                  <input
                    type="text"
                    value={data.closingAddress}
                    onChange={(e) => patch('closingAddress', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Contato / Site / Instagram (Rodapé)
                  </label>
                  <input
                    type="text"
                    value={data.closingContact}
                    onChange={(e) => patch('closingContact', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONCEITO & PILARES */}
          {tab === 'concept' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Título do capítulo 01 (Conceito)
                  </label>
                  <input
                    type="text"
                    value={data.conceptTitle}
                    onChange={(e) => patch('conceptTitle', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Subtítulo do conceito
                  </label>
                  <input
                    type="text"
                    value={data.conceptSubtitle}
                    onChange={(e) => patch('conceptSubtitle', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Texto narrativo da marca
                </label>
                <textarea
                  rows={4}
                  value={data.conceptStory}
                  onChange={(e) => patch('conceptStory', e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Pilares de Posicionamento ({data.pillars.length})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      patch('pillars', [
                        ...data.pillars,
                        {
                          id: `p_${Date.now()}`,
                          numeral: String(data.pillars.length + 1),
                          title: 'Novo Pilar',
                          description: '',
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar pilar</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {data.pillars.map((p, idx) => (
                    <div
                      key={p.id}
                      className="grid grid-cols-[64px_1fr_auto] gap-3 items-start border border-neutral-200 rounded-xl p-3 bg-neutral-50/50"
                    >
                      <input
                        type="text"
                        value={p.numeral}
                        onChange={(e) => {
                          const next = [...data.pillars];
                          next[idx] = { ...p, numeral: e.target.value };
                          patch('pillars', next);
                        }}
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-bold text-center"
                      />
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={p.title}
                          onChange={(e) => {
                            const next = [...data.pillars];
                            next[idx] = { ...p, title: e.target.value };
                            patch('pillars', next);
                          }}
                          placeholder="Título do pilar"
                          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm font-semibold"
                        />
                        <input
                          type="text"
                          value={p.description}
                          onChange={(e) => {
                            const next = [...data.pillars];
                            next[idx] = { ...p, description: e.target.value };
                            patch('pillars', next);
                          }}
                          placeholder="Descrição curta..."
                          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => patch('pillars', data.pillars.filter((x) => x.id !== p.id))}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-neutral-200 rounded-xl p-4 bg-neutral-50/60">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Frase do Card Manifesto
                  </label>
                  <input
                    type="text"
                    value={data.manifestoQuote}
                    onChange={(e) => patch('manifestoQuote', e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold text-neutral-700 mb-1.5">Imagem de fundo do Manifesto</p>
                  <div className="flex items-center gap-3">
                    {data.manifestoImageUrl && (
                      <img
                        src={data.manifestoImageUrl}
                        alt="Manifesto"
                        className="w-16 h-12 rounded-lg object-cover border border-neutral-200"
                      />
                    )}
                    <label className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingKey === 'manifesto' ? 'Enviando...' : 'Subir imagem'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUpload('manifesto', f, (url) => patch('manifestoImageUrl', url));
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LOGOS & PALETA */}
          {tab === 'brand_palette' && (
            <div className="space-y-6">
              {/* Logo Variants */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Versões da Logo / Aplicações Cromáticas ({data.logoVariants.length})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      patch('logoVariants', [
                        ...data.logoVariants,
                        {
                          id: `lv_${Date.now()}`,
                          name: 'Nova Versão',
                          role: 'Uso institucional',
                          bgColor: '#FFFFFF',
                          imageUrl: data.heroLogoUrl || '',
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar versão</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.logoVariants.map((lv, idx) => (
                    <div
                      key={lv.id}
                      className="border border-neutral-200 rounded-xl p-3.5 bg-neutral-50/50 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-16 h-12 rounded-lg border border-neutral-200 flex items-center justify-center p-1.5 shrink-0"
                          style={{ backgroundColor: lv.bgColor }}
                        >
                          {lv.imageUrl && (
                            <img src={lv.imageUrl} alt={lv.name} className="max-h-full max-w-full object-contain" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <input
                            type="text"
                            value={lv.name}
                            onChange={(e) => {
                              const next = [...data.logoVariants];
                              next[idx] = { ...lv, name: e.target.value };
                              patch('logoVariants', next);
                            }}
                            placeholder="Nome da versão"
                            className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={lv.role}
                            onChange={(e) => {
                              const next = [...data.logoVariants];
                              next[idx] = { ...lv, role: e.target.value };
                              patch('logoVariants', next);
                            }}
                            placeholder="Aplicação (ex.: Papelaria)"
                            className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patch('logoVariants', data.logoVariants.filter((x) => x.id !== lv.id))
                          }
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-neutral-500">Fundo:</span>
                          <input
                            type="color"
                            value={lv.bgColor}
                            onChange={(e) => {
                              const next = [...data.logoVariants];
                              next[idx] = { ...lv, bgColor: e.target.value };
                              patch('logoVariants', next);
                            }}
                            className="w-7 h-7 rounded border border-neutral-200 cursor-pointer"
                          />
                        </div>
                        <label className="px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingKey === lv.id ? 'Enviando...' : 'Subir PNG/SVG'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                handleUpload(lv.id, f, (url) => {
                                  const next = [...data.logoVariants];
                                  next[idx] = { ...lv, imageUrl: url };
                                  patch('logoVariants', next);
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Color Swatches */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Paleta Cromática Interativa ({data.swatches.length} cores)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      patch('swatches', [
                        ...data.swatches,
                        {
                          id: `sw_${Date.now()}`,
                          name: 'Nova Cor',
                          hex: '#3282D8',
                          role: 'Uso de apoio',
                          proportionPct: 10,
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar cor</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {data.swatches.map((sw, idx) => (
                    <div
                      key={sw.id}
                      className="grid grid-cols-1 sm:grid-cols-[44px_120px_140px_1fr_80px_auto] gap-2.5 items-center border border-neutral-200 rounded-xl p-3 bg-neutral-50/50"
                    >
                      <input
                        type="color"
                        value={sw.hex}
                        onChange={(e) => {
                          const next = [...data.swatches];
                          next[idx] = { ...sw, hex: e.target.value.toUpperCase() };
                          patch('swatches', next);
                        }}
                        className="w-10 h-10 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={sw.hex}
                        onChange={(e) => {
                          const next = [...data.swatches];
                          next[idx] = { ...sw, hex: e.target.value.toUpperCase() };
                          patch('swatches', next);
                        }}
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={sw.name}
                        onChange={(e) => {
                          const next = [...data.swatches];
                          next[idx] = { ...sw, name: e.target.value };
                          patch('swatches', next);
                        }}
                        placeholder="Nome da cor"
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={sw.role}
                        onChange={(e) => {
                          const next = [...data.swatches];
                          next[idx] = { ...sw, role: e.target.value };
                          patch('swatches', next);
                        }}
                        placeholder="Papel da cor na marca"
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={sw.proportionPct}
                          onChange={(e) => {
                            const next = [...data.swatches];
                            next[idx] = { ...sw, proportionPct: Number(e.target.value) || 0 };
                            patch('swatches', next);
                          }}
                          className="w-14 rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs text-center"
                        />
                        <span className="text-xs text-neutral-500">%</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => patch('swatches', data.swatches.filter((x) => x.id !== sw.id))}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: TIPOGRAFIA & GALERIA DE MOCKUPS */}
          {tab === 'typo_gallery' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-neutral-200 rounded-xl p-4 space-y-2.5 bg-neutral-50/50">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Fonte Display (Títulos)
                  </p>
                  <input
                    type="text"
                    value={data.displayFontName}
                    onChange={(e) => patch('displayFontName', e.target.value)}
                    placeholder="Ex.: Cormorant Garamond"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold"
                  />
                  <input
                    type="text"
                    value={data.displayFontSample}
                    onChange={(e) => patch('displayFontSample', e.target.value)}
                    placeholder="Frase de exemplo"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={data.displayFontNotes}
                    onChange={(e) => patch('displayFontNotes', e.target.value)}
                    placeholder="Onde e como aplicar..."
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div className="border border-neutral-200 rounded-xl p-4 space-y-2.5 bg-neutral-50/50">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Fonte Corpo (Textos &amp; Digital)
                  </p>
                  <input
                    type="text"
                    value={data.bodyFontName}
                    onChange={(e) => patch('bodyFontName', e.target.value)}
                    placeholder="Ex.: Plus Jakarta Sans"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold"
                  />
                  <input
                    type="text"
                    value={data.bodyFontSample}
                    onChange={(e) => patch('bodyFontSample', e.target.value)}
                    placeholder="Texto de amostra"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={data.bodyFontNotes}
                    onChange={(e) => patch('bodyFontNotes', e.target.value)}
                    placeholder="Onde e como aplicar..."
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Applications / Mockups Gallery */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                      Galeria de Aplicações &amp; Mockups ({data.galleryItems.length})
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Cartões de visita, papelaria, fachadas, embalagens e materiais de marca (com Lightbox em tela cheia).
                    </p>
                  </div>
                  <label className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingKey === 'gallery_add' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5" />
                    )}
                    <span>+ Subir mockup(s)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        e.target.value = '';
                        if (!files.length) return;
                        setUploadingKey('gallery_add');
                        try {
                          const added = [];
                          for (const file of files) {
                            const res = await uploadFile(file);
                            added.push({
                              id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                              title: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
                              caption: '',
                              imageUrl: res.url,
                            });
                          }
                          patch('galleryItems', [...data.galleryItems, ...added]);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Erro ao enviar mockup.');
                        } finally {
                          setUploadingKey(null);
                        }
                      }}
                    />
                  </label>
                </div>

                {data.galleryItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-500">
                    Nenhum mockup adicionado ainda. Clique em <strong>+ Subir mockup(s)</strong> para montar a galeria de aplicações.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {data.galleryItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="border border-neutral-200 rounded-xl p-3 flex gap-3 items-start bg-neutral-50/50"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-20 h-20 rounded-lg object-cover border border-neutral-200 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => {
                              const next = [...data.galleryItems];
                              next[idx] = { ...item, title: e.target.value };
                              patch('galleryItems', next);
                            }}
                            placeholder="Título do mockup"
                            className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={item.caption}
                            onChange={(e) => {
                              const next = [...data.galleryItems];
                              next[idx] = { ...item, caption: e.target.value };
                              patch('galleryItems', next);
                            }}
                            placeholder="Descrição curta..."
                            className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patch('galleryItems', data.galleryItems.filter((x) => x.id !== item.id))
                          }
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-neutral-100 bg-neutral-50/70 flex items-center justify-between gap-2 shrink-0">
          <p className="text-[11px] text-neutral-500">
            O pop-up do Instagram dentro da Identidade Visual atualiza automaticamente com os posts do mês ativo.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSubmit(e as unknown as React.FormEvent)}
              className="px-5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar Identidade Visual'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
