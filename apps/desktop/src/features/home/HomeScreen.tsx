import { HeroBanner } from "@/components/HeroBanner";
import { MediaRail } from "@/components/MediaRail";
import { useHomeFeed } from "@/features/home/useHomeFeed";
import { heroFeature, homeRails } from "@/mocks/home";

export function HomeScreen() {
  const { data } = useHomeFeed();
  const hero = data?.hero ?? heroFeature;
  const rails = data?.rails ?? homeRails;

  return (
    <main className="home-layout">
      <HeroBanner feature={hero} />
      <div className="rail-stack">
        {rails.map((rail) => (
          <MediaRail key={rail.id} rail={rail} />
        ))}
      </div>
    </main>
  );
}
