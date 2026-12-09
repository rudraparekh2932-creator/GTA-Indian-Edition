import React, { useEffect, useState } from 'react';
import { Crosshair, Shield, Flame, Check, X, ShoppingBag } from 'lucide-react';
import { GUN_SHOP_ITEMS, GunShopItem, GunShopItemId } from '../game/armory';

interface GunShopModalProps {
  cash: number;
  health: number;
  maxHealth: number;
  ammoCounts: Record<'pistol' | 'rifle' | 'rpg', number>;
  gunUpgrades: Record<'pistol' | 'rifle' | 'rpg', boolean>;
  onPurchase: (id: GunShopItemId) => { ok: boolean; reason?: string };
  onClose: () => void;
}

const CATEGORY_SECTIONS: {
  key: GunShopItem['category'];
  title: string;
  Icon: React.FC<{ className?: string }>;
  accentClass: string;
}[] = [
  { key: 'ammo', title: 'Ammo & Heavy Ordnance', Icon: Crosshair, accentClass: 'text-amber-400' },
  { key: 'armor', title: 'Body Armor & Trauma Care', Icon: Shield, accentClass: 'text-sky-400' },
  { key: 'upgrade', title: 'Permanent Weapon Upgrades', Icon: Flame, accentClass: 'text-red-400' },
];

export const GunShopModal: React.FC<GunShopModalProps> = ({
  cash,
  health,
  maxHealth,
  ammoCounts,
  gunUpgrades,
  onPurchase,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyK') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const isAlreadyMaxed = (id: GunShopItemId): boolean => {
    if (id === 'pistol_upgrade') return gunUpgrades.pistol;
    if (id === 'rifle_upgrade') return gunUpgrades.rifle;
    if (id === 'rpg_upgrade') return gunUpgrades.rpg;
    if (id === 'medkit') return health >= maxHealth;
    if (id === 'kevlar_vest') return maxHealth >= 150 && health >= 150;
    return false;
  };

  const handleBuy = (item: GunShopItem) => {
    const res = onPurchase(item.id);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.reason || 'Purchase failed.' });
      return;
    }
    setFeedback({ kind: 'ok', text: `Equipped ${item.name}!` });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Desi Armory Gun Shop"
    >
      <div className="w-full max-w-md rounded-2xl bg-stone-900 border border-red-500/45 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-red-400 font-semibold">
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>Desi Armory · Street Ordnance</span>
            </div>
            <h2 className="font-display text-xl font-bold text-stone-100 mt-0.5 truncate">
              Gun Shop &amp; Tactical Gear
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Stock up on rockets, armor, and high-damage upgrades.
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
              aria-label="Close Gun Shop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Arsenal Status Strip */}
        <div className="grid grid-cols-4 gap-2 px-5 py-3 bg-stone-950/75 border-b border-stone-800 text-center">
          <div className="rounded-lg bg-stone-900/90 border border-stone-800 py-1.5 px-1">
            <div className="text-[10px] text-stone-400">HP / ARMOR</div>
            <div className="font-mono-num text-xs font-bold text-emerald-400">
              {health}/{maxHealth}
            </div>
          </div>
          <div className="rounded-lg bg-stone-900/90 border border-stone-800 py-1.5 px-1">
            <div className="text-[10px] text-stone-400">9MM</div>
            <div className="font-mono-num text-xs font-bold text-amber-300">
              {ammoCounts.pistol}
            </div>
          </div>
          <div className="rounded-lg bg-stone-900/90 border border-stone-800 py-1.5 px-1">
            <div className="text-[10px] text-stone-400">AK-47</div>
            <div className="font-mono-num text-xs font-bold text-amber-300">
              {ammoCounts.rifle}
            </div>
          </div>
          <div className="rounded-lg bg-stone-900/90 border border-stone-800 py-1.5 px-1">
            <div className="text-[10px] text-stone-400">RPG</div>
            <div className="font-mono-num text-xs font-bold text-red-400">
              {ammoCounts.rpg}
            </div>
          </div>
        </div>

        {/* Categorized Armory Catalog */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {CATEGORY_SECTIONS.map(({ key, title, Icon, accentClass }) => {
            const items = GUN_SHOP_ITEMS.filter((i) => i.category === key);
            return (
              <div key={key}>
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-stone-200 uppercase tracking-wider mb-2.5">
                  <Icon className={`w-3.5 h-3.5 ${accentClass}`} />
                  <span>{title}</span>
                </div>

                <div className="space-y-2">
                  {items.map((item) => {
                    const maxed = isAlreadyMaxed(item.id);
                    const affordable = cash >= item.price;
                    const disabled = maxed || !affordable;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border bg-stone-950/75 border-stone-800"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-stone-100 truncate">
                              {item.name}
                            </span>
                            <span className="text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded bg-stone-800 text-amber-300 shrink-0">
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                            {item.subtitle}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleBuy(item)}
                          className={`shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg font-display font-bold text-xs transition-colors ${
                            maxed
                              ? 'bg-emerald-950/60 border border-emerald-600/40 text-emerald-300 cursor-default'
                              : !affordable
                                ? 'bg-stone-800 text-stone-500 cursor-not-allowed'
                                : 'bg-red-500 hover:bg-red-400 text-stone-950 cursor-pointer'
                          }`}
                        >
                          {maxed ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{item.category === 'upgrade' ? 'OWNED' : 'FULL'}</span>
                            </>
                          ) : (
                            <>
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span className="font-mono-num">₹{item.price}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {feedback && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs ${
                feedback.kind === 'error'
                  ? 'bg-red-950/70 border-red-700/70 text-red-200'
                  : 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-800 bg-stone-950/75 flex items-center justify-between">
          <span className="text-[11px] text-stone-400">
            Press <span className="text-amber-400 font-bold">K</span> or{' '}
            <span className="text-amber-400 font-bold">Esc</span> to return to the street
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
