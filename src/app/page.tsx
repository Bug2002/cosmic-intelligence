import Hero from "@/components/sections/Hero";
import Dashboard from "@/components/sections/Dashboard";
import SolarSystemSection from "@/components/sections/SolarSystemSection";
import AsteroidTracker from "@/components/sections/AsteroidTracker";
import EarthLive from "@/components/sections/EarthLive";
import Agencies from "@/components/sections/Agencies";

export default function Home() {
  return (
    <div className="w-full flex flex-col pt-0">
      <Hero />
      <Dashboard />
      <SolarSystemSection />
      <AsteroidTracker />
      <EarthLive />
      <Agencies />

      {/* Simple Footer */}
      <footer className="w-full py-8 border-t border-white/10 bg-black text-center relative z-20">
        <p className="text-white/40 text-sm font-light">
          © {new Date().getFullYear()} Cosmic Intelligence. Data provided by NASA Open APIs.
        </p>
      </footer>
    </div>
  );
}
