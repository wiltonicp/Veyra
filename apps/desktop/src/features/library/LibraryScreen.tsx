import { Link } from "react-router-dom";
import { Clapperboard, Layers3, Tv2 } from "lucide-react";
import { useLibraryBrowse } from "@/features/library/useLibraryBrowse";
import { MediaRail } from "@/components/MediaRail";

function iconForCollection(collectionType: string) {
  switch (collectionType) {
    case "movies":
      return <Clapperboard size={18} />;
    case "tvshows":
      return <Tv2 size={18} />;
    default:
      return <Layers3 size={18} />;
  }
}

export function LibraryScreen() {
  const { data } = useLibraryBrowse();
  const categories = data?.categories ?? [];
  const rails = data?.rails ?? [];

  return (
    <main className="library-layout">
      <section className="library-section">
        <div className="category-grid">
          {categories.map((category) => (
            <Link className="category-card-link" key={category.id} to={`/library/${category.id}`}>
              <article className="category-card">
              <div
                className="category-art"
                style={{
                  backgroundImage: `url(${category.poster})`,
                }}
              />
              <div className="category-overlay" />
              <div className="category-badge">
                {iconForCollection(category.collectionType)}
                {category.itemCountLabel}
              </div>
              <div className="category-content">
                <h3>{category.name}</h3>
                <p>{category.collectionType}</p>
              </div>
              </article>
            </Link>
          ))}
        </div>
      </section>

      <div className="rail-stack">
        {rails.map((rail) => (
          <MediaRail key={rail.id} rail={rail} />
        ))}
      </div>
    </main>
  );
}
