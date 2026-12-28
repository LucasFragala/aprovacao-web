import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Film, ImagePlus, Loader2, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import type { MediaItem, PostFormat } from '../types';
import { uploadFile } from '../lib/api';

interface AdminMediaUploaderProps {
  format: PostFormat;
  media: Omit<MediaItem, 'id'>[];
  onChange: (next: Omit<MediaItem, 'id'>[]) => void;
}

export const AdminMediaUploader: React.FC<AdminMediaUploaderProps> = ({
  format,
  media,
  onChange,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [pendingCoverUrl, setPendingCoverUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const allowMultiple = format === 'carousel';
  const accept =
    format === 'reels'
      ? 'video/mp4,video/webm,video/quicktime,image/*'
      : format === 'story'
      ? 'image/*,video/mp4,video/webm,video/quicktime'
      : 'image/*,video/mp4,video/webm';

  const currentCoverUrl = media[0]?.posterUrl || pendingCoverUrl || '';

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    setError(null);
    setUploading(true);
    setUploadPct(0);
    try {
      const targetFiles = allowMultiple ? files : [files[0]];
      const uploaded: Omit<MediaItem, 'id'>[] = [];
      for (const file of targetFiles) {
        const res = await uploadFile(file, {
          onProgress: (pct) => setUploadPct(pct),
        });
        uploaded.push({
          url: res.url,
          kind: res.kind,
          posterUrl: format === 'reels' && currentCoverUrl ? currentCoverUrl : undefined,
          sortOrder: (allowMultiple ? media.length : 0) + uploaded.length,
        });
      }
      if (allowMultiple) {
        onChange([...media, ...uploaded].map((m, i) => ({ ...m, sortOrder: i })));
      } else {
        onChange(uploaded.map((m, i) => ({ ...m, sortOrder: i })));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no upload da mídia.');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handleCoverFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('A capa do Reels deve ser uma imagem (JPG, PNG ou WebP).');
      return;
    }
    setError(null);
    setUploadingCover(true);
    try {
      const res = await uploadFile(file);
      setPendingCoverUrl(res.url);
      if (media.length > 0) {
        const updated = media.map((m, idx) => (idx === 0 ? { ...m, posterUrl: res.url } : m));
        onChange(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no upload da capa.');
    } finally {
      setUploadingCover(false);
    }
  };

  const removeCover = () => {
    setPendingCoverUrl(null);
    if (media.length > 0) {
      const updated = media.map((m, idx) => (idx === 0 ? { ...m, posterUrl: undefined } : m));
      onChange(updated);
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= media.length) return;
    const copy = [...media];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy.map((m, i) => ({ ...m, sortOrder: i })));
  };

  const remove = (idx: number) => {
    onChange(media.filter((_, i) => i !== idx).map((m, i) => ({ ...m, sortOrder: i })));
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={allowMultiple}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className="border-2 border-dashed border-neutral-300 hover:border-neutral-500 rounded-xl p-5 bg-neutral-50/70 hover:bg-neutral-50 transition cursor-pointer text-center"
      >
        {uploading ? (
          <div className="flex flex-col items-center gap-2 text-neutral-700 text-sm max-w-xs mx-auto">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span className="font-semibold">
              {uploadPct > 0 ? `Enviando arquivo... ${uploadPct}%` : 'Enviando arquivo...'}
            </span>
            <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${Math.max(uploadPct, 8)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <UploadCloud className="w-7 h-7 text-neutral-500" />
            <p className="text-sm font-semibold text-neutral-800">
              {allowMultiple
                ? 'Clique ou arraste as imagens/vídeos do carrossel'
                : format === 'reels'
                ? 'Clique ou arraste o vídeo MP4/WebM/MOV do Reels'
                : format === 'story'
                ? 'Clique ou arraste a imagem ou vídeo (9:16) do Story'
                : 'Clique ou arraste a imagem da publicação'}
            </p>
            <p className="text-xs text-neutral-500">
              JPG, PNG, WebP, MP4, WebM ou MOV (até 500MB local){' '}
              {allowMultiple ? '· Você pode reordenar os slides abaixo' : ''}
            </p>
          </div>
        )}
      </div>

      {/* Dedicated Reels Feed Cover Upload Area */}
      {format === 'reels' && (
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCoverFile(f);
              e.target.value = '';
            }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-neutral-900">
                  Capa do Reels para o Feed do Instagram
                </p>
                <p className="text-[11px] text-neutral-600 mt-0.5">
                  Essa imagem aparecerá no grid do celular mockup e como capa antes de dar play no Reels.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverInputRef.current?.click()}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5 transition disabled:opacity-50"
              >
                {uploadingCover ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingCover
                    ? 'Enviando...'
                    : currentCoverUrl
                    ? 'Trocar capa'
                    : 'Enviar capa'}
                </span>
              </button>
              {currentCoverUrl && (
                <button
                  type="button"
                  onClick={removeCover}
                  className="p-2 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                  title="Remover capa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {currentCoverUrl && (
            <div className="mt-3 flex items-center gap-3 pt-3 border-t border-blue-200/60">
              <img
                src={currentCoverUrl}
                alt="Capa do Reels"
                className="w-16 h-20 rounded-lg object-cover border border-blue-200 bg-white shadow-xs"
              />
              <div className="text-xs text-neutral-700">
                <p className="font-semibold text-emerald-700">Capa vinculada ao Reels</p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Já será exibida automaticamente no grid do Instagram do cliente.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {media.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {media.map((item, idx) => (
            <div
              key={`${item.url}-${idx}`}
              className="relative rounded-xl overflow-hidden border border-neutral-200 bg-neutral-900 aspect-[4/5] group"
            >
              {item.kind === 'video' ? (
                <video
                  src={item.url}
                  poster={item.posterUrl}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img src={item.url} alt={`Slide ${idx + 1}`} className="w-full h-full object-cover" />
              )}

              <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold flex items-center gap-1">
                {item.kind === 'video' ? <Film className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}
                <span>{item.kind === 'video' ? 'Vídeo' : `#${idx + 1}`}</span>
              </div>

              <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  {allowMultiple && idx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        move(idx, -1);
                      }}
                      className="p-1.5 rounded-lg bg-black/75 text-white hover:bg-black"
                      title="Mover para esquerda"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {allowMultiple && idx < media.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        move(idx, 1);
                      }}
                      className="p-1.5 rounded-lg bg-black/75 text-white hover:bg-black"
                      title="Mover para direita"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(idx);
                  }}
                  className="p-1.5 rounded-lg bg-rose-600/90 text-white hover:bg-rose-600 ml-auto"
                  title="Remover mídia"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
