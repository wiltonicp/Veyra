import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function useMediaDetail(itemId: string) {
  return useQuery({
    queryKey: ["media-detail", itemId],
    queryFn: () => embyClient.getMediaDetail(itemId),
    staleTime: 0,
  });
}
