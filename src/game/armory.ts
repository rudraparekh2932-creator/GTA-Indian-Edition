export type GunShopItemId =
  | 'pistol_ammo'
  | 'rifle_ammo'
  | 'rpg_ammo'
  | 'full_arsenal'
  | 'medkit'
  | 'kevlar_vest'
  | 'pistol_upgrade'
  | 'rifle_upgrade'
  | 'rpg_upgrade';

export interface GunShopItem {
  id: GunShopItemId;
  category: 'ammo' | 'armor' | 'upgrade';
  name: string;
  subtitle: string;
  price: number;
  badge: string;
}

export const GUN_SHOP_ITEMS: GunShopItem[] = [
  {
    id: 'pistol_ammo',
    category: 'ammo',
    name: '9mm Pistol Clips',
    subtitle: '+36 Pistol rounds for fast street takedowns.',
    price: 140,
    badge: '+36 RDS',
  },
  {
    id: 'rifle_ammo',
    category: 'ammo',
    name: 'AK-47 Steel Drums',
    subtitle: '+90 Rifle rounds to shred traffic and police SUVs.',
    price: 280,
    badge: '+90 RDS',
  },
  {
    id: 'rpg_ammo',
    category: 'ammo',
    name: 'RPG-7 Warhead Pack',
    subtitle: '+4 High-Explosive rockets for instant car explosions.',
    price: 480,
    badge: '+4 RPG',
  },
  {
    id: 'full_arsenal',
    category: 'ammo',
    name: 'Full Street Arsenal',
    subtitle: 'Restocks +48 Pistol, +120 AK-47, and +6 RPG rockets.',
    price: 780,
    badge: 'ALL AMMO',
  },
  {
    id: 'medkit',
    category: 'armor',
    name: 'Trauma First-Aid Kit',
    subtitle: 'Patches gunshot wounds and restores +60 HP immediately.',
    price: 120,
    badge: '+60 HP',
  },
  {
    id: 'kevlar_vest',
    category: 'armor',
    name: 'Heavy Kevlar Armor',
    subtitle: 'Boosts Max Health to 150 HP and fills health to full.',
    price: 380,
    badge: '150 MAX HP',
  },
  {
    id: 'pistol_upgrade',
    category: 'upgrade',
    name: 'Hollow-Point 9mm Upgrade',
    subtitle: 'Increases 9mm Pistol damage from 55 to 95 (1-shot kills).',
    price: 420,
    badge: '95 DMG',
  },
  {
    id: 'rifle_upgrade',
    category: 'upgrade',
    name: 'Armor-Piercing AK-47',
    subtitle: 'Boosts AK-47 damage from 42 to 70 for rapid car blasts.',
    price: 680,
    badge: '70 DMG',
  },
  {
    id: 'rpg_upgrade',
    category: 'upgrade',
    name: 'Thermobaric RPG Shells',
    subtitle: 'Boosts RPG blast damage to 260 and widens blast radius to 13m.',
    price: 900,
    badge: '13M BLAST',
  },
];

export function getGunShopItem(id: GunShopItemId): GunShopItem {
  return GUN_SHOP_ITEMS.find((i) => i.id === id) || GUN_SHOP_ITEMS[0];
}
