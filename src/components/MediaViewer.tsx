import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Film,
  Layers,
  Pause,
  Play,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MediaItem, PostFormat } from '../types';

interface MediaViewerProps {
  media: MediaItem[];
  format: PostFormat;
  title?: string;
  onOpenStoryPreview?: () => void;
}

export const MediaViewer: React.FC<MediaViewerProps> = ({
  media,
  format,
  title,
  onOpenStoryPreview,
}) => {
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const sorted = [...media].sort((a, b) => a.sortOrder - b.sortOrder);
  const safeIndex = Math.min(index, Math.max(sorted.length - 1, 0));
  const current = sorted[safeIndex];

  const isVertical = format === 'story' || format === 'reels';
  const aspectClass = isVertical ? 'aspect-[9/16] max-h-[540px] mx-auto' : 'aspect-[4/5]';

  const goPrev = () => {
    setIsPlaying(false);
    setIndex((prev) => (prev > 0 ? prev - 1 : sorted.length - 1));
  };

  const goNext = () => {
    setIsPlaying(false);
    setIndex((prev) => (prev < sorted.length - 1 ? prev + 1 : 0));
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  if (!current) {
    return (
      <div
        className={`w-full ${aspectClass} rounded-xl bg-neutral-100 border border-dashed border-neutral-300 flex flex-col items-center justify-center text-neutral-400 text-sm p-6 text-center`}
      >
        <Film className="w-8 h-8 mb-2 opacity-50" />
        <span>Nenhuma mídia enviada para esta peça</span>
      </div>
    );
  }

  return (
    <>
      <div
        className={`relative w-full ${aspectClass} rounded-xl overflow-hidden bg-neutral-950 border border-neutral-200 select-none group`}
        onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchStartX === null || sorted.length <= 1) return;
          const dx = e.changedTouches[0].clientX - touchStartX;
          if (dx > 40) goPrev();
          else if (dx < -40) goNext();
          setTouchStartX(null);
        }}
      >
        {current.kind === 'video' ? (
          <div className="relative w-full h-full bg-black cursor-pointer" onClick={togglePlay}>
            <video
              ref={videoRef}
              key={current.url}
              src={current.url}
              poster={current.posterUrl}
              playsInline
              loop
              muted={isMuted}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              className="w-full h-full object-cover"
            />
            {!isPlaying && current.posterUrl && (
              <img
                src={current.posterUrl}
                alt={title || 'Capa do Reels'}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}
            {!isPlaying && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition">
                <span className="w-14 h-14 rounded-full bg-white/95 text-neutral-900 flex items-center justify-center shadow-lg hover:scale-105 transition">
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                </span>
              </div>
            )}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
                className="px-2.5 py-1.5 rounded-full bg-black/65 text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-sm hover:bg-black/80"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pausar' : 'Reproduzir'}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="p-2 rounded-full bg-black/65 text-white backdrop-blur-sm hover:bg-black/80"
                title={isMuted ? 'Ativar som' : 'Silenciar'}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="relative w-full h-full bg-neutral-100">
            <img
              src={current.url}
              alt={title || 'Prévia da publicação'}
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setLightboxUrl(current.url)}
              className="absolute bottom-3 right-3 p-2 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition backdrop-blur-sm hover:bg-black/80"
              title="Ampliar imagem"
            >
              <Expand className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Format & Slide Counter Top Overlay */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-1.5">
            {format === 'carousel' && (
              <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold backdrop-blur-sm flex items-center gap-1">
                <Layers className="w-3 h-3" />
                {safeIndex + 1} / {sorted.length}
              </span>
            )}
            {format === 'reels' && (
              <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold backdrop-blur-sm flex items-center gap-1">
                <Film className="w-3 h-3" />
                Reels
              </span>
            )}
            {format === 'story' && (
              <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold backdrop-blur-sm flex items-center gap-1">
                <Smartphone className="w-3 h-3" />
                Story 9:16
              </span>
            )}
          </div>

          {format === 'story' && onOpenStoryPreview && (
            <button
              type="button"
              onClick={onOpenStoryPreview}
              className="pointer-events-auto px-2.5 py-1 rounded-full bg-white/95 text-neutral-900 text-[11px] font-semibold shadow hover:bg-white transition"
            >
              Ver em tela cheia
            </button>
          )}
        </div>

        {/* Carousel Navigation Arrows */}
        {sorted.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Slide anterior"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-md hover:bg-white transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Próximo slide"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-md hover:bg-white transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Dots */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm">
              {sorted.map((item, idx) => (
                <button
                  key={item.id || idx}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setIndex(idx);
                  }}
                  aria-label={`Ir para slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Visualização ampliada"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};
