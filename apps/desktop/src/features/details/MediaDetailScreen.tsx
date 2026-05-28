import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronLeft,
  Languages,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Star,
  Volume2,
} from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { useMediaDetail } from "@/features/details/useMediaDetail";
import { usePlaybackSource } from "@/features/playback/usePlaybackSource";
import { playerBridge } from "@veyra/player-bridge";
import { isTauriRuntime } from "@/lib/tauri";
import { queryClient } from "@/lib/query-client";
import { embyClient } from "@veyra/emby-client";

const IS_TAURI = isTauriRuntime();

function fmtTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MediaDetailScreen() {
  const params = useParams();
  const itemId = params.itemId ?? "";
  const { data } = useMediaDetail(itemId);
  const navigate = useNavigate();
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>("");
  const [playingItemId, setPlayingItemId] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const currentTimeRef = useRef(0);
  const [selectedAudioTrackIndex, setSelectedAudioTrackIndex] = useState<string>("");
  const [selectedSubtitleTrackIndex, setSelectedSubtitleTrackIndex] = useState<string>("");

  const { data: playbackSource, isFetching: sourceLoading } = usePlaybackSource(
    playingItemId ?? "",
    { enabled: !!playingItemId },
  );

  useEffect(() => {
    if (!playingItemId || !playbackSource || !IS_TAURI) return;

    setIsLaunching(true);
    playerBridge
      .load({
        ...playbackSource,
        preferredAudioTrack: selectedAudioTrackIndex || null,
        preferredSubtitleTrack:
          selectedSubtitleTrackIndex === "-1" ? null : selectedSubtitleTrackIndex || null,
      })
      .then(() => {
        embyClient
          .reportPlaybackStart(
            playbackSource.itemId,
            playbackSource.mediaSourceId,
            playbackSource.playSessionId,
          )
          .catch(() => {});
      })
      .catch(() => {})
      .finally(() => setIsLaunching(false));
  }, [playbackSource, playingItemId]);

  useEffect(() => {
    if (!IS_TAURI) return;

    let unlisten: (() => void) | null = null;

    listen<{ itemId: string; positionSecs: number; positionTicks?: number }>(
      "player://stopped",
      async (event) => {
        const { itemId: stoppedItemId, positionSecs, positionTicks } = event.payload;
        const finalSecs = positionSecs > 0 ? positionSecs : currentTimeRef.current;
        const finalTicks = positionTicks ?? Math.round(finalSecs * 10_000_000);

        if (playbackSource && stoppedItemId === playbackSource.itemId) {
          await embyClient
            .reportPlaybackStopped(
              stoppedItemId,
              playbackSource.mediaSourceId,
              playbackSource.playSessionId,
              finalTicks,
            )
            .catch(() => {});

          await Promise.allSettled([
            queryClient.invalidateQueries({ queryKey: ["media-detail", stoppedItemId] }),
            queryClient.invalidateQueries({ queryKey: ["media-detail", itemId] }),
            queryClient.invalidateQueries({ queryKey: ["playback-source", stoppedItemId] }),
            queryClient.invalidateQueries({ queryKey: ["home-feed"] }),
            queryClient.invalidateQueries({ queryKey: ["library-browse"] }),
          ]);
        }

        setPlayingItemId(null);
      },
    )
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [itemId, playbackSource]);

  useEffect(() => {
    if (!playingItemId) return;
    const id = window.setInterval(() => {
      currentTimeRef.current += 1;
    }, 1000);
    return () => window.clearInterval(id);
  }, [playingItemId]);

  const visibleEpisodes = useMemo(() => {
    if (!data) return [];
    const effectiveSeasonId = selectedSeasonId || data.seasons[0]?.id || "";
    if (!effectiveSeasonId || !data.seasons.length) return data.episodes;
    const selectedSeason = data.seasons.find((season) => season.id === effectiveSeasonId);
    if (!selectedSeason?.indexNumber) return data.episodes;
    return data.episodes.filter(
      (episode) => episode.seasonIndexNumber === selectedSeason.indexNumber,
    );
  }, [data, selectedSeasonId]);

  const endTimeText = useMemo(() => {
    if (!data?.durationSecs) return "";
    const now = new Date();
    const end = new Date(now.getTime() + data.durationSecs * 1000);
    return `结束于 ${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
  }, [data?.durationSecs]);

  const formattedRuntime = useMemo(() => {
    if (!data?.durationSecs) return "";
    const totalMinutes = Math.floor(data.durationSecs / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}小时${minutes}分钟` : `${minutes}分钟`;
  }, [data?.durationSecs]);

  if (!data) {
    return <main className="route-loading">详情加载中...</main>;
  }

  const effectiveSeasonId = selectedSeasonId || data.seasons[0]?.id || "";

  function handlePlay(targetItemId: string) {
    if (isLaunching) return;
    setPlayingItemId(targetItemId);
  }

  const mainPlayTarget = data.kind === "series" ? data.episodes[0]?.id ?? itemId : itemId;
  const isPlayingMain = playingItemId === mainPlayTarget && (sourceLoading || isLaunching);
  const resumeSecs = (data.resumePositionTicks ?? 0) / 10_000_000;
  const hasResume = resumeSecs > 5;

  return (
    <main
      className="detail-layout"
      style={
        data.backdrop
          ? {
              backgroundImage: `linear-gradient(to bottom, rgba(4, 8, 18, 0) 30%, rgba(4, 8, 18, 0.92) 80%, rgba(4, 8, 18, 1) 100%), radial-gradient(circle at 80% 20%, rgba(4, 8, 18, 0.1) 0%, rgba(4, 8, 18, 0.85) 60%, rgba(4, 8, 18, 1) 100%), url(${data.backdrop})`,
              backgroundSize: "100% auto",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "top center",
            }
          : undefined
      }
    >
      <section className="detail-hero">
        <button className="back-link" onClick={() => navigate(-1)} type="button">
          <ChevronLeft size={18} />
          返回
        </button>

        <div className="detail-hero-grid">
          <div className="detail-poster" style={{ backgroundImage: `url(${data.poster})` }} />

          <div className="detail-copy">
            <div className="library-kicker">
              {data.kind === "movie" ? "电影" : data.kind === "series" ? "剧集" : "内容"}
            </div>
            <h1>{data.title}</h1>
            {data.originalTitle && data.originalTitle !== data.title ? (
              <div className="detail-original-title">{data.originalTitle}</div>
            ) : null}

            <div className="detail-meta">
              {data.communityRating ? (
                <span className="meta-rating">
                  <Star size={14} fill="currentColor" />
                  {data.communityRating.toFixed(1)}
                </span>
              ) : null}
              <span className="meta-year">{data.year}</span>
              {formattedRuntime ? <span className="meta-duration">{formattedRuntime}</span> : null}
              {data.officialRating ? <span className="meta-badge">{data.officialRating}</span> : null}
              {data.genres.length ? <span className="meta-genres">{data.genres.join(" / ")}</span> : null}
              {endTimeText ? <span className="meta-end-time">{endTimeText}</span> : null}
            </div>

            <p>{data.overview}</p>

            <div className="detail-actions">
              <button
                className={`play-hero-btn${isPlayingMain ? " launching" : ""}${hasResume ? " resume" : ""}`}
                disabled={isPlayingMain}
                onClick={() => handlePlay(mainPlayTarget)}
                style={
                  hasResume && data.durationSecs > 0
                    ? {
                        ["--resume-progress" as string]: `${Math.min(
                          (resumeSecs / data.durationSecs) * 100,
                          100,
                        )}%`,
                      }
                    : undefined
                }
                type="button"
              >
                {isPlayingMain ? (
                  <Loader2 className="spin" size={20} />
                ) : hasResume ? (
                  <RotateCcw size={18} />
                ) : (
                  <Play fill="currentColor" size={20} />
                )}
                <span>{isPlayingMain ? "启动中…" : hasResume ? "继续播放" : "播放"}</span>
                {hasResume ? <span className="play-resume-time">({fmtTime(resumeSecs)})</span> : null}
              </button>

              <button className="secondary-button">
                <Plus size={18} />
                收藏
              </button>
            </div>
          </div>
        </div>
      </section>

      {playingItemId && !sourceLoading && !isLaunching ? (
        <div className="floating-playing-badge">
          <span className="now-playing-dot" />
          mpv 播放中
        </div>
      ) : null}

      <section className="detail-section-grid">
        <div className="detail-panel spec-panel">
          <div className="panel-title">媒体信息</div>
          <div className="spec-list">
            <div className="spec-row">
              <span>封装格式</span>
              <strong>{data.technical.container ?? "未知"}</strong>
            </div>
            <div className="spec-row">
              <span>视频格式</span>
              <strong>{data.technical.video?.displayTitle ?? data.technical.video?.codec ?? "未知"}</strong>
            </div>
            <div className="spec-row">
              <span>分辨率</span>
              <strong>
                {data.technical.video?.width && data.technical.video?.height
                  ? `${data.technical.video.width} × ${data.technical.video.height}`
                  : "未知"}
              </strong>
            </div>
            <div className="spec-row">
              <span>动态范围</span>
              <strong>{data.technical.video?.dynamicRange ?? "未知"}</strong>
            </div>
            <div className="spec-row">
              <span>帧率</span>
              <strong>
                {data.technical.video?.frameRate
                  ? `${data.technical.video.frameRate.toFixed(2)} fps`
                  : "未知"}
              </strong>
            </div>
          </div>
        </div>

        <div className="detail-panel settings-panel">
          <div className="panel-title">播放设置</div>

          <div className="setting-field">
            <label className="setting-label">
              <Volume2 size={16} />
              <span>音频轨道</span>
            </label>
            <div className="select-wrapper">
              {data.technical.audioTracks.length ? (
                <select
                  className="track-select"
                  onChange={(event) => setSelectedAudioTrackIndex(event.target.value)}
                  value={selectedAudioTrackIndex || String(data.technical.audioTracks[0]?.index ?? "")}
                >
                  {data.technical.audioTracks.map((track) => (
                    <option key={`audio-${track.index}`} value={track.index}>
                      {track.displayTitle ?? track.codec ?? "音轨"} ({track.language ?? "未知语言"})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="empty-note">暂无音轨信息。</div>
              )}
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-label">
              <Languages size={16} />
              <span>字幕选择</span>
            </label>
            <div className="select-wrapper">
              {data.technical.subtitleTracks.length ? (
                <select
                  className="track-select"
                  onChange={(event) => setSelectedSubtitleTrackIndex(event.target.value)}
                  value={
                    selectedSubtitleTrackIndex ||
                    String(
                      data.technical.subtitleTracks.find((track) => track.isDefault)?.index ??
                        data.technical.subtitleTracks[0]?.index ??
                        "",
                    )
                  }
                >
                  <option value="-1">关闭字幕</option>
                  {data.technical.subtitleTracks.map((track) => (
                    <option key={`subtitle-${track.index}`} value={track.index}>
                      {track.title ?? track.displayTitle ?? "字幕"} ({track.language ?? "未知语言"})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="empty-note">暂无字幕信息。</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {data.kind === "series" ? (
        <section className="detail-panel season-panel">
          <div className="panel-title">季度与剧集</div>
          <div className="season-tabs">
            {data.seasons.map((season) => {
              const active = (effectiveSeasonId || data.seasons[0]?.id) === season.id;
              return (
                <button
                  className={active ? "season-tab active" : "season-tab"}
                  key={season.id}
                  onClick={() => setSelectedSeasonId(season.id)}
                  type="button"
                >
                  {season.name}
                </button>
              );
            })}
          </div>

          <div className="episode-list">
            {visibleEpisodes.map((episode) => {
              const isPlayingEp = playingItemId === episode.id && (sourceLoading || isLaunching);
              const epResumeSecs = (episode.resumePositionTicks ?? 0) / 10_000_000;
              const hasEpResume = epResumeSecs > 5;

              return (
                <button
                  className="episode-link"
                  disabled={isPlayingEp}
                  key={episode.id}
                  onClick={() => handlePlay(episode.id)}
                  type="button"
                >
                  <article className="episode-item">
                    <div className="episode-thumb" style={{ backgroundImage: `url(${episode.poster})` }}>
                      <div className="episode-play-icon">
                        {isPlayingEp ? (
                          <Loader2 className="spin" size={22} />
                        ) : hasEpResume ? (
                          <RotateCcw size={18} />
                        ) : (
                          <Play fill="currentColor" size={22} />
                        )}
                      </div>
                      {(episode.playedPercentage ?? 0) > 0 ? (
                        <div
                          className="episode-progress-bar"
                          style={{ width: `${Math.min((episode.playedPercentage ?? 0) * 100, 100)}%` }}
                        />
                      ) : null}
                    </div>
                    <div className="episode-copy">
                      <h3>
                        E{String(episode.indexNumber ?? 0).padStart(2, "0")} {episode.title}
                      </h3>
                      <p>{episode.overview ?? "暂无本集简介。"}</p>
                    </div>
                    <div className="episode-meta">
                      <span>{episode.runtime}</span>
                      <span>{episode.played ? "已看" : hasEpResume ? `续播 ${fmtTime(epResumeSecs)}` : "未看"}</span>
                    </div>
                  </article>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {data.people.length ? (
        <section className="detail-panel cast-panel">
          <div className="panel-title">演员表</div>
          <div className="cast-grid">
            {data.people.map((person) => (
              <article className="cast-card" key={person.id}>
                <div
                  className="cast-avatar"
                  style={person.image ? { backgroundImage: `url(${person.image})` } : undefined}
                />
                <div className="cast-name">{person.name}</div>
                <div className="cast-role">{person.role ?? person.type}</div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
