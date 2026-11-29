// Shared (browser + server): gazetteer, conflict severity scoring, chokepoints, market hotspots.
export const PLACES = {
  // conflict / geopolitics
  'ukraine': [49.0, 31.4], 'kyiv': [50.45, 30.52], 'kharkiv': [49.99, 36.23], 'odesa': [46.48, 30.73], 'donetsk': [48.0, 37.8], 'zaporizhzhia': [47.84, 35.14], 'crimea': [45.3, 34.4], 'russia': [55.75, 37.62], 'moscow': [55.75, 37.62], 'belgorod': [50.6, 36.6], 'kursk': [51.73, 36.19],
  'israel': [31.77, 35.21], 'jerusalem': [31.77, 35.21], 'tel aviv': [32.08, 34.78], 'gaza': [31.5, 34.47], 'west bank': [31.95, 35.3], 'lebanon': [33.89, 35.5], 'beirut': [33.89, 35.5], 'hezbollah': [33.27, 35.4], 'hamas': [31.5, 34.47], 'syria': [33.51, 36.29], 'damascus': [33.51, 36.29],
  'iran': [35.69, 51.39], 'tehran': [35.69, 51.39], 'irgc': [35.69, 51.39], 'iraq': [33.31, 44.36], 'baghdad': [33.31, 44.36], 'yemen': [15.37, 44.19], 'houthi': [15.37, 44.19], 'saudi': [24.71, 46.68], 'riyadh': [24.71, 46.68], 'qatar': [25.29, 51.53], 'uae': [24.45, 54.38], 'dubai': [25.2, 55.27], 'turkey': [39.93, 32.86], 'istanbul': [41.01, 28.98], 'egypt': [30.04, 31.24], 'cairo': [30.04, 31.24],
  'red sea': [20.0, 38.5], 'hormuz': [26.57, 56.25], 'suez': [30.6, 32.33], 'bab el-mandeb': [12.6, 43.3], 'persian gulf': [26.5, 52.0],
  'pakistan': [33.68, 73.05], 'islamabad': [33.68, 73.05], 'karachi': [24.86, 67.0], 'afghanistan': [34.53, 69.17], 'kabul': [34.53, 69.17], 'kashmir': [34.08, 74.8], 'india': [28.61, 77.21], 'new delhi': [28.61, 77.21], 'delhi': [28.61, 77.21], 'mumbai': [19.08, 72.88], 'bangladesh': [23.81, 90.41], 'myanmar': [19.76, 96.08], 'sri lanka': [6.93, 79.85], 'nepal': [27.72, 85.32],
  'china': [39.9, 116.4], 'beijing': [39.9, 116.4], 'taiwan': [25.03, 121.57], 'taipei': [25.03, 121.57], 'south china sea': [12.0, 114.0], 'philippines': [14.6, 120.98], 'hong kong': [22.32, 114.17], 'north korea': [39.04, 125.76], 'pyongyang': [39.04, 125.76], 'south korea': [37.57, 126.98], 'seoul': [37.57, 126.98], 'japan': [35.68, 139.69], 'tokyo': [35.68, 139.69],
  'sudan': [15.5, 32.56], 'khartoum': [15.5, 32.56], 'ethiopia': [9.03, 38.74], 'somalia': [2.05, 45.32], 'libya': [32.89, 13.19], 'congo': [-4.32, 15.31], 'nigeria': [9.08, 7.4], 'sahel': [14.5, 0.0], 'mali': [12.64, -8.0], 'niger': [13.51, 2.11],
  'venezuela': [10.48, -66.9], 'mexico': [19.43, -99.13], 'haiti': [18.59, -72.31], 'colombia': [4.71, -74.07], 'panama': [9.08, -79.68],
  'washington': [38.9, -77.04], 'white house': [38.9, -77.04], 'pentagon': [38.87, -77.06], 'new york': [40.71, -74.0], 'wall street': [40.71, -74.0], 'united states': [38.9, -77.04], 'america': [38.9, -77.04], 'european union': [50.85, 4.35], 'somalia': [2.05, 45.32], 'u.s.': [38.9, -77.04], 'trump': [38.9, -77.04], 'fed': [38.89, -77.05],
  'london': [51.51, -0.13], 'britain': [51.51, -0.13], 'paris': [48.86, 2.35], 'france': [48.86, 2.35], 'germany': [52.52, 13.4], 'berlin': [52.52, 13.4], 'brussels': [50.85, 4.35], 'nato': [50.88, 4.42], 'poland': [52.23, 21.01], 'baltic': [57.0, 20.0], 'belarus': [53.9, 27.57], 'serbia': [44.8, 20.47], 'kosovo': [42.66, 21.17], 'georgia': [41.72, 44.79], 'armenia': [40.18, 44.51], 'azerbaijan': [40.41, 49.87],
};
const KEYS = Object.keys(PLACES).sort((a, b) => b.length - a.length);
export function locate(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  for (const k of KEYS) { const i = t.indexOf(k); if (i >= 0 && !/[a-z]/.test(t[i - 1] || ' ') && !/[a-z]/.test(t[i + k.length] || ' ')) return { place: k.trim(), ll: PLACES[k] }; }
  return null;
}
const HIGH = /\b(air ?strikes?|missiles?|ballistic|killed|kills|dead|deaths?|explosions?|blasts?|bomb(ing|ed|s)?|shelling|drone (strike|attack)s?|invasion|invade[sd]?|massacre|war\b|attack(s|ed)?|strikes?|struck|nuclear|casualties|hostages?|rockets?|shot down|intercept(ed|s)?)\b/i;
const MED = /\b(troops|military|army|navy|warships?|sanctions?|ceasefire|truce|clashes|tensions?|mobiliz|border|coup|protests?|unrest|tariffs?|blockade|seiz(ed|ure)|threat(en|ens|ened)?|escalat|retaliat|evacuat|militants?|insurgent|terror)\w*/i;
export function severity(title) { return HIGH.test(title) ? 3 : MED.test(title) ? 2 : 1; }
export const SEV_COLOR = { 3: '#ff3b4d', 2: '#ffb020', 1: '#5aa9ff' };

export const CHOKEPOINTS = [
  { id: 'hormuz', name: 'Strait of Hormuz', ll: [26.57, 56.25], share: '~20% of world oil', re: /hormuz|persian gulf|iran.*(tanker|ship|navy)|irgc navy/i },
  { id: 'bab', name: 'Bab el-Mandeb / Red Sea', ll: [12.6, 43.3], share: '~10% of seaborne oil', re: /red sea|bab el|houthi|aden/i },
  { id: 'suez', name: 'Suez Canal', ll: [30.6, 32.33], share: '~12% of global trade', re: /suez/i },
  { id: 'malacca', name: 'Strait of Malacca', ll: [2.5, 101.0], share: '~25% of traded goods', re: /malacca|singapore strait/i },
  { id: 'taiwan', name: 'Taiwan Strait', ll: [24.5, 119.5], share: 'chips + ~50% of container fleet', re: /taiwan strait|taiwan.*(drill|blockade|pla)|pla.*taiwan/i },
  { id: 'bosphorus', name: 'Bosphorus', ll: [41.12, 29.07], share: 'Black Sea grain/oil', re: /bosphorus|black sea/i },
  { id: 'panama', name: 'Panama Canal', ll: [9.08, -79.68], share: '~5% of world trade', re: /panama canal/i },
];
export function chokepointStatus(news, hours = 24) {
  const since = Date.now() - hours * 3600e3;
  return CHOKEPOINTS.map(c => {
    const hits = news.filter(n => n.ts >= since && c.re.test(n.title));
    const sev = hits.reduce((s, n) => s + severity(n.title), 0);
    return { ...c, re: undefined, hits: hits.length, level: sev >= 9 ? 'HIGH' : sev >= 3 ? 'ELEVATED' : 'NORMAL', latest: hits[0] ? { title: hits[0].title, link: hits[0].link, ts: hits[0].ts } : null };
  });
}
// "DEFCON-style" heuristic: 5 (calm) .. 1 (extreme). Based on recent high-severity headline count + VIX + crude/gold move.
export function riskLevel({ high6h = 0, vix = null, crudePct = 0, goldPct = 0, indiaVix = null }) {
  let s = Math.min(30, high6h * 0.6);
  if (vix != null) s += Math.max(0, vix - 15) * 2;
  if (indiaVix != null) s += Math.max(0, indiaVix - 13) * 1.5;
  s += Math.max(0, Math.abs(crudePct) - 1) * 6 + Math.max(0, goldPct - 0.7) * 6;
  const level = s >= 70 ? 1 : s >= 50 ? 2 : s >= 30 ? 3 : s >= 15 ? 4 : 5;
  return { score: Math.round(Math.min(100, s)), level };
}
// Market hotspots on the map: [symbol, label, lat, lon]
export const HOTSPOTS = [
  ['^NSEI', 'Nifty 50', 19.08, 72.88], ['^GSPC', 'S&P 500', 40.71, -74.0], ['^IXIC', 'Nasdaq', 37.4, -122.1], ['^N225', 'Nikkei', 35.68, 139.69], ['^HSI', 'Hang Seng', 22.32, 114.17], ['000001.SS', 'Shanghai', 31.23, 121.47],
  ['^KS11', 'KOSPI', 37.57, 126.98], ['^TWII', 'Taiwan', 25.03, 121.57], ['^GDAXI', 'DAX', 50.11, 8.68], ['^FTSE', 'FTSE', 51.51, -0.13], ['^FCHI', 'CAC', 48.86, 2.35],
  ['BZ=F', 'Brent', 17.0, 62.0], ['GC=F', 'Gold', 40.0, -30.0], ['USDINR=X', 'USD/INR', 23.0, 78.5], ['DX-Y.NYB', 'DXY', 33.0, -95.0], ['CL=F', 'WTI', 30.0, -95.0],
];
