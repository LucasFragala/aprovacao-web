import React, { useState } from 'react';
import {
  Clapperboard,
  Grid3X3,
  Layers,
  Link2,
  Menu,
  Play,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import type { ClientProfile, PostItem, PostStatus } from '../types';

interface InstagramPhoneMockupProps {
  client: Omit<ClientProfile, 'notes'>;
  posts: PostItem[];
  selectedPostId: string | null;
  onSelectPost: (postId: string) => void;
  onOpenStories: (storyId?: string) => void;
}

const STATUS_DOT: Record<PostStatus, string> = {
  approved: 'bg-emerald-500 ring-white',
  changes_requested: 'bg-amber-400 ring-white',
  rejected: 'bg-rose-500 ring-white',
  pending: 'bg-neutral-400 ring-white',
};

export const InstagramPhoneMockup: React.FC<InstagramPhoneMockupProps> = ({
  client,
  posts,
  selectedPostId,
  onSelectPost,
  onOpenStories,
}) => {
  const [activeTab, setActiveTab] = useState<'grid' | 'reels' | 'stories'>('grid');
  const [showOverlay, setShowOverlay] = useState(true);

  const sortedPosts = [...posts].sort((a, b) => a.gridOrder - b.gridOrder);
  const gridPosts = sortedPosts.filter((p) => p.format !== 'story');
  const reelsPosts = sortedPosts.filter((p) => p.format === 'reels');
  const storyPosts = sortedPosts.filter((p) => p.format === 'story');

  // Map global publication number (1..N) to match the cards on the right
  const numberById = new Map<string, number>();
  sortedPosts.forEach((p, idx) => numberById.set(p.id, idx + 1));

  // Instagram shows newest first at top-left, so we display in reverse of gridOrder OR direct gridOrder.
  // In grid planning agencies, tile 1..N top-left to bottom-right or newest-first: let's keep gridOrder ascending so item 1 is top-left (predictable when reordering in Admin!).
  const visibleItems =
    activeTab === 'grid' ? gridPosts : activeTab === 'reels' ? reelsPosts : storyPosts;

  return (
    <div className="flex flex-col items-center">
      {/* Realistic iPhone Bezel */}
      <div className="w-[336px] bg-[#111216] rounded-[46px] p-[11px] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] border border-neutral-800">
        <div className="w-full h-[650px] bg-white rounded-[36px] overflow-hidden flex flex-col">
          {/* Status Bar */}
          <div className="px-6 pt-3 pb-1.5 flex items-center justify-between text-[11px] font-semibold text-neutral-900 shrink-0">
            <span>9:41</span>
            <div className="w-20 h-4 bg-neutral-950 rounded-full" />
            <div className="flex items-center gap-1">
              <div className="flex items-end gap-[1.5px] h-2.5">
                <span className="w-[2px] h-1 bg-neutral-900 rounded-full" />
                <span className="w-[2px] h-1.5 bg-neutral-900 rounded-full" />
                <span className="w-[2px] h-2 bg-neutral-900 rounded-full" />
                <span className="w-[2px] h-2.5 bg-neutral-900 rounded-full" />
              </div>
              <div className="w-5 h-2.5 border border-neutral-900 rounded-[3px] p-[1px] flex items-center">
                <div className="w-full h-full bg-neutral-900 rounded-[1px]" />
              </div>
            </div>
          </div>

          {/* Instagram Top Bar */}
          <div className="px-4 py-2 flex items-center justify-between border-b border-neutral-100 shrink-0">
            <span className="font-bold text-[15px] tracking-tight text-neutral-950 truncate">
              {client.instagramHandle}
            </span>
            <Menu className="w-5 h-5 text-neutral-800 shrink-0" />
          </div>

          {/* Scrollable Instagram Profile Content */}
          <div className="flex-1 overflow-y-auto phone-scroll">
            {/* Avatar + Name */}
            <div className="px-4 pt-3.5 pb-2">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => storyPosts.length > 0 && onOpenStories()}
                  title={storyPosts.length > 0 ? 'Clique para visualizar os Stories' : undefined}
                  className={`relative shrink-0 rounded-full p-[2.5px] ${
                    storyPosts.length > 0
                      ? 'bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 cursor-pointer hover:scale-[1.03] transition'
                      : 'bg-neutral-200 cursor-default'
                  }`}
                >
                  <div className="bg-white p-[2px] rounded-full">
                    {client.avatarUrl ? (
                      <img
                        src={client.avatarUrl}
                        alt={client.displayName}
                        className="w-[62px] h-[62px] rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-[62px] h-[62px] rounded-full flex items-center justify-center text-white font-bold text-lg"
                        style={{ backgroundColor: client.accentColor || '#152840' }}
                      >
                        {client.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  {storyPosts.length > 0 && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full bg-neutral-900 text-white text-[8px] font-bold tracking-wide uppercase">
                      {storyPosts.length} story
                    </span>
                  )}
                </button>

                <div className="min-w-0">
                  <p className="font-bold text-[13.5px] leading-snug text-neutral-950">
                    {client.displayName || client.name}
                  </p>
                  {client.businessCategory && (
                    <p className="text-[11px] text-neutral-500 mt-0.5">{client.businessCategory}</p>
                  )}
                </div>
              </div>

              {/* Bio */}
              {client.bio && (
                <p className="text-[11.5px] leading-[1.45] text-neutral-800 whitespace-pre-line mt-2.5">
                  {client.bio}
                </p>
              )}

              {client.bioLink && (
                <div className="flex items-center gap-1 mt-1 text-[11.5px] font-medium text-[#1b4f9c] truncate">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{client.bioLink}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 mt-3">
                <div className="py-1.5 rounded-lg bg-neutral-100 text-neutral-900 text-[11px] font-semibold text-center">
                  Seguir
                </div>
                <div className="py-1.5 rounded-lg bg-neutral-100 text-neutral-900 text-[11px] font-semibold text-center">
                  Mensagem
                </div>
                <div className="py-1.5 rounded-lg bg-neutral-100 text-neutral-900 text-[11px] font-semibold text-center">
                  Contato
                </div>
                <div className="px-2 py-1.5 rounded-lg bg-neutral-100 text-neutral-900 flex items-center justify-center">
                  <UserPlus className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Highlights */}
              {client.highlights && client.highlights.length > 0 && (
                <div className="flex items-start gap-3 mt-3.5 overflow-x-auto no-scrollbar pb-1">
                  {client.highlights.map((h) => (
                    <div key={h.id} className="flex flex-col items-center w-[52px] shrink-0">
                      <div className="w-[48px] h-[48px] rounded-full p-[2px] border border-neutral-300">
                        {h.iconUrl ? (
                          <img
                            src={h.iconUrl}
                            alt={h.label}
                            className="w-full h-full rounded-full object-cover"
                          />
                        ) : (
                          <div
                            className="w-full h-full rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                            style={{ backgroundColor: h.bgColor || client.accentColor || '#152840' }}
                          >
                            {h.label.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-700 mt-1 truncate w-full text-center">
                        {h.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Profile Tabs (Grid / Reels / Stories) */}
            <div className="grid grid-cols-3 border-t border-b border-neutral-200 mt-1.5 sticky top-0 bg-white z-10">
              <button
                type="button"
                onClick={() => setActiveTab('grid')}
                className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'grid'
                    ? 'border-neutral-950 text-neutral-950'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
                title="Grade do Feed"
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reels')}
                className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'reels'
                    ? 'border-neutral-950 text-neutral-950'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
                title="Reels"
              >
                <Clapperboard className="w-4 h-4" />
                {reelsPosts.length > 0 && (
                  <span className="text-[10px] font-semibold">{reelsPosts.length}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('stories')}
                className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'stories'
                    ? 'border-neutral-950 text-neutral-950'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
                title="Stories"
              >
                <Smartphone className="w-4 h-4" />
                {storyPosts.length > 0 && (
                  <span className="text-[10px] font-semibold">{storyPosts.length}</span>
                )}
              </button>
            </div>

            {/* Grid Tiles */}
            {visibleItems.length === 0 ? (
              <div className="py-12 px-6 text-center text-xs text-neutral-400">
                Nenhuma peça nesta aba.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-[1.5px] bg-white">
                {visibleItems.map((post) => {
                  const first = post.media[0];
                  const num = numberById.get(post.id) ?? post.gridOrder;
                  const isSelected = selectedPostId === post.id;
                  const tileAspect = activeTab === 'grid' ? 'aspect-[4/5]' : 'aspect-[9/16]';

                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onSelectPost(post.id)}
                      className={`relative ${tileAspect} bg-neutral-100 overflow-hidden group focus:outline-none ${
                        isSelected ? 'ring-2 ring-inset ring-blue-600 z-10' : ''
                      }`}
                    >
                      {first?.posterUrl ? (
                        <img
                          src={first.posterUrl}
                          alt={post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                        />
                      ) : first?.kind === 'video' ? (
                        <video
                          src={first.url}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : first?.url ? (
                        <img
                          src={first.url}
                          alt={post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-400">
                          Sem mídia
                        </div>
                      )}

                      {/* Type Badge (Carousel / Reels) */}
                      {post.format === 'carousel' && (
                        <span className="absolute top-1.5 right-1.5 text-white drop-shadow">
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {post.format === 'reels' && (
                        <span className="absolute top-1.5 right-1.5 text-white drop-shadow">
                          <Play className="w-3.5 h-3.5 fill-white" />
                        </span>
                      )}

                      {/* Optional Number + Status Dot Overlay */}
                      {showOverlay && (
                        <>
                          <span className="absolute top-1 left-1 px-1.5 py-[1px] rounded bg-black/60 text-white text-[10px] font-bold leading-tight">
                            {num}
                          </span>
                          <span
                            className={`absolute bottom-1.5 right-1.5 w-2.5 h-2.5 rounded-full ring-2 ${STATUS_DOT[post.status]}`}
                          />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Overlay toggle matching reference */}
      <label className="mt-3.5 inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={showOverlay}
          onChange={(e) => setShowOverlay(e.target.checked)}
          className="rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
        />
        <span>Mostrar estado e número na grade</span>
      </label>
    </div>
  );
};
