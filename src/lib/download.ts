import type { PostItem } from '../types';

function slugFilenamePart(input: string): string {
  return String(input || 'peca')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'peca';
}

function getExtensionFromUrl(url: string, fallback = 'png'): string {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const match = /\.([a-z0-9]{2,5})$/i.exec(clean);
    return match ? match[1].toLowerCase() : fallback;
  } catch {
    return fallback;
  }
}

export function buildPostAssetFilename(
  post: PostItem,
  url: string,
  suffix?: string,
  fallbackExt = 'png'
): string {
  const datePart = post.scheduledDate || 'sem-data';
  const timePart = (post.scheduledTime || '00:00').replace(':', 'h');
  const titlePart = slugFilenamePart(post.title);
  const ext = getExtensionFromUrl(url, fallbackExt);
  return `${datePart}_${timePart}_${titlePart}${suffix ? `_${suffix}` : ''}.${ext}`;
}

export async function downloadAssetUrl(url: string, filename: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  } catch {
    // Fallback for external/cross-origin URLs
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export interface PostDownloadableFile {
  key: string;
  label: string;
  url: string;
  kind: 'image' | 'video';
  filename: string;
}

export function getPostDownloadableFiles(post: PostItem): PostDownloadableFile[] {
  const items: PostDownloadableFile[] = [];
  const totalMedia = post.media.length;

  post.media.forEach((m, idx) => {
    const suffix =
      totalMedia > 1
        ? `slide-${String(idx + 1).padStart(2, '0')}`
        : m.kind === 'video'
        ? 'video'
        : undefined;
    items.push({
      key: `${m.id || idx}-main`,
      label:
        totalMedia > 1
          ? `Slide ${idx + 1} (${m.kind === 'video' ? 'Vídeo' : 'Imagem'})`
          : m.kind === 'video'
          ? 'Vídeo original'
          : 'Arte original',
      url: m.url,
      kind: m.kind,
      filename: buildPostAssetFilename(post, m.url, suffix, m.kind === 'video' ? 'mp4' : 'png'),
    });

    if (m.posterUrl) {
      items.push({
        key: `${m.id || idx}-poster`,
        label: totalMedia > 1 ? `Capa do slide ${idx + 1}` : 'Capa do Reels (Feed)',
        url: m.posterUrl,
        kind: 'image',
        filename: buildPostAssetFilename(post, m.posterUrl, 'capa', 'jpg'),
      });
    }
  });

  return items;
}

export async function downloadAllPostAssets(post: PostItem): Promise<number> {
  const files = getPostDownloadableFiles(post);
  for (let i = 0; i < files.length; i += 1) {
    await downloadAssetUrl(files[i].url, files[i].filename);
    if (i < files.length - 1) {
      await new Promise((r) => setTimeout(r, 260));
    }
  }
  return files.length;
}
