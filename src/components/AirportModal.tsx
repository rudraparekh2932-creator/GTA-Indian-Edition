import React, { useEffect } from 'react';
import { Plane, X, MapPin } from 'lucide-react';
import { AIRPORT_LIST, AIRPORTS } from '../game/airports';
import { CityId } from '../game/types';

interface AirportModalProps {
  currentCity: CityId;
  onSelectAirport: (city: CityId) => void;
  onClose: () => void;
}

export const AirportModal: React.FC<AirportModalProps> = ({
  currentCity,
  onSelectAirport,
  onClose,
}) => {
  const origin = AIRPORTS[currentCity];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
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
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(12, 10, 9, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="International Airport Departures"
    >
      <div className="w-full max-w-xl rounded-2xl bg-stone-900 border border-stone-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-stone-800">
          <div>
            <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
              <Plane className="w-4 h-4 shrink-0" />
              <span>Departing from {origin.code}</span>
              <span aria-hidden="true">·</span>
              <span>{origin.terminalLabel}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-stone-100 mt-1">
              International Airport Departures
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Select any Indian airport to fly across cities and land at its arrival terminal.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-stone-700 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close Departures Board"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Airport Flight List */}
        <div className="p-6 space-y-3">
          {AIRPORT_LIST.map((airport) => {
            const isCurrent = airport.city === currentCity;
            return (
              <div
                key={airport.city}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border transition-colors ${
                  isCurrent
                    ? 'bg-stone-800/70 border-sky-500/40'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num text-sm font-bold text-amber-400">
                      {airport.code}
                    </span>
                    <span className="font-display text-base font-bold text-stone-100 truncate">
                      {airport.cityLabel}
                    </span>
                  </div>
                  <div className="text-xs text-stone-300 mt-0.5 truncate">
                    {airport.airportName}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-stone-400 mt-1">
                    <span>{airport.terminalLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{airport.routeSummary}</span>
                  </div>
                </div>

                <div className="shrink-0">
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-700 text-xs font-medium text-sky-300 whitespace-nowrap">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Current Airport</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectAirport(airport.city);
                        onClose();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plane className="w-3.5 h-3.5" />
                      <span>Fly to {airport.code}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
