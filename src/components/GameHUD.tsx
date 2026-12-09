import React from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Star,
  Navigation,
  Gamepad2,
  Flame,
  Eye,
  Sun,
  Sunset,
  CloudRain,
  Moon,
  Plane,
  Map,
  Crosshair,
  Paintbrush,
} from 'lucide-react';
import { computeCityBlocks, getCityConfig } from '../game/cities';
import { CityId, HudSnapshot, WeaponId, WeatherKind } from '../game/types';

const WEAPON_SLOTS: { id: WeaponId; keyLabel: string; label: string }[] = [
  { id: 'melee', keyLabel: '1', label: 'Fists' },
  { id: 'pistol', keyLabel: '2', label: '9mm' },
  { id: 'rifle', keyLabel: '3', label: 'AK-47' },
  { id: 'rpg', keyLabel: '4', label: 'RPG' },
];

const WEATHER_META: Record<WeatherKind, { label: string; Icon: React.FC<{ className?: string }> }> = {
  dusk: { label: 'Dusk', Icon: Sunset },
  clear: { label: 'Clear', Icon: Sun },
  monsoon: { label: 'Rain', Icon: CloudRain },
  night: { label: 'Night', Icon: Moon },
};

const CITY_LABELS: Record<CityId, string> = {
  mumbai: 'Mumbai',
  delhi: 'New Delhi',
  ahmedabad: 'Ahmedabad',
  kochi: 'Kochi',
};

interface GameHUDProps {
  hud: HudSnapshot;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onCycleWeather: () => void;
  onOpenAirports: () => void;
  onOpenMap: () => void;
  onOpenGarage: () => void;
  onOpenGunShop: () => void;
  onPause: () => void;
  onInteract: () => void;
  onSelectWeapon: (id: WeaponId) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  touchEnabled,
  onToggleTouch,
  onToggleMute,
  onToggleCamera,
  onCycleWeather,
  onOpenAirports,
  onOpenMap,
  onOpenGarage,
  onOpenGunShop,
  onPause,
  onInteract,
  onSelectWeapon,
}) => {
  const WeatherIcon = WEATHER_META[hud.weather].Icon;
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const radarHalf = 108;
  const clampRadius = radarHalf - 10;

  const cityCfg = getCityConfig(hud.city);
  const cityBlocks = computeCityBlocks(hud.city);
  const airOffsetX = cityCfg.airportGateX - 168;
  const roadMinX =
    cityCfg.westWaterX !== null ? cityCfg.westWaterX + 8 : cityCfg.bounds.minX - 6;
  const roadMaxX = cityCfg.roadCoordsX[cityCfg.roadCoordsX.length - 1] + 34;
  const roadMinZ = cityCfg.bounds.minZ - 4;
  const roadMaxZ = cityCfg.promenadeZ - 4;

  const renderRadarMap = (sizeClass: string) => (
    <button
      type="button"
      onClick={onOpenMap}
      title="Open Full City & Airport Map (N)"
      aria-label="Open City Map"
      className={`pointer-events-auto relative ${sizeClass} rounded-xl border border-amber-400/35 hover:border-amber-400 overflow-hidden shadow-xl cursor-pointer transition-colors block`}
      style={{ backgroundColor: '#161311' }}
    >
      <svg
        viewBox={`${hud.playerX - radarHalf} ${hud.playerZ - radarHalf} ${radarHalf * 2} ${radarHalf * 2}`}
        className="w-full h-full"
      >
        {/* City block footprints tailored per city */}
        {cityBlocks.map(({ bx, bz, padW, padD }) => (
          <rect
            key={`${bx}-${bz}`}
            x={bx - padW / 2}
            y={bz - padD / 2}
            width={padW}
            height={padD}
            rx="2"
            fill="#29231e"
          />
        ))}

        {/* City road grid & East Airport access avenues */}
        {cityCfg.roadCoordsX.map((rx) => (
          <line
            key={`rx-${rx}`}
            x1={rx}
            y1={roadMinZ}
            x2={rx}
            y2={roadMaxZ}
            stroke="#57534e"
            strokeWidth="9"
          />
        ))}
        {cityCfg.roadCoordsZ.map((rz, rzi) => (
          <line
            key={`rz-${rz}`}
            x1={roadMinX}
            y1={rz}
            x2={rzi === 1 || rzi === 2 ? cityCfg.airportGateX + 6 : roadMaxX}
            y2={rz}
            stroke="#57534e"
            strokeWidth="9"
          />
        ))}

        {/* East Airport Forecourt, Terminal & Runway */}
        <rect x={150 + airOffsetX} y={-52} width={34} height={104} fill="#334155" rx="3" />
        <rect x={180 + airOffsetX} y={-32} width={16} height={64} fill="#64748b" />
        <rect x={222 + airOffsetX} y={-120} width={24} height={224} fill="#27272a" />
        <line
          x1={234 + airOffsetX}
          y1={-114}
          x2={234 + airOffsetX}
          y2={98}
          stroke="#f8fafc"
          strokeWidth="2.4"
          strokeDasharray="8 6"
        />

        {/* City-specific avenues & bridges on Radar */}
        {hud.city === 'delhi' && (
          <>
            <line x1={-140} y1={0} x2={140} y2={0} stroke="#a84c32" strokeWidth="9" />
            <line x1={-135} y1={-6.5} x2={135} y2={-6.5} stroke="#15803d" strokeWidth="3.5" />
            <line x1={-135} y1={6.5} x2={135} y2={6.5} stroke="#15803d" strokeWidth="3.5" />
            <line
              x1={cityCfg.bounds.minX}
              y1={cityCfg.roadCoordsZ[0] - 21}
              x2={cityCfg.bounds.maxX}
              y2={cityCfg.roadCoordsZ[0] - 21}
              stroke="#38bdf8"
              strokeWidth="3.2"
              strokeDasharray="6 4"
            />
          </>
        )}
        {hud.city === 'ahmedabad' && (
          <>
            <line x1={-115} y1={cityCfg.roadCoordsZ[1]} x2={115} y2={cityCfg.roadCoordsZ[1]} stroke="#dc2626" strokeWidth="2.4" />
            <line x1={-115} y1={cityCfg.roadCoordsZ[2]} x2={115} y2={cityCfg.roadCoordsZ[2]} stroke="#dc2626" strokeWidth="2.4" />
            <rect x={13} y={cityCfg.waterZ + 8} width={62} height={6} rx="2" fill="#f97316" />
          </>
        )}
        {hud.city === 'mumbai' && (
          <line
            x1={-114}
            y1={cityCfg.waterZ + 22}
            x2={2}
            y2={cityCfg.waterZ + 22}
            stroke="#e2e8f0"
            strokeWidth="5"
          />
        )}

        {/* South Waterfront strip */}
        <rect
          x={cityCfg.bounds.minX - 90}
          y={cityCfg.waterZ}
          width={cityCfg.bounds.maxX - cityCfg.bounds.minX + 180}
          height={90}
          fill={cityCfg.waterHex}
        />

        {/* Kochi West Harbour Channel & Ferry Pier */}
        {cityCfg.westWaterX !== null && (
          <>
            <rect
              x={cityCfg.westWaterX - 100}
              y={cityCfg.bounds.minZ - 90}
              width={100}
              height={cityCfg.waterZ - cityCfg.bounds.minZ + 180}
              fill={cityCfg.waterHex}
            />
            <rect
              x={cityCfg.westWaterX - 16}
              y={-2.8}
              width={18}
              height={5.6}
              rx="1"
              fill="#92400e"
            />
          </>
        )}

        {/* Radar Blips (edge-clamped relative to player so Airport & Mission stay visible) */}
        {hud.blips.map((b, idx) => {
          const dx = b.x - hud.playerX;
          const dz = b.z - hud.playerZ;
          const bx = hud.playerX + Math.max(-clampRadius, Math.min(clampRadius, dx));
          const bz = hud.playerZ + Math.max(-clampRadius, Math.min(clampRadius, dz));

          if (b.kind === 'airport') {
            return (
              <g key={`air-${idx}`} transform={`translate(${bx}, ${bz})`}>
                <polygon
                  points="0,-10 9,0 0,10 -9,0"
                  fill="#38bdf8"
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              </g>
            );
          }

          if (b.kind === 'garage') {
            return (
              <g key={`gar-${idx}`} transform={`translate(${bx}, ${bz})`}>
                <rect
                  x={-7.5}
                  y={-7.5}
                  width={15}
                  height={15}
                  rx="3"
                  fill="#06e6ff"
                  stroke="#ff2e93"
                  strokeWidth="2.2"
                />
              </g>
            );
          }

          if (b.kind === 'gunshop') {
            return (
              <g key={`gun-${idx}`} transform={`translate(${bx}, ${bz})`}>
                <rect
                  x={-7.5}
                  y={-7.5}
                  width={15}
                  height={15}
                  rx="3"
                  fill="#ef4444"
                  stroke="#facc15"
                  strokeWidth="2.2"
                />
              </g>
            );
          }

          if (b.kind === 'barricade') {
            return (
              <rect
                key={`bar-${idx}`}
                x={bx - 7}
                y={bz - 3.5}
                width={14}
                height={7}
                rx="1.5"
                fill="#facc15"
                stroke="#ef4444"
                strokeWidth="2"
              />
            );
          }

          return (
            <circle
              key={idx}
              cx={bx}
              cy={bz}
              r={b.kind === 'mission' ? 8.5 : b.kind === 'police' ? 6.5 : 4.5}
              fill={
                b.kind === 'mission'
                  ? '#facc15'
                  : b.kind === 'police'
                    ? '#ef4444'
                    : '#93c5fd'
              }
            />
          );
        })}

        {/* Player Arrow */}
        <g
          transform={`translate(${hud.playerX}, ${hud.playerZ}) rotate(${
            (-hud.playerYaw * 180) / Math.PI
          })`}
        >
          <polygon
            points="0,-11 7.5,8.5 0,4.5 -7.5,8.5"
            fill="#f97316"
            stroke="#fff"
            strokeWidth="1.8"
          />
        </g>
      </svg>

      <span className="absolute top-1 left-1.5 text-[9px] font-mono-num font-bold text-stone-300 pointer-events-none">
        N
      </span>
      <span
        className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-display font-bold text-amber-300 pointer-events-none"
        style={{ backgroundColor: 'rgba(12, 10, 9, 0.85)' }}
      >
        MAP
      </span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Cash, Health, Wanted Stars (+ compact Radar when touch controls occupy bottom-left) */}
        <div className="flex flex-col items-start gap-2">
          <div
            className="px-4 py-3 rounded-xl border border-white/10 min-w-[210px]"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
          >
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <span className="font-mono-num text-xl font-bold text-emerald-400">
                ₹{hud.cash.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-stone-400 font-mono-num">
                Fares {hud.missionsCompleted} · KO {hud.kills}
              </span>
            </div>

            {/* Health Bar */}
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] font-medium text-stone-300 w-6">HP</span>
              <div className="flex-1 h-2 rounded bg-stone-800 overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${healthPct}%`,
                    backgroundColor:
                      healthPct > 50 ? '#22c55e' : healthPct > 25 ? '#f59e0b' : '#ef4444',
                  }}
                />
              </div>
              <span className="font-mono-num text-xs text-stone-200 w-7 text-right">
                {hud.health}
              </span>
            </div>

            {/* Wanted Stars */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" aria-label={`Wanted level ${hud.wantedStars} of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= hud.wantedStars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-stone-700'
                    }`}
                  />
                ))}
              </div>
              {hud.wantedStars > 0 && (
                <span className="text-[11px] font-mono-num text-amber-300">
                  Evade {Math.ceil(hud.wantedCooldownRatio * 14)}s
                </span>
              )}
            </div>
          </div>

          {touchEnabled && renderRadarMap('w-24 h-24 sm:w-28 sm:h-28')}
        </div>

        {/* Top-Center: Active Mission Objective */}
        {hud.mission && (
          <div
            className="hidden sm:flex items-center gap-3 px-4 py-2.5 rounded-xl border border-amber-500/30 max-w-md"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
          >
            <Navigation className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="text-xs leading-snug">
              <div className="text-amber-300 font-semibold">
                {hud.mission.stage === 'pickup'
                  ? `Pick up Passenger at ${hud.mission.pickupLabel}`
                  : `Drop off at ${hud.mission.dropoffLabel}`}
              </div>
              <div className="text-stone-300 font-mono-num">
                {hud.mission.distanceMeters}m away · Reward ₹{hud.mission.reward}
              </div>
            </div>
          </div>
        )}

        {/* Top-Right: Compact Controls */}
        <div className="flex flex-wrap items-center justify-end gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenMap}
            title="Full City & Airport Map (N)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border bg-stone-900/90 text-stone-200 border-white/10 hover:bg-stone-800 text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Open City Map"
          >
            <Map className="w-4 h-4 text-amber-400" />
            <span>Map</span>
          </button>

          <button
            type="button"
            onClick={onOpenAirports}
            title="All Airports & City Flights (M)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border bg-stone-900/90 text-stone-200 border-white/10 hover:bg-stone-800 text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Open International Airports"
          >
            <Plane className="w-4 h-4 text-sky-400" />
            <span>
              {hud.airportCode} · {CITY_LABELS[hud.city]}
            </span>
          </button>

          <button
            type="button"
            onClick={onCycleWeather}
            title="Switch Weather (T)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border bg-stone-900/90 text-stone-200 border-white/10 hover:bg-stone-800 text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Cycle Weather"
          >
            <WeatherIcon className="w-4 h-4 text-amber-400" />
            <span>{WEATHER_META[hud.weather].label}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            title="Switch Camera View (V)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-display font-bold transition-colors cursor-pointer ${
              hud.cameraMode === 'first'
                ? 'bg-amber-500 text-stone-950 border-amber-400'
                : 'bg-stone-900/90 text-stone-200 border-white/10 hover:bg-stone-800'
            }`}
            aria-label="Toggle First-Person or Third-Person Camera"
          >
            <Eye className="w-4 h-4" />
            <span>{hud.cameraMode === 'first' ? '1P' : '3P'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTouch}
            title="Toggle On-Screen Touch Controls"
            className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
              touchEnabled
                ? 'bg-amber-500 text-stone-950 border-amber-400'
                : 'bg-stone-900/90 text-stone-200 border-white/10 hover:bg-stone-800'
            }`}
            aria-label="Toggle Touch Controls"
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-2.5 rounded-lg border border-white/10 text-stone-200 hover:bg-stone-800 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="p-2.5 rounded-lg border border-white/10 text-stone-200 hover:bg-stone-800 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
            aria-label="Pause Game"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER-TOP EPHEMERAL EVENT BANNER */}
      <div className="flex flex-col items-center gap-2 my-auto pointer-events-none">
        {hud.bannerText && (
          <div
            className="px-4 py-2 rounded-lg border border-amber-400/40 text-amber-200 text-sm font-semibold tracking-wide"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.88)' }}
          >
            {hud.bannerText}
          </div>
        )}

        {hud.atAirportGate && (
          <button
            type="button"
            onClick={onOpenAirports}
            className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-sky-400/50 text-sky-100 text-xs font-semibold hover:bg-stone-800 cursor-pointer shadow-lg"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            <Plane className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              Press <span className="text-amber-400 font-bold">G</span> to Open {hud.airportCode}{' '}
              Departures (Fly to Any City)
            </span>
          </button>
        )}

        {hud.atGarage &&
          (hud.garageVehicleKind ? (
            <button
              type="button"
              onClick={onOpenGarage}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-cyan-400/60 text-cyan-100 text-xs font-semibold hover:bg-stone-800 cursor-pointer shadow-lg"
              style={{ backgroundColor: 'rgba(12, 18, 28, 0.92)' }}
            >
              <Paintbrush className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>
                Press <span className="text-amber-400 font-bold">B</span> to Respray &amp; Fit Alloys
                ({hud.garageVehicleName})
              </span>
            </button>
          ) : (
            <div
              className="px-4 py-2 rounded-lg border border-cyan-500/40 text-cyan-200 text-xs font-medium shadow-lg"
              style={{ backgroundColor: 'rgba(12, 18, 28, 0.88)' }}
            >
              Desi Customs: Bring an <span className="text-amber-400 font-bold">Auto-Rickshaw</span>{' '}
              or <span className="text-amber-400 font-bold">Taxi</span> into the bay to customize!
            </div>
          ))}

        {hud.atGunShop && (
          <button
            type="button"
            onClick={onOpenGunShop}
            className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-400/65 text-red-100 text-xs font-semibold hover:bg-stone-800 cursor-pointer shadow-lg"
            style={{ backgroundColor: 'rgba(28, 12, 12, 0.92)' }}
          >
            <Crosshair className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              Press <span className="text-amber-400 font-bold">K</span> to Open Desi Armory Gun Shop
            </span>
          </button>
        )}

        {hud.nearbyVehicleName && hud.mode === 'foot' && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto px-4 py-2 rounded-lg border border-white/20 text-stone-100 text-xs font-medium hover:bg-stone-800 cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.88)' }}
          >
            Press <span className="text-amber-400 font-bold">F</span> to drive {hud.nearbyVehicleName}
          </button>
        )}
      </div>

      {/* BOTTOM PERIMETER BAR (Minimap Left + Vehicle Speedometer Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Always-Visible Radar Minimap on Desktop (moved below stats when touch pad is on) */}
        {!touchEnabled ? renderRadarMap('w-36 h-36 md:w-44 md:h-44') : <div />}

        {/* Bottom-Right: Weapon Arsenal + Vehicle Speedometer */}
        <div
          className={`flex flex-col items-end gap-2 ${
            touchEnabled ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Weapon Arsenal Strip */}
          <div
            className="pointer-events-auto px-3 py-2 rounded-xl border border-white/10 min-w-[232px]"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
          >
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{hud.weaponName}</span>
              </div>
              <span className="font-mono-num text-xs font-bold text-stone-200">
                {hud.ammo === null ? 'MELEE' : `${hud.ammo} AMMO`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {WEAPON_SLOTS.map((slot) => {
                const active = hud.weaponId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onSelectWeapon(slot.id)}
                    className={`px-1.5 py-1 rounded text-[10px] font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800/90 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {slot.keyLabel} {slot.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="px-4 py-3 rounded-xl border border-white/10 min-w-[232px]"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.86)' }}
          >
            <div className="flex items-baseline justify-between gap-3 mb-1.5">
              <span className="text-xs font-medium text-stone-300 truncate max-w-[130px]">
                {hud.vehicleName}
              </span>
              <span className="font-mono-num text-2xl font-bold text-amber-400">
                {hud.speedKmh}
                <span className="text-[11px] font-normal text-stone-400 ml-1">KM/H</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <div className="flex-1 h-1.5 rounded bg-stone-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-100"
                  style={{ width: `${hud.boostCharge}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] text-stone-400 w-7 text-right">
                {hud.boostCharge}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
