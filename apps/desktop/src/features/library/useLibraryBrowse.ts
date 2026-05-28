import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function useLibraryBrowse() {
  return useQuery({
    queryKey: ["library-browse"],
    queryFn: () => embyClient.getLibraryBrowse(),
  });
}
