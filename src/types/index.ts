export type PostFormat = 'feed' | 'carousel' | 'reels' | 'story';

export type PostStatus = 'pending' | 'approved' | 'changes_requested' | 'rejected';

export type PublishStatus = 'not_scheduled' | 'scheduled' | 'published' | 'failed';

export type MediaKind = 'image' | 'video';

export interface MediaItem {
  id: string;
  url: string;
  kind: MediaKind;
  posterUrl?: string;
  sortOrder: number;
}

export interface HighlightItem {
  id: string;
  label: string;
  iconUrl?: string;
  bgColor?: string;
}

export interface BrandPillar {
  id: string;
  numeral: string;
  title: string;
  description: string;
}

export interface BrandLogoVariant {
  id: string;
  name: string;
  role: string;
  bgColor: string;
  imageUrl: string;
}

export interface BrandColorSwatch {
  id: string;
  name: string;
  hex: string;
  role: string;
  proportionPct: number;
}

export interface BrandGalleryItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface BrandIdentityData {
  // Theme tokens (inspired by Tacho e Lume V3 editorial Brand Book)
  primaryColor: string;
  surfaceColor: string;
  accentColor: string;
  darkBgColor: string;
  agencyCredit: string;

  // 00 · Cover
  kicker: string;
  heroLogoUrl: string;
  tagline: string;
  coverSubtitle: string;
  coverPhotoUrl: string;
  coverPhotoCaption: string;

  // 01 · Concept & Positioning
  conceptTitle: string;
  conceptSubtitle: string;
  conceptStory: string;
  pillars: BrandPillar[];
  manifestoImageUrl: string;
  manifestoQuote: string;

  // 02 · Brand System
  brandSystemTitle: string;
  brandSystemSubtitle: string;
  logoVariants: BrandLogoVariant[];

  // 03 · Palette
  paletteTitle: string;
  paletteSubtitle: string;
  swatches: BrandColorSwatch[];

  // 04 · Typography
  typoTitle: string;
  typoSubtitle: string;
  displayFontName: string;
  displayFontRole: string;
  displayFontSample: string;
  displayFontNotes: string;
  bodyFontName: string;
  bodyFontRole: string;
  bodyFontSample: string;
  bodyFontNotes: string;

  // 05 · Mockups & Applications Gallery
  galleryTitle: string;
  gallerySubtitle: string;
  galleryItems: BrandGalleryItem[];

  // 06 · Digital Presence (connects to Live Instagram Mockup Popup!)
  digitalTitle: string;
  digitalSubtitle: string;

  // 07 · Closing
  closingQuote: string;
  closingAddress: string;
  closingContact: string;
}

export interface CommentAttachment {
  id: string;
  url: string;
  name?: string;
}

export interface PostComment {
  id: string;
  postId: string;
  authorName: string;
  authorRole: 'client' | 'admin';
  action: 'comment' | 'approved' | 'changes_requested' | 'rejected' | 'revised';
  text: string;
  attachments: CommentAttachment[];
  createdAt: string;
}

export interface PostItem {
  id: string;
  campaignId: string;
  clientId: string;
  format: PostFormat;
  title: string;
  category: string;
  caption: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:mm
  highResUrl?: string; // Optional Google Drive / external high-res asset link
  status: PostStatus;
  publishStatus?: PublishStatus;
  publishedAt?: string;
  instagramPermalink?: string;
  gridOrder: number;
  media: MediaItem[];
  comments: PostComment[];
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  clientId: string;
  title: string; // e.g., "Dezembro 2026"
  subtitle: string; // e.g., "Aprovação do grid de dezembro"
  description: string;
  active: boolean;
  createdAt: string;
}

export interface ClientProfile {
  id: string;
  name: string;
  slug: string;
  token: string;
  instagramHandle: string;
  displayName: string;
  businessCategory: string;
  bio: string;
  bioLink: string;
  avatarUrl: string;
  bannerUrl: string;
  accentColor: string;
  highlights: HighlightItem[];
  brandIdentityEnabled: boolean;
  brandIdentity: BrandIdentityData | null;
  notes?: string;
  createdAt: string;
}

export interface ClientPortalPayload {
  client: Omit<ClientProfile, 'notes'>;
  campaigns: Campaign[];
  activeCampaign: Campaign | null;
  posts: PostItem[];
}

export interface AdminStats {
  totalClients: number;
  pendingPosts: number;
  changesRequestedPosts: number;
  approvedPosts: number;
}

export type CreativeRequestFormat =
  | 'feed'
  | 'carousel'
  | 'reels'
  | 'story'
  | 'combo'
  | 'other';

export type CreativeRequestGoal =
  | 'vender'
  | 'divulgar_evento'
  | 'educar_autoridade'
  | 'engajar'
  | 'institucional'
  | 'outro';

export type CreativeRequestPriority = 'normal' | 'alta' | 'urgente';

export type CreativeRequestStatus =
  | 'new'
  | 'in_review'
  | 'in_production'
  | 'delivered'
  | 'archived';

export interface CreativeRequest {
  id: string;
  clientId: string;
  requesterName: string;
  title: string;
  format: CreativeRequestFormat;
  quantity: number;
  goal: CreativeRequestGoal;
  desiredDate?: string; // YYYY-MM-DD
  priority: CreativeRequestPriority;
  headlineText: string;
  briefingDetails: string;
  cta: string;
  captionIdeas?: string;
  referenceLinks: string[];
  attachments: CommentAttachment[];
  status: CreativeRequestStatus;
  adminNotes?: string;
  agencyResponse?: string;
  linkedPostId?: string;
  createdAt: string;
  updatedAt: string;
}
