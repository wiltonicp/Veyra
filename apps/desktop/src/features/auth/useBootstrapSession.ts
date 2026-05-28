import { useEffect } from "react";
import type { EmbyServerConfig, EmbySession } from "@veyra/types";
import { useSessionStore } from "@veyra/state";
import { embyClient } from "@veyra/emby-client";
import { readStorage, storageKeys } from "@/lib/storage";

export function useBootstrapSession() {
  const setConfig = useSessionStore((state) => state.setConfig);
  const setSession = useSessionStore((state) => state.setSession);
  const setBootstrapped = useSessionStore((state) => state.setBootstrapped);

  useEffect(() => {
    const savedConfig = readStorage<EmbyServerConfig>(storageKeys.config);
    const savedSession = readStorage<EmbySession>(storageKeys.session);

    if (savedConfig) {
      setConfig(savedConfig);
      embyClient.setConfig(savedConfig);
    }

    if (savedSession) {
      setSession(savedSession);
      embyClient.setSession(savedSession);
    }

    setBootstrapped(true);
  }, [setBootstrapped, setConfig, setSession]);
}
