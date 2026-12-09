import React, { useEffect, useState } from 'react';
import { Paintbrush, Sparkles, Check, X, Disc, RefreshCw, CreditCard } from 'lucide-react';
import {
  ALLOY_RIM_STYLES,
  AlloyRimStyleId,
  INDIAN_STATE_PLATES,
  LICENSE_PLATE_FEE,
  NEON_BODY_COLORS,
  NeonBodyColorId,
  generateRandomPlate,
  getAlloyRimOption,
  getNeonBodyOption,
  normalizeLicensePlate,
} from '../game/respray';

interface ResprayGarageModalProps {
  vehicleName: string;
  cash: number;
  currentBodyColor: NeonBodyColorId;
  currentRimStyle: AlloyRimStyleId;
  currentLicensePlate: string;
  onPreview: (
    bodyColor: NeonBodyColorId,
    rimStyle: AlloyRimStyleId,
    licensePlate: string,
  ) => void;
  onPurchase: (
    bodyColor: NeonBodyColorId,
    rimStyle: AlloyRimStyleId,
    licensePlate: string,
  ) => { ok: boolean; reason?: string };
  onClose: () => void;
}

export const ResprayGarageModal: React.FC<ResprayGarageModalProps> = ({
  vehicleName,
  cash,
  currentBodyColor,
  currentRimStyle,
  currentLicensePlate,
  onPreview,
  onPurchase,
  onClose,
}) => {
  const [selectedBody, setSelectedBody] = useState<NeonBodyColorId>(currentBodyColor);
  const [selectedRim, setSelectedRim] = useState<AlloyRimStyleId>(currentRimStyle);
  const [plateInput, setPlateInput] = useState<string>(currentLicensePlate);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedPlate = normalizeLicensePlate(plateInput);
  const activeStateCode = normalizedPlate.slice(0, 2);

  useEffect(() => {
    onPreview(selectedBody, selectedRim, normalizedPlate);
  }, [selectedBody, selectedRim, normalizedPlate, onPreview]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (e.code === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.code === 'KeyB' && !isTyping) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const bodyCost =
    selectedBody === currentBodyColor || selectedBody === 'stock'
      ? 0
      : getNeonBodyOption(selectedBody).price;
  const rimCost =
    selectedRim === currentRimStyle || selectedRim === 'stock'
      ? 0
      : getAlloyRimOption(selectedRim).price;
  const plateChanged = normalizedPlate !== normalizeLicensePlate(currentLicensePlate);
  const plateCost = plateChanged ? LICENSE_PLATE_FEE : 0;
  const totalCost = bodyCost + rimCost + plateCost;
  const hasChanges =
    selectedBody !== currentBodyColor || selectedRim !== currentRimStyle || plateChanged;
  const canAfford = totalCost <= cash;

  const handleSelectStatePrefix = (code: string, sampleRto: string) => {
    const parts = normalizedPlate.split('-');
    if (parts.length >= 4) {
      parts[0] = code;
      parts[1] = sampleRto;
      setPlateInput(parts.slice(0, 4).join('-'));
    } else {
      setPlateInput(`${code}-${sampleRto}-AB-1234`);
    }
    setErrorMsg(null);
  };

  const handleApply = () => {
    const res = onPurchase(selectedBody, selectedRim, normalizedPlate);
    if (!res.ok) {
      setErrorMsg(res.reason || 'Unable to apply respray.');
      return;
    }
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.56)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Desi Customs Respray Garage"
    >
      <div className="w-full max-w-md rounded-2xl bg-stone-900 border border-cyan-500/40 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-semibold">
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>Desi Customs · Live 3D Bay</span>
            </div>
            <h2 className="font-display text-xl font-bold text-stone-100 mt-0.5 truncate">
              {vehicleName}
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Customize neon paint, alloy rims, and Indian state license plates live.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num text-xs font-bold px-2.5 py-1.5 rounded-lg bg-stone-950 border border-emerald-500/30 text-emerald-400">
              ₹{cash.toLocaleString('en-IN')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-stone-700 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors cursor-pointer"
              aria-label="Close Respray Garage"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Customizer Options */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Custom Indian State License Plate */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-stone-200 uppercase tracking-wider">
                <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                <span>Indian State License Plate</span>
              </div>
              <span className="text-[11px] font-mono-num text-amber-400">
                {plateChanged ? `₹${LICENSE_PLATE_FEE}` : 'EQUIP'}
              </span>
            </div>

            {/* Live Miniature HSRP Plate Preview */}
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-stone-950/80 border border-stone-800 p-2.5">
              <div
                className="flex-1 h-11 rounded-md border-2 border-stone-950 overflow-hidden flex items-stretch shadow-inner"
                style={{
                  background: 'linear-gradient(180deg, #fef08a 0%, #facc15 55%, #eab308 100%)',
                }}
              >
                <div className="w-9 bg-blue-700 flex flex-col items-center justify-center border-r border-stone-950/30 shrink-0">
                  <span className="w-3 h-3 rounded-full border border-sky-300 mb-0.5" />
                  <span className="text-[8px] font-display font-bold text-white leading-none">
                    IND
                  </span>
                </div>
                <div className="flex-1 flex items-center justify-center px-2">
                  <span className="font-mono-num text-base sm:text-lg font-extrabold text-slate-950 tracking-wider">
                    {normalizedPlate}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const validState = INDIAN_STATE_PLATES.some((s) => s.code === activeStateCode)
                    ? activeStateCode
                    : 'MH';
                  setPlateInput(generateRandomPlate(validState));
                  setErrorMsg(null);
                }}
                title="Generate Random Plate"
                className="h-11 px-3 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                <span>Random</span>
              </button>
            </div>

            {/* Custom Plate Input */}
            <input
              type="text"
              value={plateInput}
              maxLength={14}
              placeholder="e.g. MH-01-AB-1234"
              onChange={(e) => {
                setPlateInput(e.target.value.toUpperCase());
                setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
              }}
              aria-label="Custom Indian License Plate Number"
              className="w-full px-3 py-2 rounded-xl bg-stone-950 border border-stone-700 focus:border-amber-400 focus:outline-none font-mono-num text-sm font-bold text-stone-100 uppercase tracking-wider mb-2"
            />

            {/* State Quick-Pick Chips */}
            <div className="grid grid-cols-4 gap-1.5">
              {INDIAN_STATE_PLATES.map((st) => {
                const selected = activeStateCode === st.code;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => handleSelectStatePrefix(st.code, st.sampleRto)}
                    className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-stone-950/70 border-stone-800 hover:border-stone-600 text-stone-300'
                    }`}
                  >
                    <div className="font-mono-num text-xs font-bold leading-tight">{st.code}</div>
                    <div className="text-[9px] text-stone-400 truncate">{st.state}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Neon Body Colors */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-stone-200 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Neon Body Respray</span>
              </div>
              <span className="text-[11px] font-mono-num text-stone-400">
                {getNeonBodyOption(selectedBody).name}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {NEON_BODY_COLORS.map((c) => {
                const active = selectedBody === c.id;
                const owned = currentBodyColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedBody(c.id);
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-stone-800 border-cyan-400 text-white'
                        : 'bg-stone-950/70 border-stone-800 hover:border-stone-600 text-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-md border border-white/25 shrink-0"
                        style={{
                          backgroundColor: c.swatchHex,
                          boxShadow:
                            c.id !== 'stock' ? `0 0 10px ${c.swatchHex}88` : undefined,
                        }}
                      />
                      <span className="text-xs font-medium truncate">{c.name}</span>
                    </div>
                    <span className="text-[11px] font-mono-num shrink-0 text-amber-400">
                      {owned ? 'EQUIP' : c.price === 0 ? 'FREE' : `₹${c.price}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Alloy Rim Styles */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-stone-200 uppercase tracking-wider">
                <Disc className="w-3.5 h-3.5 text-pink-400" />
                <span>Alloy Rims &amp; Lips</span>
              </div>
              <span className="text-[11px] font-mono-num text-stone-400">
                {getAlloyRimOption(selectedRim).name}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ALLOY_RIM_STYLES.map((r) => {
                const active = selectedRim === r.id;
                const owned = currentRimStyle === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedRim(r.id);
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-stone-800 border-pink-400 text-white'
                        : 'bg-stone-950/70 border-stone-800 hover:border-stone-600 text-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: r.swatchHex,
                          borderColor: r.accentHex,
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-stone-950" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{r.name}</div>
                        <div className="text-[10px] text-stone-400 truncate">{r.description}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-num shrink-0 text-amber-400">
                      {owned ? 'EQUIP' : r.price === 0 ? 'FREE' : `₹${r.price}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-red-950/70 border border-red-700/70 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 py-4 border-t border-stone-800 bg-stone-950/70 flex items-center justify-between gap-3">
          <div className="text-xs">
            <div className="text-stone-400">Upgrade Total (+Free Repair)</div>
            <div className="font-mono-num text-base font-bold text-amber-400">
              {totalCost === 0 ? 'FREE' : `₹${totalCost}`}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2.5 rounded-xl border border-stone-700 hover:bg-stone-800 text-stone-300 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasChanges || !canAfford}
              onClick={handleApply}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-display font-bold text-xs transition-colors ${
                !hasChanges || !canAfford
                  ? 'bg-stone-800 text-stone-500 cursor-not-allowed'
                  : 'bg-cyan-400 hover:bg-cyan-300 text-stone-950 cursor-pointer'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>{hasChanges ? 'Apply Customs' : 'Equipped'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
