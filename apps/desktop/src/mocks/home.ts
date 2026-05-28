import type { HeroFeature, MediaRail } from "@veyra/types";

const posters = [
  "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1440404653325-ab127d49abc1?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1513106580091-1d82408b8cd6?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=900&q=80",
];

export const heroFeature: HeroFeature = {
  id: "hero-dune",
  title: "Dune: Part Two",
  subtitle: "Resume from 01:24:18",
  year: 2024,
  rating: 8.7,
  runtime: "2h 46m",
  kind: "movie",
  poster: posters[0],
  backdrop:
    "https://images.unsplash.com/photo-1505685296765-3a2736de412f?auto=format&fit=crop&w=1600&q=80",
  overview:
    "Paul Atreides unites with the Fremen while the sands, prophecy, and power begin to close in around him.",
  tags: ["4K", "HDR", "Dolby Atmos", "Sci-Fi Epic"],
  progress: 0.56,
};

const buildRail = (id: string, title: string): MediaRail => ({
  id,
  title,
  items: posters.map((poster, index) => ({
    id: `${id}-${index}`,
    title: ["Arrival", "Severance", "Blade Runner 2049", "Arcane", "Shogun"][index] ?? `Item ${index + 1}`,
    subtitle: ["Continue", "New Episode", "Recommended", "Trending", "Recently Added"][index] ?? "Featured",
    year: 2016 + index,
    rating: 7.8 + index * 0.2,
    runtime: index % 2 === 0 ? "2h 12m" : "48m",
    kind: index % 2 === 0 ? "movie" : "series",
    poster,
    progress: index < 3 ? 0.24 + index * 0.15 : undefined,
  })),
});

export const homeRails: MediaRail[] = [
  buildRail("continue", "Continue Watching"),
  buildRail("latest", "Recently Added"),
  buildRail("cinema", "Cinema Picks"),
];
