export type NeonBodyColorId =
  | 'stock'
  | 'neon_cyan'
  | 'neon_magenta'
  | 'neon_lime'
  | 'neon_orange'
  | 'neon_violet'
  | 'neon_gold'
  | 'neon_emerald';

export type AlloyRimStyleId =
  | 'stock'
  | 'chrome_5spoke'
  | 'gold_mesh'
  | 'matte_black'
  | 'neon_cyan_rim'
  | 'neon_pink_rim';

export interface NeonBodyOption {
  id: NeonBodyColorId;
  name: string;
  swatchHex: string;
  primaryHex: number;
  secondaryHex: number;
  emissiveHex: number;
  emissiveIntensity: number;
  underglowHex: number;
  metalness: number;
  roughness: number;
  price: number;
}

export interface AlloyRimOption {
  id: AlloyRimStyleId;
  name: string;
  description: string;
  swatchHex: string;
  accentHex: string;
  hubHex: number;
  ringHex: number;
  ringEmissiveHex: number;
  ringEmissiveIntensity: number;
  metalness: number;
  roughness: number;
  showSpokes: boolean;
  price: number;
}

export const NEON_BODY_COLORS: NeonBodyOption[] = [
  {
    id: 'stock',
    name: 'Factory Stock',
    swatchHex: '#f59e0b',
    primaryHex: 0xf59e0b,
    secondaryHex: 0x15803d,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    underglowHex: 0x000000,
    metalness: 0.3,
    roughness: 0.24,
    price: 0,
  },
  {
    id: 'neon_cyan',
    name: 'Electric Cyan',
    swatchHex: '#06b6d4',
    primaryHex: 0x06e6ff,
    secondaryHex: 0x0f172a,
    emissiveHex: 0x0891b2,
    emissiveIntensity: 0.26,
    underglowHex: 0x06e6ff,
    metalness: 0.58,
    roughness: 0.14,
    price: 150,
  },
  {
    id: 'neon_magenta',
    name: 'Mumbai Magenta',
    swatchHex: '#ec4899',
    primaryHex: 0xff2e93,
    secondaryHex: 0x1e1026,
    emissiveHex: 0xbe185d,
    emissiveIntensity: 0.28,
    underglowHex: 0xff2e93,
    metalness: 0.55,
    roughness: 0.14,
    price: 180,
  },
  {
    id: 'neon_lime',
    name: 'Hyper Acid Lime',
    swatchHex: '#84cc16',
    primaryHex: 0xa3ff12,
    secondaryHex: 0x111f0a,
    emissiveHex: 0x4d7c0f,
    emissiveIntensity: 0.24,
    underglowHex: 0xa3ff12,
    metalness: 0.52,
    roughness: 0.15,
    price: 180,
  },
  {
    id: 'neon_orange',
    name: 'Solar Blaze',
    swatchHex: '#ff5e00',
    primaryHex: 0xff5a00,
    secondaryHex: 0x1c0d07,
    emissiveHex: 0xc2410c,
    emissiveIntensity: 0.28,
    underglowHex: 0xff6b00,
    metalness: 0.56,
    roughness: 0.14,
    price: 200,
  },
  {
    id: 'neon_violet',
    name: 'Ultraviolet Pulse',
    swatchHex: '#a855f7',
    primaryHex: 0xb042ff,
    secondaryHex: 0x140b29,
    emissiveHex: 0x7e22ce,
    emissiveIntensity: 0.3,
    underglowHex: 0xc084fc,
    metalness: 0.6,
    roughness: 0.13,
    price: 220,
  },
  {
    id: 'neon_gold',
    name: '24K Chrome Gold',
    swatchHex: '#facc15',
    primaryHex: 0xffd700,
    secondaryHex: 0x18181b,
    emissiveHex: 0xca8a04,
    emissiveIntensity: 0.22,
    underglowHex: 0xfacc15,
    metalness: 0.88,
    roughness: 0.1,
    price: 250,
  },
  {
    id: 'neon_emerald',
    name: 'Nitro Emerald',
    swatchHex: '#10b981',
    primaryHex: 0x00ffa3,
    secondaryHex: 0x052e16,
    emissiveHex: 0x047857,
    emissiveIntensity: 0.25,
    underglowHex: 0x00ffa3,
    metalness: 0.58,
    roughness: 0.14,
    price: 200,
  },
];

export const ALLOY_RIM_STYLES: AlloyRimOption[] = [
  {
    id: 'stock',
    name: 'Factory Hub',
    description: 'Classic steel wheel dish',
    swatchHex: '#d4d4d8',
    accentHex: '#71717a',
    hubHex: 0xd4d4d8,
    ringHex: 0x52525b,
    ringEmissiveHex: 0x000000,
    ringEmissiveIntensity: 0,
    metalness: 0.85,
    roughness: 0.25,
    showSpokes: false,
    price: 0,
  },
  {
    id: 'chrome_5spoke',
    name: 'Chrome 5-Spoke',
    description: 'Mirror-polished star alloys',
    swatchHex: '#f8fafc',
    accentHex: '#94a3b8',
    hubHex: 0xf8fafc,
    ringHex: 0xe2e8f0,
    ringEmissiveHex: 0x000000,
    ringEmissiveIntensity: 0,
    metalness: 0.96,
    roughness: 0.08,
    showSpokes: true,
    price: 120,
  },
  {
    id: 'gold_mesh',
    name: '24K Gold Sport',
    description: 'Forged metallic gold alloys',
    swatchHex: '#facc15',
    accentHex: '#854d0e',
    hubHex: 0xfbbf24,
    ringHex: 0xfde047,
    ringEmissiveHex: 0x92400e,
    ringEmissiveIntensity: 0.18,
    metalness: 0.92,
    roughness: 0.14,
    showSpokes: true,
    price: 160,
  },
  {
    id: 'matte_black',
    name: 'Stealth Obsidian',
    description: 'Anodized black + crimson lip',
    swatchHex: '#27272a',
    accentHex: '#ef4444',
    hubHex: 0x18181b,
    ringHex: 0xef4444,
    ringEmissiveHex: 0xdc2626,
    ringEmissiveIntensity: 0.65,
    metalness: 0.65,
    roughness: 0.42,
    showSpokes: true,
    price: 150,
  },
  {
    id: 'neon_cyan_rim',
    name: 'Cyber Cyan Alloys',
    description: 'Gunmetal spokes + neon cyan ring',
    swatchHex: '#334155',
    accentHex: '#06e6ff',
    hubHex: 0x475569,
    ringHex: 0x06e6ff,
    ringEmissiveHex: 0x06e6ff,
    ringEmissiveIntensity: 1.65,
    metalness: 0.88,
    roughness: 0.18,
    showSpokes: true,
    price: 200,
  },
  {
    id: 'neon_pink_rim',
    name: 'Magenta Drift Alloys',
    description: 'Dark chrome + glowing magenta lip',
    swatchHex: '#1f2937',
    accentHex: '#ff2e93',
    hubHex: 0x374151,
    ringHex: 0xff2e93,
    ringEmissiveHex: 0xff2e93,
    ringEmissiveIntensity: 1.65,
    metalness: 0.9,
    roughness: 0.16,
    showSpokes: true,
    price: 200,
  },
];

export function getNeonBodyOption(id: NeonBodyColorId): NeonBodyOption {
  return NEON_BODY_COLORS.find((c) => c.id === id) ?? NEON_BODY_COLORS[0];
}

export function getAlloyRimOption(id: AlloyRimStyleId): AlloyRimOption {
  return ALLOY_RIM_STYLES.find((r) => r.id === id) ?? ALLOY_RIM_STYLES[0];
}

export interface IndianStatePlateOption {
  code: string;
  state: string;
  sampleRto: string;
}

export const LICENSE_PLATE_FEE = 75;

export const INDIAN_STATE_PLATES: IndianStatePlateOption[] = [
  { code: 'MH', state: 'Maharashtra', sampleRto: '01' },
  { code: 'DL', state: 'Delhi NCR', sampleRto: '01' },
  { code: 'GJ', state: 'Gujarat', sampleRto: '01' },
  { code: 'KL', state: 'Kerala', sampleRto: '07' },
  { code: 'KA', state: 'Karnataka', sampleRto: '01' },
  { code: 'TN', state: 'Tamil Nadu', sampleRto: '09' },
  { code: 'GA', state: 'Goa', sampleRto: '03' },
  { code: 'RJ', state: 'Rajasthan', sampleRto: '14' },
];

export function normalizeLicensePlate(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9- ]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 14);
  return cleaned || 'MH-01-AB-1234';
}

export function generateRandomPlate(stateCode = 'MH'): string {
  const preset = INDIAN_STATE_PLATES.find((s) => s.code === stateCode);
  const rto = preset ? preset.sampleRto : '01';
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const l1 = letters[Math.floor(Math.random() * letters.length)];
  const l2 = letters[Math.floor(Math.random() * letters.length)];
  const num = String(1000 + Math.floor(Math.random() * 8999));
  return `${stateCode.toUpperCase()}-${rto}-${l1}${l2}-${num}`;
}

export function getDefaultPlateForCity(
  city: 'mumbai' | 'delhi' | 'ahmedabad' | 'kochi',
  vehicleId: number,
): string {
  const prefix =
    city === 'delhi'
      ? 'DL-01'
      : city === 'ahmedabad'
        ? 'GJ-01'
        : city === 'kochi'
          ? 'KL-07'
          : 'MH-01';
  const series = ['AB', 'CD', 'EF', 'GT', 'DR', 'MV'][vehicleId % 6];
  const digits = String(1024 + ((vehicleId * 317) % 8800)).padStart(4, '0');
  return `${prefix}-${series}-${digits}`;
}
