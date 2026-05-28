import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function usePlaybackSource(itemId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["playback-source", itemId],
    queryFn: () => embyClient.getPlaybackSource(itemId),
    enabled: options?.enabled ?? true,
    staleTime: 0,
  });
}
