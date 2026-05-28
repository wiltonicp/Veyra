import { useQuery } from "@tanstack/react-query";
import { embyClient } from "@veyra/emby-client";

export function useLibraryCategoryDetail(categoryId: string) {
  return useQuery({
    queryKey: ["library-category-detail", categoryId],
    queryFn: () => embyClient.getLibraryCategoryDetail(categoryId),
  });
}
