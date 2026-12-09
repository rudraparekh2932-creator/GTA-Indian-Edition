import { CityId } from './types';

export interface AirportInfo {
  city: CityId;
  cityLabel: string;
  code: 'BOM' | 'DEL' | 'AMD' | 'COK';
  airportName: string;
  shortName: string;
  terminalLabel: string;
  routeSummary: string;
  gateX: number;
  gateZ: number;
  liveryColor: number;
}

export const AIRPORTS: Record<CityId, AirportInfo> = {
  mumbai: {
    city: 'mumbai',
    cityLabel: 'Mumbai',
    code: 'BOM',
    airportName: 'Chhatrapati Shivaji Maharaj Intl Airport',
    shortName: 'Mumbai Intl Airport',
    terminalLabel: 'Terminal 2',
    routeSummary: 'Shivaji Square & Marine Drive',
    gateX: 168,
    gateZ: 0,
    liveryColor: 0xd97706,
  },
  delhi: {
    city: 'delhi',
    cityLabel: 'New Delhi',
    code: 'DEL',
    airportName: 'Indira Gandhi International Airport',
    shortName: 'New Delhi Intl Airport',
    terminalLabel: 'Terminal 3',
    routeSummary: 'India Gate, Kartavya Path & Yamuna',
    gateX: 238,
    gateZ: 0,
    liveryColor: 0xb91c1c,
  },
  ahmedabad: {
    city: 'ahmedabad',
    cityLabel: 'Ahmedabad',
    code: 'AMD',
    airportName: 'Sardar Vallabhbhai Patel Intl Airport',
    shortName: 'Ahmedabad Intl Airport',
    terminalLabel: 'Terminal 2',
    routeSummary: 'Three-Gate Arch, Atal Bridge & Sabarmati',
    gateX: 202,
    gateZ: 0,
    liveryColor: 0x0f766e,
  },
  kochi: {
    city: 'kochi',
    cityLabel: 'Kochi',
    code: 'COK',
    airportName: 'Cochin International Airport',
    shortName: 'Kochi Intl Airport',
    terminalLabel: 'Terminal 3',
    routeSummary: 'Fort Kochi Harbour & Chinese Fishing Nets',
    gateX: 144,
    gateZ: 0,
    liveryColor: 0x059669,
  },
};

export const AIRPORT_LIST: AirportInfo[] = [
  AIRPORTS.mumbai,
  AIRPORTS.delhi,
  AIRPORTS.ahmedabad,
  AIRPORTS.kochi,
];
