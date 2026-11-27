export const countryCodes = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT ' +
  'JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN ' +
  'MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY ' +
  'QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR ' +
  'TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');

const zonesByCountry: Record<string, string[]> = {
  AE: ['Asia/Dubai'], AR: ['America/Buenos_Aires'], AT: ['Europe/Vienna'],
  AU: ['Australia/Adelaide', 'Australia/Brisbane', 'Australia/Darwin', 'Australia/Hobart',
    'Australia/Melbourne', 'Australia/Perth', 'Australia/Sydney'],
  BE: ['Europe/Brussels'], BR: ['America/Sao_Paulo', 'America/Manaus', 'America/Recife'],
  CA: ['America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg',
    'America/Halifax', 'America/St_Johns', 'America/Regina', 'America/Whitehorse'],
  CH: ['Europe/Zurich'], CL: ['America/Santiago'], CN: ['Asia/Shanghai', 'Asia/Urumqi'],
  CO: ['America/Bogota'], CZ: ['Europe/Prague'], DE: ['Europe/Berlin', 'Europe/Busingen'],
  DK: ['Europe/Copenhagen'], EG: ['Africa/Cairo'], ES: ['Europe/Madrid', 'Atlantic/Canary'],
  FI: ['Europe/Helsinki'], FR: ['Europe/Paris'], GB: ['Europe/London'], GR: ['Europe/Athens'],
  HK: ['Asia/Hong_Kong'], ID: ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Pontianak', 'Asia/Jayapura'],
  IE: ['Europe/Dublin'], IL: ['Asia/Jerusalem'], IN: ['Asia/Calcutta', 'Asia/Kolkata'],
  IT: ['Europe/Rome'], JP: ['Asia/Tokyo'], KE: ['Africa/Nairobi'], KR: ['Asia/Seoul'],
  MX: ['America/Mexico_City', 'America/Cancun', 'America/Tijuana', 'America/Monterrey'],
  MY: ['Asia/Kuala_Lumpur', 'Asia/Kuching'], NG: ['Africa/Lagos'], NL: ['Europe/Amsterdam'],
  NO: ['Europe/Oslo'], NZ: ['Pacific/Auckland', 'Pacific/Chatham'], PE: ['America/Lima'],
  PH: ['Asia/Manila'], PK: ['Asia/Karachi'], PL: ['Europe/Warsaw'], PT: ['Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores'],
  RO: ['Europe/Bucharest'], RU: ['Europe/Moscow', 'Asia/Yekaterinburg', 'Asia/Vladivostok'],
  SA: ['Asia/Riyadh'], SE: ['Europe/Stockholm'], SG: ['Asia/Singapore'], TH: ['Asia/Bangkok'],
  TR: ['Europe/Istanbul', 'Asia/Istanbul', 'Turkey'], TW: ['Asia/Taipei'], UA: ['Europe/Kiev', 'Europe/Kyiv'],
  US: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'America/Detroit',
    'America/Indiana/Indianapolis', 'America/Indianapolis', 'America/Louisville', 'America/Boise'],
  VN: ['Asia/Saigon', 'Asia/Ho_Chi_Minh'], ZA: ['Africa/Johannesburg'],
};

const countriesByZone = new Map(Object.entries(zonesByCountry).flatMap(([country, zones]) =>
  zones.map(zone => [zone, country] as const)));

export function getViewerCountry(search = window.location.search, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const override = new URLSearchParams(search).get('country')?.toUpperCase();
  // XX is the demo override for an undisclosed viewer location.
  if (override === 'XX') return null;
  if (override && countryCodes.includes(override)) return override;
  return countriesByZone.get(timeZone) ?? null;
}

export const viewerCountry = getViewerCountry();

export function cameraCountry(bytes: ArrayLike<number>) {
  return String.fromCharCode(...Array.from(bytes));
}

export function isNearby(country: string | undefined) {
  return Boolean(viewerCountry && country === viewerCountry);
}

export function locationLabel(city: string | undefined, country: string) {
  return country === 'XX' ? 'Undisclosed' : city && city !== 'Undisclosed' ? `${city} · ${country}` : country;
}
