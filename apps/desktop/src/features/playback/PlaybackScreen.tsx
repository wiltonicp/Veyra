import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronLeft,
  Maximize,
  Pause,
  Play,
  SkipForward,
  Subtitles,
  Volume2,
  X,
} from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { usePlaybackSource } from "@/features/playback/usePlaybackSource";
import { playerBridge } from "@veyra/player-bridge";
import { isTauriRuntime } from "@/lib/tauri";
import { queryClient } from "@/lib/query-client";
import { embyClient } from "@veyra/emby-client";

const IS_TAURI = isTauriRuntime();

export function PlaybackScreen() {
  const params = useParams();
  const navigate = useNavigate();
  const itemId = params.itemId ?? "";
  const { data } = usePlaybackSource(itemId);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const mpvLoadedRef = useRef(false);
  const localTimerRef = useRef<number | null>(null);
  const progressReportCountRef = useRef(0);

  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null | undefined>(undefined);
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [showControls, setShowControls] = useState(true);

  const activeAudioId = selectedAudioId ?? data?.audioTracks[0]?.id ?? null;
  const activeSubtitleId =
    selectedSubtitleId === undefined
      ? (data?.subtitleTracks[0]?.id ?? null)
      : selectedSubtitleId;

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!data || !IS_TAURI || mpvLoadedRef.current) return;
    mpvLoadedRef.current = true;

    if (data.durationSecs > 0) {
      setDuration(data.durationSecs);
    }

    const resumeSecs = Math.floor((data.resumePositionTicks ?? 0) / 10_000_000);
    if (resumeSecs > 0) {
      setCurrentTime(resumeSecs);
    }

    playerBridge.load(data).catch(() => {});
    embyClient
      .reportPlaybackStart(data.itemId, data.mediaSourceId, data.playSessionId)
      .catch(() => {});
  }, [data]);

  useEffect(() => {
    if (!IS_TAURI) return;

    let unlisten: (() => void) | null = null;

    listen<{ positionSecs: number; positionTicks: number }>("player://progress", (event) => {
      const { positionSecs, positionTicks } = event.payload;
      setCurrentTime(positionSecs);

      progressReportCountRef.current += 1;
      if (progressReportCountRef.current % 6 === 0 && data) {
        embyClient
          .reportPlaybackProgress(
            data.itemId,
            data.mediaSourceId,
            data.playSessionId,
            positionTicks,
          )
          .catch(() => {});
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [data]);

  useEffect(() => {
    if (!IS_TAURI) return;

    let unlisten: (() => void) | null = null;

    listen<{ itemId: string; positionSecs: number; positionTicks: number }>("player://stopped", async (event) => {
      const currentData = data;
      const mediaSourceId = currentData?.mediaSourceId ?? "";
      if (mediaSourceId && currentData) {
        try {
          await embyClient.reportPlaybackStopped(
            event.payload.itemId,
            mediaSourceId,
            currentData.playSessionId,
            event.payload.positionTicks,
          );
        } finally {
          await Promise.allSettled([
            queryClient.invalidateQueries({ queryKey: ["media-detail", event.payload.itemId] }),
            queryClient.invalidateQueries({ queryKey: ["playback-source", event.payload.itemId] }),
            queryClient.invalidateQueries({ queryKey: ["home-feed"] }),
            queryClient.invalidateQueries({ queryKey: ["library-browse"] }),
          ]);
        }
      }
      navigate(-1);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [data?.mediaSourceId, navigate]);

  useEffect(() => {
    if (!IS_TAURI) return;

    let unlisten: (() => void) | null = null;
    playerBridge
      .onStateChange?.((state) => {
        setPlaying(state.playing);
        if (Number.isFinite(state.currentTime) && state.currentTime > 0) {
          setCurrentTime(state.currentTime);
        }
        if (Number.isFinite(state.duration) && state.duration > 0) {
          setDuration(state.duration);
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!IS_TAURI) return;

    if (playing) {
      localTimerRef.current = window.setInterval(() => {
        setCurrentTime((t) => t + 0.5);
      }, 500);
    } else if (localTimerRef.current !== null) {
      window.clearInterval(localTimerRef.current);
      localTimerRef.current = null;
    }

    return () => {
      if (localTimerRef.current !== null) {
        window.clearInterval(localTimerRef.current);
        localTimerRef.current = null;
      }
    };
  }, [playing]);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleJump(-10);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleJump(10);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        handleVolumeChange(Math.min(1, volume + 0.05));
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        handleVolumeChange(Math.max(0, volume - 0.05));
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        toggleFullscreen();
      } else if (event.key === " ") {
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "Escape") {
        setShowControls(true);
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [volume, duration, playing, currentTime]);

  function resetHideTimer() {
    setShowControls(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setShowControls(false);
    }, 2800);
  }

  function togglePlayback() {
    resetHideTimer();
    if (playing) {
      playerBridge.pause().catch(() => {});
      setPlaying(false);
    } else {
      playerBridge.play().catch(() => {});
      setPlaying(true);
    }
  }

  function handleSeek(value: number) {
    resetHideTimer();
    const clamped = Math.min(Math.max(0, value), duration || 0);
    setCurrentTime(clamped);
    playerBridge.seek(clamped).catch(() => {});
  }

  function handleJump(seconds: number) {
    handleSeek(currentTime + seconds);
  }

  function handleVolumeChange(value: number) {
    resetHideTimer();
    setVolume(value);
  }

  function handleSelectAudio(trackId: string, mpvAid: number) {
    setSelectedAudioId(trackId);
    playerBridge.setAudioTrack(String(mpvAid)).catch(() => {});
  }

  function handleSelectSubtitle(trackId: string | null, mpvSid: number | null) {
    setSelectedSubtitleId(trackId);
    playerBridge.setSubtitleTrack(mpvSid !== null ? String(mpvSid) : "no").catch(() => {});
  }

  async function toggleFullscreen() {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await container.requestFullscreen().catch(() => {});
    }
    resetHideTimer();
  }

  function formatTime(seconds: number) {
    if (!Number.isFinite(seconds)) return "00:00";
    const total = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  if (!data) {
    return <main className="route-loading">播放器准备中...</main>;
  }

  return (
    <main className="player-window" onMouseMove={resetHideTimer} ref={containerRef}>
      <div className="player-video" style={{ background: "#000" }} />

      <button
        className={showControls ? "floating-close visible" : "floating-close"}
        onClick={() => navigate(-1)}
        type="button"
      >
        <X size={18} />
        关闭
      </button>

      <div className={showControls ? "player-controls visible" : "player-controls"}>
        <div className="player-top-meta">
          <div className="player-title-block">
            <div className="player-title">{data.title}</div>
            <div className="player-meta">
              <span>{data.container ?? "未知封装"}</span>
              <span>{data.videoLabel ?? "未知视频格式"}</span>
              <span>{data.supportsHdr ? "HDR" : "SDR"}</span>
            </div>
          </div>
        </div>

        <div className="player-bottom-bar">
          <input
            className="player-progress"
            max={duration || 0}
            min={0}
            onChange={(event) => handleSeek(Number(event.target.value))}
            step="0.5"
            type="range"
            value={Math.min(currentTime, duration || 0)}
          />

          <div className="player-control-row">
            <div className="player-main-actions">
              <button className="player-action" onClick={() => navigate(-1)} type="button">
                <ChevronLeft size={18} />
              </button>
              <button className="player-action" onClick={() => handleJump(-10)} type="button">
                -10s
              </button>
              <button className="player-action primary" onClick={togglePlayback} type="button">
                {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
              </button>
              <button className="player-action" onClick={() => handleJump(10)} type="button">
                +10s
              </button>
              <button
                className="player-action"
                disabled={!data.nextItemId}
                onClick={() => data.nextItemId && navigate(`/play/${data.nextItemId}`)}
                type="button"
              >
                <SkipForward size={18} />
              </button>
              <button className="player-action" onClick={toggleFullscreen} type="button">
                <Maximize size={18} />
              </button>
            </div>

            <div className="player-time-display">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>

            <div className="player-side-actions">
              <div className="player-volume">
                <Volume2 size={16} />
                <input
                  className="player-volume-slider"
                  max={1}
                  min={0}
                  onChange={(event) => handleVolumeChange(Number(event.target.value))}
                  step="0.01"
                  type="range"
                  value={volume}
                />
              </div>

              <div className="player-select-group">
                <div className="player-select-label">
                  <Subtitles size={14} />
                  字幕
                </div>
                <div className="player-chip-row">
                  {data.subtitleTracks.length ? (
                    <>
                      {data.subtitleTracks.map((track, i) => (
                        <button
                          className={activeSubtitleId === track.id ? "player-chip active" : "player-chip"}
                          key={track.id}
                          onClick={() => handleSelectSubtitle(track.id, i + 1)}
                          type="button"
                        >
                          {track.label}
                        </button>
                      ))}
                      <button
                        className={activeSubtitleId === null ? "player-chip active" : "player-chip"}
                        onClick={() => handleSelectSubtitle(null, null)}
                        type="button"
                      >
                        关闭
                      </button>
                    </>
                  ) : (
                    <span className="player-empty">无字幕</span>
                  )}
                </div>
              </div>

              <div className="player-select-group">
                <div className="player-select-label">
                  <Volume2 size={14} />
                  音轨
                </div>
                <div className="player-chip-row">
                  {data.audioTracks.map((track, i) => (
                    <button
                      className={activeAudioId === track.id ? "player-chip active" : "player-chip"}
                      key={track.id}
                      onClick={() => handleSelectAudio(track.id, i + 1)}
                      type="button"
                    >
                      {track.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {data.nextItemTitle ? (
            <div className="player-next-hint">下一集：{data.nextItemTitle}</div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
