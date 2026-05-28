import { motion } from "framer-motion";
import { Play, Info, Film } from "lucide-react";
import type { HeroFeature } from "@veyra/types";

interface HeroBannerProps {
  feature: HeroFeature;
}

export function HeroBanner({ feature }: HeroBannerProps) {
  return (
    <motion.section
      className="hero-card"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(4, 8, 18, 0.88) 0%, rgba(4, 8, 18, 0.48) 52%, rgba(4, 8, 18, 0.72) 100%), url(${feature.backdrop})`,
      }}
    >
      <div className="hero-copy">
        <div className="hero-badge">
          <Film size={14} />
          继续观看
        </div>
        <h1>{feature.title}</h1>
        <div className="hero-meta">
          <span>{feature.year}</span>
          <span>{feature.runtime}</span>
          <span>{feature.rating?.toFixed(1)}</span>
        </div>
        <p>{feature.overview}</p>
        <div className="hero-tags">
          {feature.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <div className="hero-actions">
          <button className="primary-button">
            <Play size={18} fill="currentColor" />
            立即播放
          </button>
          <button className="secondary-button">
            <Info size={18} />
            查看详情
          </button>
        </div>
      </div>
      <div className="hero-progress">
        <div className="hero-progress-label">{feature.subtitle}</div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${(feature.progress ?? 0) * 100}%` }}
          />
        </div>
      </div>
    </motion.section>
  );
}
