import { useRef, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { MediaRail as MediaRailType } from "@veyra/types";

interface MediaRailProps {
  rail: MediaRailType;
}

export function MediaRail({ rail }: MediaRailProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);

  const isContinue = rail.id === "library-continue" || rail.id === "continue";

  const categoryId = rail.id.startsWith("library-latest-")
    ? rail.id.replace("library-latest-", "")
    : rail.id.startsWith("view-")
    ? rail.id.replace("view-", "")
    : null;

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeft(scrollLeft > 5);
      setShowRight(scrollWidth - scrollLeft - clientWidth > 5);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.addEventListener("scroll", checkScroll);
      // Run on layout load
      checkScroll();
      // Use a brief timeout to let dynamic items render first
      const timer = setTimeout(checkScroll, 100);
      window.addEventListener("resize", checkScroll);

      return () => {
        el.removeEventListener("scroll", checkScroll);
        window.removeEventListener("resize", checkScroll);
        clearTimeout(timer);
      };
    }
  }, [rail.items]);

  const handleScroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const { clientWidth } = scrollRef.current;
      const scrollAmount = clientWidth * 0.8;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  return (
    <section className="rail-section">
      <div className="rail-header">
        <div>
          <h2>{rail.title}</h2>
        </div>
        {!isContinue && categoryId && (
          <Link className="rail-link" to={`/library/${categoryId}`}>
            查看更多
            <ChevronRight size={16} />
          </Link>
        )}
      </div>

      <div className="rail-carousel-container">
        {showLeft && (
          <button
            className="carousel-arrow left"
            onClick={() => handleScroll("left")}
            aria-label="Scroll left"
          >
            <ChevronLeft size={20} />
          </button>
        )}

        <div className="rail-scroll-wrapper" ref={scrollRef}>
          <div className="rail-scroll-content">
            {rail.items.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 * index }}
                className={`rail-item-container ${isContinue ? "landscape" : "portrait"}`}
              >
                <Link className="poster-card-link" to={`/media/${item.id}`}>
                  <article className={`poster-card ${isContinue ? "landscape" : ""}`}>
                    <div
                      className="poster-art"
                      style={{
                        backgroundImage: `url(${isContinue ? item.backdrop : item.poster})`,
                      }}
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
              </motion.div>
            ))}
          </div>
        </div>

        {showRight && (
          <button
            className="carousel-arrow right"
            onClick={() => handleScroll("right")}
            aria-label="Scroll right"
          >
            <ChevronRight size={20} />
          </button>
        )}
      </div>
    </section>
  );
}
