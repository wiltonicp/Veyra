import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function useHomeFeed() {
  return useQuery({
    queryKey: ["home-feed"],
    queryFn: () => embyClient.getHome(),
  });
}
