import React, { useEffect } from 'react';
import { Map, Plane, X } from 'lucide-react';
import { AIRPORTS } from '../game/airports';
import { computeCityBlocks, getCityConfig } from '../game/cities';
import { HudSnapshot } from '../game/types';

interface CityMapModalProps {
  hud: HudSnapshot;
  onOpenAirports: () => void;
  onClose: () => void;
}

export const CityMapModal: React.FC<CityMapModalProps> = ({
  hud,
  onOpenAirports,
  onClose,
}) => {
  const airport = AIRPORTS[hud.city];
  const cfg = getCityConfig(hud.city);
  const blocks = computeCityBlocks(hud.city);
  const airOffsetX = cfg.airportGateX - 168;
  const roadMinX = cfg.westWaterX !== null ? cfg.westWaterX + 8 : cfg.bounds.minX - 6;
  const roadMaxX = cfg.roadCoordsX[cfg.roadCoordsX.length - 1] + 34;
  const roadMinZ = cfg.bounds.minZ - 6;
  const roadMaxZ = cfg.promenadeZ - 2;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyN') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(12, 10, 9, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label={cfg.titleMapHeading}
    >
      <div className="w-full max-w-4xl rounded-2xl bg-stone-900 border border-stone-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-stone-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <Map className="w-4 h-4 shrink-0" />
              <span>Live GPS Navigation</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{airport.airportName}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-stone-100 mt-0.5 truncate">
              {cfg.titleMapHeading}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAirports();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-stone-950 font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plane className="w-3.5 h-3.5" />
              <span>Airport Flights</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-stone-700 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors cursor-pointer"
              aria-label="Close Map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Vector Map */}
        <div className="relative flex-1 bg-stone-950 p-3 sm:p-4 overflow-hidden flex items-center justify-center">
          <svg
            viewBox={cfg.mapViewBox}
            className="w-full h-full max-h-[64vh] rounded-xl border border-stone-800 bg-[#181513]"
          >
            {/* City Block Footprints */}
            {blocks.map(({ bx, bz, padW, padD }) => (
              <rect
                key={`${bx}-${bz}`}
                x={bx - padW / 2}
                y={bz - padD / 2}
                width={padW}
                height={padD}
                rx="3"
                fill="#26211d"
                stroke="#3a332d"
                strokeWidth="1"
              />
            ))}

            {/* Central Heritage Monument Plaza */}
            <circle cx={0} cy={0} r={10} fill="#44403c" stroke="#d97706" strokeWidth="1.5" />

            {/* City N-S Avenues */}
            {cfg.roadCoordsX.map((rx) => (
              <React.Fragment key={`ns-${rx}`}>
                <line x1={rx} y1={roadMinZ} x2={rx} y2={roadMaxZ} stroke="#44403c" strokeWidth="10" />
                <line
                  x1={rx}
                  y1={roadMinZ}
                  x2={rx}
                  y2={roadMaxZ}
                  stroke="#d97706"
                  strokeWidth="0.9"
                  strokeDasharray="6 6"
                  opacity="0.7"
                />
              </React.Fragment>
            ))}

            {/* City E-W Avenues */}
            {cfg.roadCoordsZ.map((rz, rzi) => {
              const x2 = rzi === 1 || rzi === 2 ? cfg.airportGateX + 6 : roadMaxX;
              return (
                <React.Fragment key={`ew-${rz}`}>
                  <line x1={roadMinX} y1={rz} x2={x2} y2={rz} stroke="#44403c" strokeWidth="10" />
                  <line
                    x1={roadMinX}
                    y1={rz}
                    x2={x2}
                    y2={rz}
                    stroke="#d97706"
                    strokeWidth="0.9"
                    strokeDasharray="6 6"
                    opacity="0.7"
                  />
                </React.Fragment>
              );
            })}

            {/* City-specific iconic avenues & transit */}
            {hud.city === 'delhi' && (
              <>
                <line x1={-144} y1={0} x2={144} y2={0} stroke="#a84c32" strokeWidth="9.5" />
                <rect x={-136} y={-8.5} width={76} height={3.6} fill="#15803d" rx="1" />
                <rect x={60} y={-8.5} width={76} height={3.6} fill="#15803d" rx="1" />
                <rect x={-136} y={4.9} width={76} height={3.6} fill="#15803d" rx="1" />
                <rect x={60} y={4.9} width={76} height={3.6} fill="#15803d" rx="1" />
                <line
                  x1={cfg.bounds.minX}
                  y1={cfg.roadCoordsZ[0] - 21}
                  x2={cfg.bounds.maxX}
                  y2={cfg.roadCoordsZ[0] - 21}
                  stroke="#38bdf8"
                  strokeWidth="3.2"
                  strokeDasharray="6 4"
                />
                <text
                  x={0}
                  y={cfg.roadCoordsZ[0] - 25}
                  textAnchor="middle"
                  fill="#7dd3fc"
                  fontSize="6.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  DELHI METRO VIADUCT
                </text>
              </>
            )}
            {hud.city === 'ahmedabad' && (
              <>
                <line
                  x1={-115}
                  y1={cfg.roadCoordsZ[1]}
                  x2={115}
                  y2={cfg.roadCoordsZ[1]}
                  stroke="#dc2626"
                  strokeWidth="2.4"
                />
                <line
                  x1={-115}
                  y1={cfg.roadCoordsZ[2]}
                  x2={115}
                  y2={cfg.roadCoordsZ[2]}
                  stroke="#dc2626"
                  strokeWidth="2.4"
                />
              </>
            )}

            {/* South Waterfront Promenade & Sea / River */}
            <rect
              x={cfg.bounds.minX - 60}
              y={cfg.promenadeZ - 7}
              width={cfg.bounds.maxX - cfg.bounds.minX + 120}
              height={13}
              fill="#44403c"
            />
            <rect
              x={cfg.bounds.minX - 60}
              y={cfg.waterZ - 1}
              width={cfg.bounds.maxX - cfg.bounds.minX + 120}
              height={60}
              fill={cfg.waterHex}
            />

            {/* Mumbai Bandra-Worli Sea Link & Ahmedabad Atal Footbridge */}
            {hud.city === 'mumbai' && (
              <>
                <line
                  x1={-114}
                  y1={cfg.waterZ + 22}
                  x2={2}
                  y2={cfg.waterZ + 22}
                  stroke="#e2e8f0"
                  strokeWidth="5"
                />
                <circle cx={-56} cy={cfg.waterZ + 22} r={4} fill="#f8fafc" />
              </>
            )}
            {hud.city === 'ahmedabad' && (
              <rect
                x={13}
                y={cfg.waterZ + 8}
                width={62}
                height={5.5}
                rx="2"
                fill="#f97316"
                stroke="#fed7aa"
                strokeWidth="0.9"
              />
            )}

            {/* Kochi West Harbour Channel & Ferry Landing Pier */}
            {cfg.westWaterX !== null && (
              <>
                <rect
                  x={cfg.westWaterX}
                  y={cfg.bounds.minZ - 20}
                  width={10}
                  height={cfg.waterZ - cfg.bounds.minZ + 22}
                  fill="#44403c"
                />
                <rect
                  x={cfg.westWaterX - 60}
                  y={cfg.bounds.minZ - 30}
                  width={60}
                  height={cfg.waterZ - cfg.bounds.minZ + 90}
                  fill={cfg.waterHex}
                />
                <rect
                  x={cfg.westWaterX - 16}
                  y={-2.8}
                  width={18}
                  height={5.6}
                  rx="1.2"
                  fill="#92400e"
                  stroke="#fde68a"
                  strokeWidth="0.8"
                />
              </>
            )}

            <text
              x={cfg.westWaterX !== null ? cfg.westWaterX + 12 : cfg.bounds.minX + 6}
              y={cfg.waterZ + 18}
              fill="#bae6fd"
              fontSize="8.5"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              letterSpacing="1.6"
            >
              {cfg.waterLabel}
            </text>

            {/* East Airport District: Forecourt, Terminal, ATC Tower & Runway */}
            <rect
              x={148 + airOffsetX}
              y={-56}
              width={42}
              height={112}
              rx="4"
              fill="#1e293b"
              stroke="#475569"
              strokeWidth="1.2"
            />
            <rect x={180 + airOffsetX} y={-32} width={16} height={64} rx="2" fill="#64748b" />
            <circle
              cx={188 + airOffsetX}
              cy={-48}
              r={4.5}
              fill="#94a3b8"
              stroke="#ef4444"
              strokeWidth="1.2"
            />
            <rect
              x={222 + airOffsetX}
              y={-122}
              width={26}
              height={224}
              rx="2"
              fill="#18181b"
              stroke="#52525b"
              strokeWidth="1.2"
            />
            <line
              x1={235 + airOffsetX}
              y1={-114}
              x2={235 + airOffsetX}
              y2={94}
              stroke="#f8fafc"
              strokeWidth="1.8"
              strokeDasharray="7 6"
            />
            <text
              x={235 + airOffsetX}
              y={-129}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {airport.code} RUNWAY
            </text>

            {/* Landmarks */}
            {hud.landmarks.map((lm) => (
              <g key={lm.name} transform={`translate(${lm.x}, ${lm.z})`}>
                <circle r={3.5} fill="#a8a29e" stroke="#1c1917" strokeWidth="1" />
                <text
                  x={0}
                  y={-6}
                  textAnchor="middle"
                  fill="#e7e5e4"
                  fontSize="6.8"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="600"
                >
                  {lm.name}
                </text>
              </g>
            ))}

            {/* Airport Gate Marker */}
            <g transform={`translate(${hud.airportGateX}, ${hud.airportGateZ})`}>
              <circle r={8} fill="rgba(56, 189, 248, 0.2)" stroke="#38bdf8" strokeWidth="1.5" />
              <polygon
                points="0,-6 6,0 0,6 -6,0"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
            </g>

            {/* Desi Customs Respray Garage Marker */}
            <g transform={`translate(${hud.garageX}, ${hud.garageZ})`}>
              <rect
                x={-6}
                y={-6}
                width={12}
                height={12}
                rx="2.5"
                fill="#06e6ff"
                stroke="#ff2e93"
                strokeWidth="1.8"
              />
              <text
                x={0}
                y={-9}
                textAnchor="middle"
                fill="#67e8f9"
                fontSize="6.8"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
              >
                RESPRAY GARAGE
              </text>
            </g>

            {/* Desi Armory Gun Shop Marker */}
            <g transform={`translate(${hud.gunShopX}, ${hud.gunShopZ})`}>
              <rect
                x={-6}
                y={-6}
                width={12}
                height={12}
                rx="2.5"
                fill="#ef4444"
                stroke="#facc15"
                strokeWidth="1.8"
              />
              <text
                x={0}
                y={-9}
                textAnchor="middle"
                fill="#fca5a5"
                fontSize="6.8"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
              >
                GUN SHOP
              </text>
            </g>

            {/* Live Vehicles, Police & Active Mission */}
            {hud.blips.map((b, idx) => {
              if (b.kind === 'airport' || b.kind === 'garage' || b.kind === 'gunshop') return null;
              if (b.kind === 'mission') {
                return (
                  <g key={`m-${idx}`} transform={`translate(${b.x}, ${b.z})`}>
                    <circle r={9.5} fill="rgba(250, 204, 21, 0.25)" stroke="#facc15" strokeWidth="1.5" />
                    <circle r={4.5} fill="#facc15" stroke="#1c1917" strokeWidth="1" />
                  </g>
                );
              }
              if (b.kind === 'barricade') {
                return (
                  <rect
                    key={`bar-${idx}`}
                    x={b.x - 5}
                    y={b.z - 2.5}
                    width={10}
                    height={5}
                    rx="1"
                    fill="#facc15"
                    stroke="#ef4444"
                    strokeWidth="1.5"
                  />
                );
              }
              if (b.kind === 'police') {
                return (
                  <circle
                    key={`p-${idx}`}
                    cx={b.x}
                    cy={b.z}
                    r={4.8}
                    fill="#ef4444"
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                );
              }
              return <circle key={`v-${idx}`} cx={b.x} cy={b.z} r={3.2} fill="#93c5fd" />;
            })}

            {/* Player Arrow */}
            <g
              transform={`translate(${hud.playerX}, ${hud.playerZ}) rotate(${
                (-hud.playerYaw * 180) / Math.PI
              })`}
            >
              <polygon
                points="0,-10 7,8 0,4 -7,8"
                fill="#f97316"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
            </g>
          </svg>
        </div>

        {/* Footer Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-stone-800 text-xs text-stone-300">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
              <span>You</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 inline-block" />
              <span>Passenger Fare</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-sky-400 inline-block" />
              <span>{airport.code} Airport Gate</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 border border-pink-500 inline-block" />
              <span>Respray Garage</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-500 border border-yellow-400 inline-block" />
              <span>Gun Shop</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-300 inline-block" />
              <span>Parked Vehicles</span>
            </span>
          </div>

          <span className="text-stone-400 font-mono-num">
            {hud.mission
              ? `${hud.mission.stage === 'pickup' ? 'Pickup' : 'Dropoff'}: ${hud.mission.stage === 'pickup' ? hud.mission.pickupLabel : hud.mission.dropoffLabel} (${hud.mission.distanceMeters}m)`
              : 'Free Roam'}
          </span>
        </div>
      </div>
    </div>
  );
};
