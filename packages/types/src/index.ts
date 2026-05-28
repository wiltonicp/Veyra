export type MediaKind = "movie" | "series" | "episode";

export interface MediaCard {
  id: string;
  title: string;
  subtitle: string;
  year: number;
  rating?: number;
  runtime: string;
  progress?: number;
  kind: MediaKind;
  poster: string;
  backdrop?: string;
}

export interface MediaRail {
  id: string;
  title: string;
  items: MediaCard[];
}

export interface HeroFeature extends MediaCard {
  overview: string;
  tags: string[];
}

export interface PlaybackSource {
  itemId: string;
  title: string;
  streamUrl: string;
  mediaSourceId: string;
  playSessionId: string;
  serverUrl: string;
  accessToken: string;
  durationSecs: number;
  resumePositionTicks: number;
  subtitleTracks: Array<{ id: string; label: string }>;
  audioTracks: Array<{ id: string; label: string }>;
  supportsHdr: boolean;
  poster?: string;
  backdrop?: string;
  container?: string;
  videoLabel?: string;
  nextItemId?: string;
  nextItemTitle?: string;
  preferredAudioTrack?: string | null;
  preferredSubtitleTrack?: string | null;
}

export interface EmbyServerConfig {
  serverUrl: string;
  username: string;
  password: string;
}

export interface EmbySession {
  serverUrl: string;
  userId: string;
  userName: string;
  accessToken: string;
}

export interface LibraryCategory {
  id: string;
  name: string;
  collectionType: string;
  poster: string;
  backdrop?: string;
  itemCountLabel: string;
}

export interface LibraryBrowsePayload {
  categories: LibraryCategory[];
  rails: MediaRail[];
}

export interface LibraryCategoryDetail {
  category: LibraryCategory;
  items: MediaCard[];
}

export interface MediaDetail {
  id: string;
  title: string;
  originalTitle?: string;
  overview: string;
  year: number;
  runtime: string;
  kind: MediaKind;
  genres: string[];
  backdrop?: string;
  poster: string;
  logo?: string;
  communityRating?: number;
  officialRating?: string;
  childCount?: number;
  durationSecs: number;
  resumePositionTicks: number;
  playedPercentage?: number;
  people: Array<{
    id: string;
    name: string;
    role?: string;
    type: string;
    image?: string;
  }>;
  technical: {
    container?: string;
    video?: {
      codec?: string;
      displayTitle?: string;
      width?: number;
      height?: number;
      bitDepth?: number;
      frameRate?: number;
      dynamicRange?: string;
    };
    audioTracks: Array<{
      index: number;
      codec?: string;
      displayTitle?: string;
      language?: string;
      channels?: number;
    }>;
    subtitleTracks: Array<{
      index: number;
      codec?: string;
      displayTitle?: string;
      language?: string;
      title?: string;
      isDefault?: boolean;
    }>;
  };
  seasons: Array<{
    id: string;
    name: string;
    indexNumber?: number;
  }>;
  episodes: Array<{
    id: string;
    title: string;
    overview?: string;
    runtime: string;
    indexNumber?: number;
    seasonIndexNumber?: number;
    played?: boolean;
    poster: string;
    resumePositionTicks: number;
    playedPercentage?: number;
  }>;
}
