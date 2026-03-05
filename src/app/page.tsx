import Hero from "@/components/sections/Hero";
import Dashboard from "@/components/sections/Dashboard";
import SolarSystemSection from "@/components/sections/SolarSystemSection";
import AsteroidTracker from "@/components/sections/AsteroidTracker";
import EarthLive from "@/components/sections/EarthLive";
import Agencies from "@/components/sections/Agencies";
import GeospatialPreview from "@/components/sections/GeospatialPreview";

export default function Home() {
  return (
    <div className="w-full flex flex-col pt-0">
      <Hero />
      <Dashboard />
      <SolarSystemSection />
      <AsteroidTracker />
      <EarthLive />
      <Agencies />

      {/* PHASE 5: GEOSPATIAL SPACE INTELLIGENCE (ISOLATED VIA FEATURE FLAG) */}
      {process.env.NEXT_PUBLIC_ENABLE_GEO_FEATURE === "true" && (
        <GeospatialPreview />
      )}

      {/* Simple Footer */}
      <footer className="w-full py-8 border-t border-white/10 bg-black text-center relative z-20">
        <p className="text-white/40 text-sm font-light">
          © {new Date().getFullYear()} Cosmic Intelligence. Data provided by NASA Open APIs.
        </p>
      </footer>
    </div>
  );
}
