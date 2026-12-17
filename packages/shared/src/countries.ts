export const ARAB_COUNTRIES: Record<string, string> = {
  AE: 'United Arab Emirates',
  BH: 'Bahrain',
  DJ: 'Djibouti',
  DZ: 'Algeria',
  EG: 'Egypt',
  IQ: 'Iraq',
  JO: 'Jordan',
  KM: 'Comoros',
  KW: 'Kuwait',
  LB: 'Lebanon',
  LY: 'Libya',
  MA: 'Morocco',
  MR: 'Mauritania',
  OM: 'Oman',
  PS: 'Palestine',
  QA: 'Qatar',
  SA: 'Saudi Arabia',
  SD: 'Sudan',
  SO: 'Somalia',
  SY: 'Syria',
  TN: 'Tunisia',
  YE: 'Yemen',
};

export function countryName(code: string | null | undefined): string {
  if (!code) return 'Unknown';
  return ARAB_COUNTRIES[code.trim().toUpperCase()] || code.toUpperCase();
}