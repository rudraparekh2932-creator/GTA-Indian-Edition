import React, { useRef, useState } from 'react';
import { CameraViewMode, InputState, WeatherKind } from '../game/types';

const WEATHER_SHORT: Record<WeatherKind, string> = {
  dusk: 'DUSK',
  clear: 'SUN',
  monsoon: 'RAIN',
  night: 'NIGHT',
};

interface TouchControlsProps {
  mode: 'foot' | 'vehicle';
  cameraMode: CameraViewMode;
  weather: WeatherKind;
  weaponLabel: string;
  canEnterVehicle: boolean;
  atAirportGate: boolean;
  onInputChange: (partial: Partial<InputState>) => void;
  onInteract: () => void;
  onOpenAirport: () => void;
  onHorn: () => void;
  onToggleCamera: () => void;
  onCycleWeather: () => void;
  onCycleWeapon: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  mode,
  cameraMode,
  weather,
  weaponLabel,
  canEnterVehicle,
  atAirportGate,
  onInputChange,
  onInteract,
  onOpenAirport,
  onHorn,
  onToggleCamera,
  onCycleWeather,
  onCycleWeapon,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setKnobOffset({ x: ox, y: oy });

    const normX = ox / maxR;
    const normY = -oy / maxR; // up = +1
    if (mode === 'vehicle') {
      // Steering from stick X; in vehicle mode stick Y also allows gentle throttle
      onInputChange({ moveX: normX });
    } else {
      onInputChange({ moveX: normX, moveY: normY });
    }
  };

  const resetStick = () => {
    activePointer.current = null;
    setKnobOffset({ x: 0, y: 0 });
    if (mode === 'vehicle') {
      onInputChange({ moveX: 0 });
    } else {
      onInputChange({ moveX: 0, moveY: 0 });
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-4 md:p-6 pointer-events-none">
      {/* Left Virtual Joystick (CanvasLayer / TouchScreenButton style) */}
      <div
        ref={stickRef}
        onPointerDown={(e) => {
          activePointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointer.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointer.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative w-32 h-32 rounded-full border-2 border-amber-400/50 flex items-center justify-center touch-none"
        style={{ backgroundColor: 'rgba(20, 17, 15, 0.72)' }}
      >
        <div
          className="w-14 h-14 rounded-full bg-amber-500 border-2 border-amber-200 shadow-lg"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Action Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        <div className="flex flex-wrap justify-end items-center gap-2">
          {atAirportGate && (
            <button
              type="button"
              onClick={onOpenAirport}
              className="min-w-[54px] min-h-[46px] px-3.5 rounded-xl bg-sky-500 active:bg-sky-400 text-stone-950 font-display font-bold text-xs tracking-wide whitespace-nowrap shrink-0"
            >
              FLY
            </button>
          )}
          {(canEnterVehicle || mode === 'vehicle') && (
            <button
              type="button"
              onClick={onInteract}
              className="min-w-[54px] min-h-[46px] px-3.5 rounded-xl bg-amber-500 active:bg-amber-400 text-stone-950 font-display font-bold text-xs tracking-wide whitespace-nowrap shrink-0"
            >
              {mode === 'vehicle' ? 'EXIT' : 'DRIVE'}
            </button>
          )}
          <button
            type="button"
            onClick={onCycleWeapon}
            className="min-w-[54px] min-h-[46px] px-3 rounded-xl border border-amber-400/50 text-amber-300 font-display font-bold text-xs whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.88)' }}
          >
            {weaponLabel}
          </button>
          <button
            type="button"
            onPointerDown={() => onInputChange({ fire: true })}
            onPointerUp={() => onInputChange({ fire: false })}
            onPointerLeave={() => onInputChange({ fire: false })}
            onPointerCancel={() => onInputChange({ fire: false })}
            className="min-w-[60px] min-h-[46px] px-3.5 rounded-xl bg-red-600 active:bg-red-500 text-white font-display font-bold text-xs tracking-wide whitespace-nowrap shrink-0"
          >
            FIRE
          </button>
          <button
            type="button"
            onClick={onCycleWeather}
            className="min-w-[50px] min-h-[46px] px-3 rounded-xl border border-white/20 text-amber-300 font-display font-bold text-xs whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.85)' }}
          >
            {WEATHER_SHORT[weather]}
          </button>
          <button
            type="button"
            onClick={onToggleCamera}
            className={`min-w-[48px] min-h-[46px] px-3 rounded-xl border font-display font-bold text-xs whitespace-nowrap shrink-0 ${
              cameraMode === 'first'
                ? 'bg-amber-500 text-stone-950 border-amber-400'
                : 'border-white/20 text-stone-100'
            }`}
            style={cameraMode === 'first' ? undefined : { backgroundColor: 'rgba(20, 17, 15, 0.85)' }}
          >
            {cameraMode === 'first' ? '1ST' : '3RD'}
          </button>
          <button
            type="button"
            onClick={onHorn}
            className="min-w-[52px] min-h-[46px] px-3 rounded-xl border border-white/20 text-stone-100 font-display font-bold text-xs whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(20, 17, 15, 0.85)' }}
          >
            HORN
          </button>
          <button
            type="button"
            onPointerDown={() => onInputChange({ boost: true, sprint: true })}
            onPointerUp={() => onInputChange({ boost: false, sprint: false })}
            onPointerLeave={() => onInputChange({ boost: false, sprint: false })}
            className="min-w-[56px] min-h-[46px] px-3.5 rounded-xl bg-orange-600 active:bg-orange-500 text-white font-display font-bold text-xs whitespace-nowrap shrink-0"
          >
            {mode === 'vehicle' ? 'NITRO' : 'SPRINT'}
          </button>
        </div>

        {mode === 'vehicle' && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={() => onInputChange({ moveY: -1, handbrake: true })}
              onPointerUp={() => onInputChange({ moveY: 0, handbrake: false })}
              onPointerLeave={() => onInputChange({ moveY: 0, handbrake: false })}
              className="min-w-[74px] min-h-[54px] px-4 rounded-xl bg-red-600/90 active:bg-red-500 text-white font-display font-bold text-sm"
            >
              BRAKE
            </button>
            <button
              type="button"
              onPointerDown={() => onInputChange({ moveY: 1 })}
              onPointerUp={() => onInputChange({ moveY: 0 })}
              onPointerLeave={() => onInputChange({ moveY: 0 })}
              className="min-w-[82px] min-h-[54px] px-5 rounded-xl bg-emerald-600/90 active:bg-emerald-500 text-white font-display font-bold text-sm"
            >
              GAS
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
