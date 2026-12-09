import React from 'react';
import { Play, Code2 } from 'lucide-react';
import { CityId } from '../game/types';

const CITY_OPTIONS: { id: CityId; label: string; route: string }[] = [
  { id: 'mumbai', label: 'BOM · Mumbai', route: 'Shivaji Square · Sea Link · Marine Drive' },
  { id: 'delhi', label: 'DEL · New Delhi', route: 'India Gate · Kartavya Path · Delhi Metro' },
  { id: 'ahmedabad', label: 'AMD · Ahmedabad', route: 'Three-Gate Arch · Atal Bridge · Sabarmati' },
  { id: 'kochi', label: 'COK · Kochi', route: 'Fort Kochi Lighthouse · Ferry Pier · Chinese Nets' },
];

interface TitleOverlayProps {
  city: CityId;
  onSelectCity: (city: CityId) => void;
  onStart: () => void;
  onOpenGodot: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  city,
  onSelectCity,
  onStart,
  onOpenGodot,
}) => {
  const activeRoute = CITY_OPTIONS.find((c) => c.id === city)?.route || CITY_OPTIONS[0].route;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none">
      {/* Subtle top-left / bottom-left gradient scrim for 4.5:1 legibility */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(120deg, rgba(16,12,10,0.82) 0%, rgba(16,12,10,0.36) 48%, rgba(16,12,10,0.12) 100%)',
        }}
      />

      {/* Top metadata line — clean unboxed typography */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs tracking-wider text-amber-200/90 font-medium">
          <span>Open-World Action</span>
          <span aria-hidden="true">·</span>
          <span>{activeRoute}</span>
        </div>
      </div>

      {/* Main Title Lockup over calm negative space */}
      <div className="relative z-10 max-w-xl my-auto">
        <svg
          viewBox="0 0 540 164"
          className="w-full max-w-[460px] h-auto mb-4"
          role="img"
          aria-label="Mumbai Drift: GTA Indian Edition"
        >
          {/* Decorative Indian Arch & Auto-Rickshaw Emblem */}
          <path
            d="M14 148 L14 68 Q14 24 58 24 L102 24 Q146 24 146 68 L146 148"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="3.5"
          />
          <path
            d="M28 148 L28 74 Q28 42 58 42 L102 42 Q132 42 132 74 L132 148"
            fill="rgba(245, 158, 11, 0.12)"
            stroke="#fde047"
            strokeWidth="1.5"
          />
          <circle cx="80" cy="86" r="18" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
          <circle cx="80" cy="86" r="6" fill="#fde047" />
          <line x1="80" y1="60" x2="80" y2="112" stroke="#f59e0b" strokeWidth="2" />
          <line x1="54" y1="86" x2="106" y2="86" stroke="#f59e0b" strokeWidth="2" />

          {/* Main Display Title */}
          <text
            x="170"
            y="68"
            fill="#f8f5f0"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="50"
            letterSpacing="2"
          >
            MUMBAI DRIFT
          </text>
          <rect x="170" y="84" width="350" height="4" fill="#f59e0b" />
          <text
            x="170"
            y="122"
            fill="#fbbf24"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="26"
            letterSpacing="4"
          >
            GTA INDIAN EDITION
          </text>
          <text
            x="170"
            y="148"
            fill="#d6d3d1"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="500"
            fontSize="14"
            letterSpacing="1"
          >
            AUTO-RICKSHAWS · BLACK &amp; YELLOW TAXIS · POLICE CHASES
          </text>
        </svg>

        <p className="text-sm md:text-base text-stone-200/90 leading-relaxed max-w-md mb-5">
          Roam bustling city squares on foot, commandeer auto-rickshaws, black-and-yellow cabs, and
          Royal Cruisers, haul passenger fares across Mumbai, New Delhi, Ahmedabad, and Kochi, and outrun Police.
        </p>

        {/* City Segmented Control */}
        <div className="mb-5 pointer-events-auto">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg border border-stone-700/80"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.88)' }}
            role="group"
            aria-label="Select City"
          >
            {CITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectCity(opt.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-display font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  city === opt.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pointer-events-auto">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-stone-950 font-display font-bold text-base tracking-wide transition-transform cursor-pointer shadow-lg whitespace-nowrap shrink-0"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Play Now</span>
          </button>

          <button
            type="button"
            onClick={onOpenGodot}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-stone-900/90 hover:bg-stone-800 text-stone-100 border border-stone-700 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="w-4 h-4 text-amber-400" />
            <span>Godot 4.x Blueprint</span>
          </button>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="relative z-10 text-xs md:text-sm text-stone-300/90 font-medium tracking-wide">
        WASD Move &amp; Drive · Click/J Fire · 1-4 Weapons · Drag Look &amp; Orbit · V 1st/3rd Cam · N Map · T Weather · G/M Flights · F Enter Vehicle · Shift Boost
      </div>
    </div>
  );
};
