/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Code2, Play, RotateCcw, Volume2, VolumeX, Gamepad2, CloudRain, Plane, Map, LogOut } from 'lucide-react';
import { AirportModal } from './components/AirportModal';
import { CityMapModal } from './components/CityMapModal';
import { GameHUD } from './components/GameHUD';
import { GodotBlueprintModal } from './components/GodotBlueprintModal';
import { GunShopModal } from './components/GunShopModal';
import { ResprayGarageModal } from './components/ResprayGarageModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { GunShopItemId } from './game/armory';
import { MumbaiGameEngine } from './game/engine';
import { AlloyRimStyleId, NeonBodyColorId } from './game/respray';
import { CityId, HudSnapshot, InputState } from './game/types';

const CITY_DISPLAY: Record<CityId, string> = {
  mumbai: 'Mumbai',
  delhi: 'New Delhi',
  ahmedabad: 'Ahmedabad',
  kochi: 'Kochi',
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'foot',
  cameraMode: 'third',
  weather: 'clear',
  city: 'mumbai',
  airportCode: 'BOM',
  airportName: 'Chhatrapati Shivaji Maharaj Intl Airport',
  atAirportGate: false,
  airportGateX: 168,
  airportGateZ: 0,
  atGarage: false,
  garageX: 17,
  garageZ: -13.5,
  garageVehicleKind: null,
  garageVehicleName: null,
  garageBodyColor: 'stock',
  garageRimStyle: 'stock',
  garageLicensePlate: 'MH-01-AB-1234',
  atGunShop: false,
  gunShopX: -17,
  gunShopZ: -13.5,
  vehicleName: 'On Foot',
  vehicleKind: null,
  nearbyVehicleName: null,
  speedKmh: 0,
  health: 100,
  maxHealth: 100,
  cash: 500,
  wantedStars: 0,
  wantedCooldownRatio: 0,
  boostCharge: 100,
  missionsCompleted: 0,
  kills: 0,
  weaponId: 'pistol',
  weaponName: '9mm Pistol',
  ammo: 36,
  ammoCounts: { pistol: 36, rifle: 90, rpg: 4 },
  gunUpgrades: { pistol: false, rifle: false, rpg: false },
  deathCause: null,
  mission: null,
  bannerText: null,
  muted: false,
  playerX: -14,
  playerZ: 14,
  playerYaw: 0,
  blips: [],
  landmarks: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MumbaiGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showGodotModal, setShowGodotModal] = useState(false);
  const [showAirportModal, setShowAirportModal] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showGarageModal, setShowGarageModal] = useState(false);
  const [showGunShopModal, setShowGunShopModal] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new MumbaiGameEngine(
      mountEl,
      (snap) => setHud(snap),
      undefined,
      (lost) => setContextLost(lost),
      () => {
        setShowMapModal(false);
        setShowGarageModal(false);
        setShowGunShopModal(false);
        setShowAirportModal(true);
      },
      () => {
        setShowAirportModal(false);
        setShowGarageModal(false);
        setShowGunShopModal(false);
        setShowMapModal((v) => !v);
      },
      () => {
        setShowAirportModal(false);
        setShowMapModal(false);
        setShowGunShopModal(false);
        setShowGarageModal(true);
      },
      () => {
        setShowAirportModal(false);
        setShowMapModal(false);
        setShowGarageModal(false);
        setShowGunShopModal(true);
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePreviewRespray = useCallback(
    (bodyColor: NeonBodyColorId, rimStyle: AlloyRimStyleId, licensePlate: string) => {
      engineRef.current?.previewRespray(bodyColor, rimStyle, licensePlate);
    },
    [],
  );

  const handlePurchaseRespray = useCallback(
    (bodyColor: NeonBodyColorId, rimStyle: AlloyRimStyleId, licensePlate: string) => {
      if (!engineRef.current) return { ok: false, reason: 'Engine not ready.' };
      return engineRef.current.purchaseRespray(bodyColor, rimStyle, licensePlate);
    },
    [],
  );

  const handlePurchaseGunShopItem = useCallback((id: GunShopItemId) => {
    if (!engineRef.current) return { ok: false, reason: 'Engine not ready.' };
    return engineRef.current.purchaseGunShopItem(id);
  }, []);

  const handleCloseGarage = useCallback(() => {
    engineRef.current?.restoreVehicleRespray();
    setShowGarageModal(false);
  }, []);

  const handleTouchInput = (partial: Partial<InputState>) => {
    engineRef.current?.setTouchInput(partial);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL Viewport Mount */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Mumbai Drift 3D City Viewport"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(20, 17, 15, 0.94)' }}
        >
          <div className="max-w-md text-center space-y-3">
            <h2 className="font-display text-2xl font-bold text-amber-400">
              Graphics Context Paused
            </h2>
            <p className="text-sm text-stone-300">
              Your device temporarily reclaimed the 3D graphics context. Reload the tab to resume driving.
            </p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleOverlay
          city={hud.city}
          onSelectCity={(c) => engineRef.current?.setCity(c)}
          onStart={() => engineRef.current?.startGame()}
          onOpenGodot={() => setShowGodotModal(true)}
        />
      )}

      {/* Active Gameplay HUD & Optional Touch Controls */}
      {hud.phase === 'playing' && (
        <>
          <GameHUD
            hud={hud}
            touchEnabled={touchEnabled}
            onToggleTouch={() => setTouchEnabled((v) => !v)}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleCamera={() => engineRef.current?.toggleCameraMode()}
            onCycleWeather={() => engineRef.current?.cycleWeather()}
            onOpenAirports={() => setShowAirportModal(true)}
            onOpenMap={() => setShowMapModal(true)}
            onOpenGarage={() => engineRef.current?.openResprayGarage()}
            onOpenGunShop={() => engineRef.current?.openGunShop()}
            onPause={() => engineRef.current?.pauseGame()}
            onInteract={() => engineRef.current?.toggleVehicleInteract()}
            onSelectWeapon={(w) => engineRef.current?.setWeapon(w)}
          />
          {touchEnabled && (
            <TouchControls
              mode={hud.mode}
              cameraMode={hud.cameraMode}
              weather={hud.weather}
              weaponLabel={
                hud.weaponId === 'melee'
                  ? 'FIST'
                  : hud.weaponId === 'pistol'
                    ? `9MM (${hud.ammo ?? 0})`
                    : hud.weaponId === 'rifle'
                      ? `AK (${hud.ammo ?? 0})`
                      : `RPG (${hud.ammo ?? 0})`
              }
              canEnterVehicle={Boolean(hud.nearbyVehicleName)}
              atAirportGate={hud.atAirportGate}
              onInputChange={handleTouchInput}
              onInteract={() => engineRef.current?.toggleVehicleInteract()}
              onOpenAirport={() => setShowAirportModal(true)}
              onHorn={() => engineRef.current?.triggerHorn()}
              onToggleCamera={() => engineRef.current?.toggleCameraMode()}
              onCycleWeather={() => engineRef.current?.cycleWeather()}
              onCycleWeapon={() => engineRef.current?.cycleWeapon()}
            />
          )}
        </>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(12, 10, 9, 0.82)' }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-stone-900 border border-stone-700 p-6 shadow-2xl space-y-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-400">Game Paused</h2>
              <p className="text-xs text-stone-400 mt-1">
                Cash ₹{hud.cash.toLocaleString('en-IN')} · Fares {hud.missionsCompleted}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-100 text-sm font-medium cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Run</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTouchEnabled((v) => !v)}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4 text-amber-400" />
                  <span>{touchEnabled ? 'Hide Touch' : 'Touch Pad'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
                >
                  {hud.muted ? (
                    <VolumeX className="w-4 h-4 text-stone-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-400" />
                  )}
                  <span>{hud.muted ? 'Unmute' : 'Sound On'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.resumeGame();
                    setShowAirportModal(true);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
                >
                  <Plane className="w-4 h-4 text-sky-400" />
                  <span>
                    {hud.airportCode} · {CITY_DISPLAY[hud.city]}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleWeather()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
                >
                  <CloudRain className="w-4 h-4 text-amber-400" />
                  <span>
                    {hud.weather === 'clear'
                      ? 'Clear'
                      : hud.weather === 'monsoon'
                        ? 'Monsoon'
                        : hud.weather === 'night'
                          ? 'Night'
                          : 'Dusk'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resumeGame();
                  setShowMapModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-medium cursor-pointer"
              >
                <Map className="w-4 h-4 text-amber-400" />
                <span>Open Full City &amp; Airport Map</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGodotModal(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-stone-700 hover:bg-stone-800 text-stone-200 text-xs font-medium cursor-pointer"
              >
                <Code2 className="w-4 h-4 text-amber-400" />
                <span>Godot 4.x Blueprint &amp; GDScript</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowAirportModal(false);
                  setShowMapModal(false);
                  setShowGarageModal(false);
                  setShowGunShopModal(false);
                  setShowGodotModal(false);
                  engineRef.current?.quitToTitle();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-800/70 text-red-200 text-sm font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-red-400" />
                <span>Quit to Title</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wasted / Busted Game Over Modal */}
      {hud.phase === 'busted' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(18, 10, 10, 0.86)' }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-stone-900 border border-red-500/40 p-6 shadow-2xl text-center space-y-5">
            <div>
              <h2 className="font-display text-3xl font-bold text-red-400 tracking-wide">
                {hud.deathCause === 'busted' || !hud.deathCause ? 'BUSTED!' : 'WASTED!'}
              </h2>
              <p className="text-sm text-stone-300 mt-1">
                {hud.deathCause === 'drowned'
                  ? `You drowned off the ${CITY_DISPLAY[hud.city]} waterfront pier.`
                  : hud.deathCause === 'explosion'
                    ? 'You were caught in a lethal blast.'
                    : hud.deathCause === 'gunfire'
                      ? `Armed ${CITY_DISPLAY[hud.city]} Police gunned you down.`
                      : hud.deathCause === 'traffic'
                        ? 'You were run over by speeding street traffic.'
                        : hud.deathCause === 'crash'
                          ? 'Fatal high-speed collision on the avenue.'
                          : hud.city === 'delhi'
                            ? 'Delhi Police caught up with you near India Gate.'
                            : hud.city === 'ahmedabad'
                              ? 'Ahmedabad Police caught up with you near Three-Gate Arch.'
                              : hud.city === 'kochi'
                                ? 'Kochi Police caught up with you near Fort Kochi Lighthouse.'
                                : 'Mumbai Police caught up with you near Shivaji Square.'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 py-3 border-y border-stone-800">
              <div>
                <div className="text-[11px] text-stone-400">Cash</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400">
                  ₹{hud.cash.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Fares</div>
                <div className="font-mono-num text-lg font-bold text-amber-400">
                  {hud.missionsCompleted}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-stone-400">Takedowns</div>
                <div className="font-mono-num text-lg font-bold text-red-400">
                  {hud.kills}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Hit the Streets Again</span>
            </button>
          </div>
        </div>
      )}

      {/* Full City & Airport Map */}
      {showMapModal && (
        <CityMapModal
          hud={hud}
          onOpenAirports={() => setShowAirportModal(true)}
          onClose={() => setShowMapModal(false)}
        />
      )}

      {/* International Airports Departures Board */}
      {showAirportModal && (
        <AirportModal
          currentCity={hud.city}
          onSelectAirport={(c) => engineRef.current?.flyToCity(c)}
          onClose={() => setShowAirportModal(false)}
        />
      )}

      {/* Desi Customs Respray Garage Shop */}
      {showGarageModal && hud.phase === 'playing' && hud.garageVehicleName && (
        <ResprayGarageModal
          vehicleName={hud.garageVehicleName}
          cash={hud.cash}
          currentBodyColor={hud.garageBodyColor}
          currentRimStyle={hud.garageRimStyle}
          currentLicensePlate={hud.garageLicensePlate}
          onPreview={handlePreviewRespray}
          onPurchase={handlePurchaseRespray}
          onClose={handleCloseGarage}
        />
      )}

      {/* Desi Armory Gun Shop */}
      {showGunShopModal && hud.phase === 'playing' && (
        <GunShopModal
          cash={hud.cash}
          health={hud.health}
          maxHealth={hud.maxHealth}
          ammoCounts={hud.ammoCounts}
          gunUpgrades={hud.gunUpgrades}
          onPurchase={handlePurchaseGunShopItem}
          onClose={() => setShowGunShopModal(false)}
        />
      )}

      {/* Godot 4.x Developer Blueprint Modal */}
      {showGodotModal && (
        <GodotBlueprintModal onClose={() => setShowGodotModal(false)} />
      )}
    </main>
  );
}
