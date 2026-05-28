import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { useLibraryCategoryDetail } from "@/features/library/useLibraryCategoryDetail";

export function CategoryDetailScreen() {
  const params = useParams();
  const navigate = useNavigate();
  const categoryId = params.categoryId ?? "";
  const { data } = useLibraryCategoryDetail(categoryId);

  if (!data) {
    return <main className="route-loading">Loading category...</main>;
  }

  return (
    <main
      className="category-detail-layout"
      style={
        data.category.backdrop
          ? {
              backgroundImage: `radial-gradient(circle at 50% 0%, rgba(4, 8, 18, 0.1) 0%, rgba(4, 8, 18, 0.95) 75%, rgba(4, 8, 18, 1) 100%), url(${data.category.backdrop})`,
              backgroundSize: "100% auto",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "top center",
            }
          : undefined
      }
    >
      <header className="category-detail-header">
        <button className="back-link" onClick={() => navigate(-1)} type="button">
          <ChevronLeft size={16} />
          返回
        </button>
        <div className="category-info-block">
          <div className="category-kicker">{data.category.itemCountLabel}</div>
          <h1>{data.category.name}</h1>
          <p>当前分类共 {data.items.length} 个条目，均来自你的 Emby 媒体库。</p>
        </div>
      </header>

      <section className="library-section">
        <div className="poster-wall">
          {data.items.map((item) => (
            <Link className="poster-card-link" key={item.id} to={`/media/${item.id}`}>
              <article className="poster-card">
                <div
                  className="poster-art"
                  style={{ backgroundImage: `url(${item.poster})` }}
                />
                <div className="poster-overlay" />
                {item.progress ? (
                  <div className="poster-progress">
                    <div
                      className="progress-fill"
                      style={{ width: `${item.progress * 100}%` }}
                    />
                  </div>
                ) : null}
              </article>
              <div className="poster-info">
                <div className="poster-title" title={item.title}>
                  {item.title}
                </div>
                <div className="poster-meta-row">
                  {item.kind === "episode" && item.subtitle ? (
                    <span className="poster-subtitle" title={item.subtitle}>
                      {item.subtitle}
                    </span>
                  ) : (
                    <span className="poster-year">{item.year}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
