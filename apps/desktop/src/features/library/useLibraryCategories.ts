import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function useLibraryCategories() {
  return useQuery({
    queryKey: ["library-categories"],
    queryFn: () => embyClient.getLibraryCategories(),
  });
}
