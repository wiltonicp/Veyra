import type { PlaybackSource } from "@veyra/types";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauriRuntime } from "../../../apps/desktop/src/lib/tauri";

export interface PlayerState {
  playing: boolean;
  currentTime: number;
  duration: number;
  subtitleTrack?: string;
  audioTrack?: string;
  hdrActive: boolean;
  backend?: string;
  sourceTitle?: string;
  error?: string;
}

export interface PlayerEnvironment {
  mpvAvailable: boolean;
  backend: string;
  detail: string;
}

export interface PlayerBridge {
  environment(): Promise<PlayerEnvironment>;
  load(source: PlaybackSource): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(seconds: number): Promise<void>;
  stop(): Promise<void>;
  getState(): Promise<PlayerState>;
  setAudioTrack(trackId: string): Promise<void>;
  setSubtitleTrack(trackId: string): Promise<void>;
  onStateChange?(listener: (state: PlayerState) => void): Promise<UnlistenFn>;
}

export class MockPlayerBridge implements PlayerBridge {
  async environment(): Promise<PlayerEnvironment> {
    return {
      mpvAvailable: false,
      backend: "mock",
      detail: "当前是网页预览模式，尚未连接桌面播放器。",
    };
  }

  async load(_source: PlaybackSource): Promise<void> {}
  async play(): Promise<void> {}
  async pause(): Promise<void> {}
  async seek(_seconds: number): Promise<void> {}
  async stop(): Promise<void> {}

  async getState(): Promise<PlayerState> {
    return {
      playing: false,
      currentTime: 0,
      duration: 0,
      hdrActive: false,
      backend: "mock",
    };
  }

  async setAudioTrack(_trackId: string): Promise<void> {}
  async setSubtitleTrack(_trackId: string): Promise<void> {}

  async onStateChange(): Promise<UnlistenFn> {
    return async () => {};
  }
}

class TauriPlayerBridge implements PlayerBridge {
  async environment(): Promise<PlayerEnvironment> {
    return invoke<PlayerEnvironment>("player_environment");
  }

  async load(source: PlaybackSource): Promise<void> {
    await invoke("player_load", { source });
  }

  async play(): Promise<void> {
    await invoke("player_play");
  }

  async pause(): Promise<void> {
    await invoke("player_pause");
  }

  async seek(seconds: number): Promise<void> {
    await invoke("player_seek", { seconds });
  }

  async stop(): Promise<void> {
    await invoke("player_stop");
  }

  async getState(): Promise<PlayerState> {
    return invoke<PlayerState>("player_get_state");
  }

  async setAudioTrack(trackId: string): Promise<void> {
    await invoke("player_set_audio_track", { trackId });
  }

  async setSubtitleTrack(trackId: string): Promise<void> {
    await invoke("player_set_subtitle_track", { trackId });
  }

  async onStateChange(listener: (state: PlayerState) => void): Promise<UnlistenFn> {
    return listen<PlayerState>("player://state", (event) => {
      listener(event.payload);
    });
  }
}

export const playerBridge = isTauriRuntime()
  ? new TauriPlayerBridge()
  : new MockPlayerBridge();
