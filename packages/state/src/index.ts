import { create } from "zustand";
import type { EmbyServerConfig, EmbySession } from "@veyra/types";

interface SessionState {
  serverName: string;
  userName: string;
  config: EmbyServerConfig | null;
  session: EmbySession | null;
  bootstrapped: boolean;
  setConfig: (config: EmbyServerConfig) => void;
  setSession: (session: EmbySession | null) => void;
  setBootstrapped: (bootstrapped: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  serverName: "Home Server",
  userName: "Ryo",
  config: null,
  session: null,
  bootstrapped: false,
  setConfig: (config) => set({ config, serverName: config.serverUrl }),
  setSession: (session) =>
    set({
      session,
      userName: session?.userName ?? "Guest",
      serverName: session?.serverUrl ?? "Home Server",
    }),
  setBootstrapped: (bootstrapped) => set({ bootstrapped }),
}));
