import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ClientProfile, PostItem } from '../types';

interface StoryModalViewerProps {
  client: Omit<ClientProfile, 'notes'>;
  stories: PostItem[];
  initialStoryId?: string | null;
  onClose: () => void;
  onFocusPost?: (postId: string) => void;
}

export const StoryModalViewer: React.FC<StoryModalViewerProps> = ({
  client,
  stories,
  initialStoryId,
  onClose,
  onFocusPost,
}) => {
  const startIdx = initialStoryId ? Math.max(stories.findIndex((s) => s.id === initialStoryId), 0) : 0;
  const [idx, setIdx] = useState(startIdx);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(i + 1, stories.length - 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, stories.length]);

  const current = stories[idx];
  if (!current) return null;
  const media = current.media[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
      >
        <X className="w-6 h-6" />
      </button>

      {idx > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIdx((i) => i - 1);
          }}
          className="hidden sm:flex mr-4 w-11 h-11 rounded-full bg-white/15 text-white items-center justify-center hover:bg-white/25 transition"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      <div
        className="relative w-full max-w-[390px] aspect-[9/16] max-h-[88vh] rounded-[28px] overflow-hidden bg-neutral-950 shadow-2xl border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top segmented progress bars */}
        <div className="absolute top-3 left-3 right-3 z-20 flex gap-1.5">
          {stories.map((s, i) => (
            <div key={s.id} className="h-0.5 flex-1 rounded-full bg-white/30 overflow-hidden">
              <div
                className={`h-full bg-white transition-all ${
                  i < idx ? 'w-full' : i === idx ? 'w-full' : 'w-0'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Top Instagram Story Header */}
        <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {client.avatarUrl ? (
              <img
                src={client.avatarUrl}
                alt={client.displayName}
                className="w-8 h-8 rounded-full object-cover border border-white/40"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-white/20 text-white text-xs font-bold flex items-center justify-center">
                {client.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-white text-xs font-semibold leading-tight drop-shadow">
                {client.instagramHandle}
              </p>
              <p className="text-white/75 text-[10px] leading-tight">
                {current.scheduledDate ? `Previsto: ${current.scheduledDate.split('-').reverse().join('/')}` : 'Story'}
              </p>
            </div>
          </div>
          {onFocusPost && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onFocusPost(current.id);
              }}
              className="px-3 py-1 rounded-full bg-white text-neutral-900 text-[11px] font-semibold shadow hover:bg-neutral-100"
            >
              Avaliar Story
            </button>
          )}
        </div>

        {/* Media Content */}
        {media?.kind === 'video' ? (
          <video
            key={media.url}
            src={media.url}
            autoPlay
            controls
            playsInline
            loop
            className="w-full h-full object-cover"
          />
        ) : media?.url ? (
          <img src={media.url} alt={current.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/60 text-sm">
            Sem mídia
          </div>
        )}

        {/* Bottom Caption Overlay */}
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4 pt-12">
          <p className="text-white text-xs font-semibold">{current.title}</p>
          {current.caption && (
            <p className="text-white/80 text-[11px] mt-1 line-clamp-2">{current.caption}</p>
          )}
        </div>
      </div>

      {idx < stories.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIdx((i) => i + 1);
          }}
          className="hidden sm:flex ml-4 w-11 h-11 rounded-full bg-white/15 text-white items-center justify-center hover:bg-white/25 transition"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};
