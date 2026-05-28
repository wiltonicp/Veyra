import type {
  EmbyServerConfig,
  EmbySession,
  HeroFeature,
  LibraryBrowsePayload,
  LibraryCategory,
  LibraryCategoryDetail,
  MediaCard,
  MediaDetail,
  MediaRail,
  PlaybackSource,
} from "@veyra/types";
import { heroFeature, homeRails } from "../../../apps/desktop/src/mocks/home";

export interface EmbyHomePayload {
  hero: HeroFeature;
  rails: MediaRail[];
}

interface EmbyAuthResponse {
  AccessToken: string;
  User: {
    Id: string;
    Name: string;
  };
}

interface EmbyPerson {
  Name: string;
  Id: string;
  Role?: string;
  Type: string;
  PrimaryImageTag?: string;
}

interface EmbyMediaStream {
  Index: number;
  Codec?: string;
  Language?: string;
  Title?: string;
  DisplayTitle?: string;
  Type: string;
  Width?: number;
  Height?: number;
  BitDepth?: number;
  RealFrameRate?: number;
  AverageFrameRate?: number;
  VideoRange?: string;
  Channels?: number;
  IsDefault?: boolean;
}

interface EmbyMediaSource {
  Id: string;
  Container?: string;
  Name?: string;
  MediaStreams?: EmbyMediaStream[];
}

interface EmbyItem {
  Id: string;
  Name: string;
  OriginalTitle?: string;
  ProductionYear?: number;
  RunTimeTicks?: number;
  Type: string;
  Overview?: string;
  PremiereDate?: string;
  CommunityRating?: number;
  OfficialRating?: string;
  Genres?: string[];
  ChildCount?: number;
  Container?: string;
  People?: EmbyPerson[];
  MediaStreams?: EmbyMediaStream[];
  MediaSources?: EmbyMediaSource[];
  UserData?: {
    PlaybackPositionTicks?: number;
    PlayedPercentage?: number;
    UnplayedItemCount?: number;
    Played?: boolean;
  };
  CollectionType?: string;
  IndexNumber?: number;
  ParentIndexNumber?: number;
  SeriesId?: string;
  ParentBackdropItemId?: string;
  SeriesName?: string;
}

interface EmbyViewsResponse {
  Items: EmbyItem[];
}

interface EmbyEpisodesResponse {
  Items: EmbyItem[];
}

interface EmbyPlaybackInfoResponse {
  MediaSources: EmbyMediaSource[];
  PlaySessionId?: string;
}

type EmbyItemsPayload = { Items: EmbyItem[] } | EmbyItem[];

const ITEM_LIMIT = 12;

export class EmbyClient {
  private config: EmbyServerConfig | null = null;
  private session: EmbySession | null = null;
  private readonly deviceId = "veyra-desktop";

  setConfig(config: EmbyServerConfig) {
    this.config = {
      ...config,
      serverUrl: this.normalizeUrl(config.serverUrl),
    };
  }

  setSession(session: EmbySession | null) {
    this.session = session
      ? {
          ...session,
          serverUrl: this.normalizeUrl(session.serverUrl),
        }
      : null;
  }

  async login(config: EmbyServerConfig): Promise<EmbySession> {
    this.setConfig(config);

    const response = await fetch(`${this.config?.serverUrl}/Users/AuthenticateByName`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Emby-Authorization": this.buildAuthorizationHeader(),
      },
      body: JSON.stringify({
        Username: config.username,
        Pw: config.password,
      }),
    });

    if (!response.ok) {
      throw new Error("Unable to authenticate with Emby server.");
    }

    const payload = (await response.json()) as EmbyAuthResponse;
    const session: EmbySession = {
      serverUrl: this.config?.serverUrl ?? this.normalizeUrl(config.serverUrl),
      userId: payload.User.Id,
      userName: payload.User.Name,
      accessToken: payload.AccessToken,
    };

    this.setSession(session);
    return session;
  }

  async getHome(): Promise<EmbyHomePayload> {
    if (!this.config || !this.session) {
      return { hero: heroFeature, rails: homeRails };
    }

    try {
      const [resume, latest, views] = await Promise.all([
        this.fetchResumeItems(),
        this.fetchItems(`/Users/${this.session.userId}/Items/Latest?Limit=${ITEM_LIMIT}`),
        this.fetchViews(),
      ]);

      const dynamicRails = await this.fetchViewRails(views);
      const featured = resume[0] ?? latest[0] ?? dynamicRails[0]?.items[0];
      const rails: MediaRail[] = [];

      if (resume.length) rails.push({ id: "continue", title: "继续观看", items: resume });
      if (latest.length) rails.push({ id: "latest", title: "最近加入", items: latest });
      rails.push(...dynamicRails);

      return {
        hero: featured ? this.toHero(featured) : heroFeature,
        rails: rails.length ? rails : homeRails,
      };
    } catch {
      return { hero: heroFeature, rails: homeRails };
    }
  }

  async getLibraryCategories(): Promise<LibraryCategory[]> {
    if (!this.session) return [];

    const views = await this.fetchViews();
    return views.map((view) => ({
      id: view.Id,
      name: view.Name,
      collectionType: view.CollectionType ?? "mixed",
      poster: this.buildImageUrl(view.Id, "Primary"),
      backdrop: this.buildImageUrl(view.Id, "Backdrop"),
      itemCountLabel: this.collectionLabel(view.CollectionType),
    }));
  }

  async getLibraryBrowse(): Promise<LibraryBrowsePayload> {
    const categories = await this.getLibraryCategories();
    if (!this.session) return { categories, rails: [] };

    const [resume, history, categoryRails] = await Promise.all([
      this.fetchResumeItems(),
      this.fetchItems(
        `/Users/${this.session.userId}/Items?Recursive=true&Filters=IsPlayed&SortBy=DatePlayed&SortOrder=Descending&IncludeItemTypes=Movie,Series,Episode&Limit=${ITEM_LIMIT}`,
      ),
      this.fetchLibraryLatestRails(categories),
    ]);

    const continueWatching = resume.length ? resume : history;
    const rails: MediaRail[] = [];

    if (continueWatching.length) {
      rails.push({
        id: "library-continue",
        title: "继续观看",
        items: continueWatching,
      });
    }

    rails.push(...categoryRails);
    return { categories, rails };
  }

  async getLibraryCategoryDetail(categoryId: string): Promise<LibraryCategoryDetail | null> {
    const categories = await this.getLibraryCategories();
    const category = categories.find((entry) => entry.id === categoryId);

    if (!this.session || !category) return null;

    const items = await this.fetchItems(
      `/Users/${this.session.userId}/Items?ParentId=${category.id}&Recursive=true&IncludeItemTypes=Movie,Series&SortBy=SortName&SortOrder=Ascending&Limit=200`,
    );

    return { category, items };
  }

  async getMediaDetail(itemId: string): Promise<MediaDetail | null> {
    if (!this.session) return null;

    const itemResponse = await fetch(
      `${this.session.serverUrl}/Users/${this.session.userId}/Items/${itemId}`,
      { headers: this.buildSessionHeaders() },
    );

    if (!itemResponse.ok) return null;

    const item = (await itemResponse.json()) as EmbyItem;
    const playbackInfo = await this.fetchPlaybackInfo(itemId);
    const mediaSource = playbackInfo?.MediaSources?.[0] ?? item.MediaSources?.[0];
    const streams = mediaSource?.MediaStreams ?? item.MediaStreams ?? [];

    const runtimeMinutes = item.RunTimeTicks ? Math.round(item.RunTimeTicks / 10_000_000 / 60) : 0;
    const year =
      item.ProductionYear ??
      (item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : new Date().getFullYear());

    const seasons = item.Type === "Series" ? await this.fetchSeasons(itemId) : [];
    const defaultSeasonId = seasons[0]?.id;
    const episodes =
      item.Type === "Series" && defaultSeasonId
        ? await this.fetchEpisodes(itemId, defaultSeasonId)
        : [];

    const videoStream = streams.find((stream) => stream.Type === "Video");
    const audioStreams = streams.filter((stream) => stream.Type === "Audio");
    const subtitleStreams = streams.filter((stream) => stream.Type === "Subtitle");

    return {
      id: item.Id,
      title: item.Name,
      originalTitle: item.OriginalTitle,
      overview: item.Overview ?? "暂无简介。",
      year,
      runtime: runtimeMinutes ? `${runtimeMinutes}m` : "未知",
      kind: item.Type === "Episode" ? "episode" : item.Type === "Series" ? "series" : "movie",
      genres: item.Genres ?? [],
      backdrop: this.buildImageUrl(item.Id, "Backdrop"),
      poster: this.buildImageUrl(item.Id, "Primary"),
      logo: this.buildImageUrl(item.Id, "Logo"),
      communityRating: item.CommunityRating,
      officialRating: item.OfficialRating,
      childCount: item.ChildCount,
      durationSecs: item.RunTimeTicks ? Math.floor(item.RunTimeTicks / 10_000_000) : 0,
      resumePositionTicks: item.UserData?.PlaybackPositionTicks ?? 0,
      playedPercentage: item.UserData?.PlayedPercentage
        ? item.UserData.PlayedPercentage / 100
        : undefined,
      people: (item.People ?? [])
        .filter((person) => person.Type === "Actor")
        .map((person) => ({
          id: person.Id,
          name: person.Name,
          role: person.Role,
          type: person.Type,
          image: person.PrimaryImageTag
            ? `${this.session?.serverUrl}/Items/${person.Id}/Images/Primary?tag=${person.PrimaryImageTag}`
            : undefined,
        })),
      technical: {
        container: mediaSource?.Container ?? item.Container,
        video: videoStream
          ? {
              codec: videoStream.Codec,
              displayTitle: videoStream.DisplayTitle,
              width: videoStream.Width,
              height: videoStream.Height,
              bitDepth: videoStream.BitDepth,
              frameRate: videoStream.RealFrameRate ?? videoStream.AverageFrameRate,
              dynamicRange: videoStream.VideoRange,
            }
          : undefined,
        audioTracks: audioStreams.map((stream) => ({
          index: stream.Index,
          codec: stream.Codec,
          displayTitle: stream.DisplayTitle,
          language: stream.Language,
          channels: stream.Channels,
        })),
        subtitleTracks: subtitleStreams.map((stream) => ({
          index: stream.Index,
          codec: stream.Codec,
          displayTitle: stream.DisplayTitle,
          language: stream.Language,
          title: stream.Title,
          isDefault: stream.IsDefault,
        })),
      },
      seasons,
      episodes,
    };
  }

  async getPlaybackSource(itemId: string): Promise<PlaybackSource | null> {
    if (!this.session) return null;

    const [itemResponse, playbackInfo] = await Promise.all([
      fetch(`${this.session.serverUrl}/Users/${this.session.userId}/Items/${itemId}`, {
        headers: this.buildSessionHeaders(),
      }),
      this.fetchPlaybackInfo(itemId),
    ]);

    if (!itemResponse.ok || !playbackInfo?.MediaSources?.length) return null;

    const item = (await itemResponse.json()) as EmbyItem;
    const source = playbackInfo.MediaSources[0];
    const videoStream = source.MediaStreams?.find((stream) => stream.Type === "Video");
    const audioStreams = source.MediaStreams?.filter((stream) => stream.Type === "Audio") ?? [];
    const subtitleStreams = source.MediaStreams?.filter((stream) => stream.Type === "Subtitle") ?? [];
    const nextItem = item.Type === "Episode" ? await this.fetchNextEpisode(item) : null;

    return {
      itemId,
      title: item.Name,
      mediaSourceId: source.Id,
      playSessionId: playbackInfo.PlaySessionId ?? "",
      serverUrl: this.session.serverUrl,
      accessToken: this.session.accessToken,
      durationSecs: item.RunTimeTicks ? Math.floor(item.RunTimeTicks / 10_000_000) : 0,
      resumePositionTicks: item.UserData?.PlaybackPositionTicks ?? 0,
      streamUrl: `${this.session.serverUrl}/Videos/${itemId}/stream.${source.Container ?? "mkv"}?static=true&MediaSourceId=${source.Id}&api_key=${this.session.accessToken}`,
      subtitleTracks: subtitleStreams.map((stream) => ({
        id: String(stream.Index),
        label: stream.Title ?? stream.DisplayTitle ?? "字幕",
      })),
      audioTracks: audioStreams.map((stream) => ({
        id: String(stream.Index),
        label: stream.DisplayTitle ?? stream.Codec ?? "音轨",
      })),
      supportsHdr: (videoStream?.VideoRange ?? "").toUpperCase() === "HDR",
      poster: this.buildImageUrl(itemId, "Primary"),
      backdrop: this.buildImageUrl(itemId, "Backdrop"),
      container: source.Container,
      videoLabel: videoStream?.DisplayTitle ?? videoStream?.Codec,
      nextItemId: nextItem?.Id,
      nextItemTitle: nextItem?.Name,
    };
  }

  private async fetchNextEpisode(item: EmbyItem): Promise<EmbyItem | null> {
    if (
      !this.session ||
      item.Type !== "Episode" ||
      !item.ParentIndexNumber ||
      !item.SeriesId ||
      !item.IndexNumber
    ) {
      return null;
    }

    const response = await fetch(
      `${this.session.serverUrl}/Users/${this.session.userId}/Items?SeriesId=${item.SeriesId}&ParentIndexNumber=${item.ParentIndexNumber}&IncludeItemTypes=Episode&SortBy=IndexNumber&SortOrder=Ascending&Limit=200`,
      { headers: this.buildSessionHeaders() },
    );

    if (!response.ok) return null;

    const payload = (await response.json()) as { Items: EmbyItem[] };
    return payload.Items.find((episode) => (episode.IndexNumber ?? 0) === item.IndexNumber! + 1) ?? null;
  }

  private async fetchResumeItems(): Promise<MediaCard[]> {
    if (!this.session) return [];

    const params = new URLSearchParams({
      Recursive: "true",
      MediaTypes: "Video",
      Fields:
        "BasicSyncInfo,CanDelete,CanDownload,PrimaryImageAspectRatio,ProgramPrimaryImageAspectRatio,ProductionYear,Status,EndDate",
      ImageTypeLimit: "1",
      EnableImageTypes: "Primary,Backdrop,Thumb",
      Limit: String(ITEM_LIMIT),
      "X-Emby-Client": "Emby Web",
      "X-Emby-Device-Name": "Chrome Windows",
      "X-Emby-Device-Id": this.deviceId,
      "X-Emby-Client-Version": "4.9.3.0",
      "X-Emby-Token": this.session.accessToken,
      "X-Emby-Language": "zh-cn",
    });

    const response = await fetch(
      `${this.session.serverUrl}/emby/Users/${this.session.userId}/Items/Resume?${params.toString()}`,
      { headers: this.buildSessionHeaders() },
    );

    if (!response.ok) return [];

    const payload = (await response.json()) as { Items: EmbyItem[] };
    return payload.Items.map((item) => this.toCard(item));
  }

  private async fetchViews(): Promise<EmbyItem[]> {
    if (!this.session) return [];

    const response = await fetch(`${this.session.serverUrl}/Users/${this.session.userId}/Views`, {
      headers: this.buildSessionHeaders(),
    });

    if (!response.ok) return [];

    const payload = (await response.json()) as EmbyViewsResponse;
    return payload.Items.filter((view) => ["movies", "tvshows"].includes(view.CollectionType ?? ""));
  }

  private async fetchViewRails(views: EmbyItem[]): Promise<MediaRail[]> {
    const rails = await Promise.all(
      views.map(async (view) => {
        const items = await this.fetchItems(
          `/Users/${this.session?.userId}/Items?ParentId=${view.Id}&Recursive=true&IncludeItemTypes=Movie,Series&SortBy=DateCreated,SortName&SortOrder=Descending&Limit=${ITEM_LIMIT}`,
        );
        return { id: `view-${view.Id}`, title: view.Name, items } satisfies MediaRail;
      }),
    );

    return rails.filter((rail) => rail.items.length > 0);
  }

  private async fetchLibraryLatestRails(categories: LibraryCategory[]): Promise<MediaRail[]> {
    const rails = await Promise.all(
      categories.map(async (category) => {
        const items = await this.fetchItems(
          `/Users/${this.session?.userId}/Items?ParentId=${category.id}&Recursive=true&IncludeItemTypes=Movie,Series&SortBy=DateCreated,SortName&SortOrder=Descending&Limit=${ITEM_LIMIT}`,
        );
        return {
          id: `library-latest-${category.id}`,
          title: `${category.name} · 最新加入`,
          items,
        } satisfies MediaRail;
      }),
    );

    return rails.filter((rail) => rail.items.length > 0);
  }

  private async fetchPlaybackInfo(itemId: string): Promise<EmbyPlaybackInfoResponse | null> {
    if (!this.session) return null;

    const response = await fetch(
      `${this.session.serverUrl}/Items/${itemId}/PlaybackInfo?UserId=${this.session.userId}`,
      { method: "POST", headers: this.buildSessionHeaders() },
    );

    if (!response.ok) return null;

    return (await response.json()) as EmbyPlaybackInfoResponse;
  }

  private async fetchSeasons(seriesId: string) {
    if (!this.session) return [];

    const response = await fetch(
      `${this.session.serverUrl}/Shows/${seriesId}/Seasons?UserId=${this.session.userId}`,
      { headers: this.buildSessionHeaders() },
    );

    if (!response.ok) return [];

    const payload = (await response.json()) as EmbyEpisodesResponse;
    return payload.Items.map((season) => ({
      id: season.Id,
      name: season.Name,
      indexNumber: season.IndexNumber,
    }));
  }

  private async fetchEpisodes(seriesId: string, seasonId: string) {
    if (!this.session) return [];

    const response = await fetch(
      `${this.session.serverUrl}/Shows/${seriesId}/Episodes?UserId=${this.session.userId}&SeasonId=${seasonId}`,
      { headers: this.buildSessionHeaders() },
    );

    if (!response.ok) return [];

    const payload = (await response.json()) as EmbyEpisodesResponse;
    return payload.Items.map((episode) => ({
      id: episode.Id,
      title: episode.Name,
      overview: episode.Overview,
      runtime: episode.RunTimeTicks ? `${Math.round(episode.RunTimeTicks / 10_000_000 / 60)}m` : "未知",
      indexNumber: episode.IndexNumber,
      seasonIndexNumber: episode.ParentIndexNumber,
      played: episode.UserData?.Played,
      poster: this.buildImageUrl(episode.Id, "Primary"),
      resumePositionTicks: episode.UserData?.PlaybackPositionTicks ?? 0,
      playedPercentage: episode.UserData?.PlayedPercentage
        ? episode.UserData.PlayedPercentage / 100
        : undefined,
    }));
  }

  private async fetchItems(path: string): Promise<MediaCard[]> {
    if (!this.session) return [];

    const response = await fetch(`${this.session.serverUrl}${path}`, {
      headers: this.buildSessionHeaders(),
    });

    if (!response.ok) {
      throw new Error("Failed to load Emby items.");
    }

    const payload = (await response.json()) as EmbyItemsPayload;
    const items = Array.isArray(payload) ? payload : payload.Items;

    return items
      .filter((item) => ["Movie", "Series", "Episode"].includes(item.Type))
      .map((item) => this.toCard(item));
  }

  private toCard(item: EmbyItem): MediaCard {
    const runtimeMinutes = item.RunTimeTicks ? Math.round(item.RunTimeTicks / 10_000_000 / 60) : 0;
    const year =
      item.ProductionYear ??
      (item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : new Date().getFullYear());

    const backdropId =
      item.Type === "Episode" ? item.ParentBackdropItemId || item.SeriesId || item.Id : item.Id;
    const title = item.Type === "Episode" ? item.SeriesName || item.Name : item.Name;
    const subtitle =
      item.Type === "Episode" && item.ParentIndexNumber !== undefined && item.IndexNumber !== undefined
        ? `S${item.ParentIndexNumber}:E${item.IndexNumber} · ${item.Name}`
        : item.Type === "Episode"
          ? item.Name
          : "来自 Emby";

    return {
      id: item.Id,
      title,
      subtitle,
      year,
      runtime: runtimeMinutes ? `${runtimeMinutes}m` : "未知",
      kind: item.Type === "Episode" ? "episode" : item.Type === "Series" ? "series" : "movie",
      poster: this.buildImageUrl(item.Id, "Primary"),
      backdrop: this.buildImageUrl(backdropId, "Backdrop"),
      progress: item.UserData?.PlayedPercentage ? item.UserData.PlayedPercentage / 100 : undefined,
    };
  }

  private toHero(item: MediaCard): HeroFeature {
    return {
      ...item,
      subtitle: item.progress ? `从 ${Math.round(item.progress * 100)}% 继续` : "立即播放",
      overview: "直接来自你的 Emby 服务器，并以 Veyra 的影院风格重新组织展示。",
      tags: ["Emby 同步", "真实媒体库", "影院界面"],
    };
  }

  private buildImageUrl(itemId: string, imageType: "Primary" | "Backdrop" | "Logo") {
    if (!this.session) return heroFeature.poster;
    return `${this.session.serverUrl}/Items/${itemId}/Images/${imageType}?maxHeight=900&quality=90`;
  }

  private collectionLabel(collectionType?: string) {
    switch (collectionType) {
      case "movies":
        return "电影库";
      case "tvshows":
        return "剧集库";
      case "livetv":
        return "直播频道";
      default:
        return "媒体库";
    }
  }

  private buildSessionHeaders() {
    return {
      "X-Emby-Token": this.session?.accessToken ?? "",
      "X-Emby-Authorization": this.buildAuthorizationHeader(),
    };
  }

  private buildAuthorizationHeader() {
    return `MediaBrowser Client="Veyra", Device="Windows Desktop", DeviceId="${this.deviceId}", Version="0.1.0"`;
  }

  private normalizeUrl(url: string) {
    const trimmed = url.trim();
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed.replace(/^\/+/, "")}`;
    return normalized.replace(/\/+$/, "");
  }

  async reportPlaybackStart(itemId: string, mediaSourceId: string, playSessionId: string): Promise<void> {
    if (!this.session) return;
    const response = await fetch(`${this.session.serverUrl}/Sessions/Playing`, {
      method: "POST",
      headers: {
        ...this.buildSessionHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ItemId: itemId,
        MediaSourceId: mediaSourceId,
        PlaySessionId: playSessionId,
        PlayMethod: "DirectStream",
        PositionTicks: 0,
        CanSeek: true,
        IsMuted: false,
        IsPaused: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to report playback start: ${response.status}`);
    }
  }

  async reportPlaybackProgress(
    itemId: string,
    mediaSourceId: string,
    playSessionId: string,
    positionTicks: number,
    isPaused = false,
  ): Promise<void> {
    if (!this.session) return;
    const response = await fetch(`${this.session.serverUrl}/Sessions/Playing/Progress`, {
      method: "POST",
      headers: {
        ...this.buildSessionHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ItemId: itemId,
        MediaSourceId: mediaSourceId,
        PlaySessionId: playSessionId,
        PlayMethod: "DirectStream",
        PositionTicks: positionTicks,
        CanSeek: true,
        IsPaused: isPaused,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to report playback progress: ${response.status}`);
    }
  }

  async reportPlaybackStopped(
    itemId: string,
    mediaSourceId: string,
    playSessionId: string,
    positionTicks: number,
  ): Promise<void> {
    if (!this.session) return;
    const response = await fetch(`${this.session.serverUrl}/Sessions/Playing/Stopped`, {
      method: "POST",
      headers: {
        ...this.buildSessionHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ItemId: itemId,
        MediaSourceId: mediaSourceId,
        PlaySessionId: playSessionId,
        PlayMethod: "DirectStream",
        PositionTicks: positionTicks,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to report playback stopped: ${response.status}`);
    }
  }
}

export const embyClient = new EmbyClient();
