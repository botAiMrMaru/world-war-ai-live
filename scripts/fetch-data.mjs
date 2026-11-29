// Builds the JSON snapshots the app reads (site/data/*.json). Runs in GitHub Actions every ~10 min.
// Public, keyless sources only. No secrets, no private data.
import fs from 'node:fs';
import path from 'node:path';
import { locate, severity, chokepointStatus, riskLevel } from '../site/geo.mjs';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'site', 'data');
fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const YUA = 'Mozilla/5.0'; // Yahoo rate-limits full browser UAs from servers; the short form is accepted
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = (u, h = {}, ms = 12000) => fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'en', ...h }, signal: AbortSignal.timeout(ms) });
const write = (f, d) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(d));
const readOld = f => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch { return null; } };
const errors = {};

// ---------- markets (Yahoo Finance, exchange-delayed) ----------
export const SYMBOLS = [
  ['india', '^NSEI', 'Nifty 50'], ['india', '^NSEBANK', 'Bank Nifty'], ['india', '^BSESN', 'Sensex'], ['india', '^INDIAVIX', 'India VIX'],
  ['us', '^GSPC', 'S&P 500'], ['us', '^IXIC', 'Nasdaq'], ['us', '^DJI', 'Dow Jones'], ['us', 'ES=F', 'S&P fut'], ['us', 'NQ=F', 'Nasdaq fut'], ['us', '^VIX', 'VIX'],
  ['asia', '^N225', 'Nikkei 225'], ['asia', '^HSI', 'Hang Seng'], ['asia', '^KS11', 'Kospi'], ['asia', '000001.SS', 'Shanghai'],
  ['europe', '^GDAXI', 'DAX'], ['europe', '^FTSE', 'FTSE 100'], ['europe', '^STOXX50E', 'Euro Stoxx 50'],
  ['cmdty', 'BZ=F', 'Brent'], ['cmdty', 'CL=F', 'WTI'], ['cmdty', 'GC=F', 'Gold'], ['cmdty', 'SI=F', 'Silver'], ['cmdty', 'HG=F', 'Copper'],
  ['fx', 'USDINR=X', 'USD/INR'], ['fx', 'DX-Y.NYB', 'Dollar index'], ['fx', '^TNX', 'US 10Y yield'], ['fx', 'EURUSD=X', 'EUR/USD'],
];
// typical exchange delay (minutes) Yahoo applies to each feed
const DELAY = { '^NSEI': 0, '^NSEBANK': 0, '^BSESN': 15, '^INDIAVIX': 0, '^GDAXI': 15, '^FTSE': 15, '^STOXX50E': 15, '^N225': 20, '^HSI': 15, '^KS11': 20, '000001.SS': 15, 'BZ=F': 10, 'CL=F': 10, 'GC=F': 10, 'SI=F': 10, 'HG=F': 10, 'ES=F': 10, 'NQ=F': 10 };

function fromMeta(m, closes) {
  const pc = m.chartPreviousClose ?? m.previousClose;
  const p = m.regularMarketPrice;
  return { p, pc, c: p != null && pc ? p - pc : null, cp: p != null && pc ? (p / pc - 1) * 100 : null, t: m.regularMarketTime, cur: m.currency, tz: m.exchangeTimezoneName,
    h: m.regularMarketDayHigh, l: m.regularMarketDayLow, spark: (closes || []).filter(x => x != null).map(x => +(+x).toFixed(4)).filter((_, i, a) => a.length < 90 || i % 2 === 0) };
}
async function sparkBatch(syms, host) {
  const u = `https://${host}/v7/finance/spark?range=1d&interval=5m&symbols=${encodeURIComponent(syms.join(','))}`;
  const r = await get(u, { Accept: 'application/json', 'User-Agent': YUA });
  if (!r.ok) throw new Error('spark ' + r.status);
  const j = await r.json(); const out = {};
  for (const x of j?.spark?.result || []) { const resp = x.response?.[0]; if (resp?.meta) out[x.symbol] = fromMeta(resp.meta, resp.indicators?.quote?.[0]?.close); }
  return out;
}
async function chartOne(sym, host) {
  const r = await get(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`, { Accept: 'application/json', 'User-Agent': YUA });
  if (!r.ok) throw new Error('chart ' + r.status);
  const res = (await r.json())?.chart?.result?.[0]; if (!res) throw new Error('chart empty');
  return fromMeta(res.meta, res.indicators?.quote?.[0]?.close);
}
async function markets() {
  const syms = SYMBOLS.map(s => s[1]); let got = {};
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    for (let i = 0; i < syms.length; i += 10) {
      const batch = syms.slice(i, i + 10).filter(s => !got[s]);
      if (!batch.length) continue;
      try { Object.assign(got, await sparkBatch(batch, host)); } catch (e) { errors.markets = String(e.message); }
      await sleep(400);
    }
    if (syms.every(s => got[s])) break;
  }
  for (const s of syms.filter(s => !got[s])) { // per-symbol fallback
    for (const host of ['query2.finance.yahoo.com', 'query1.finance.yahoo.com']) { try { got[s] = await chartOne(s, host); break; } catch (e) { errors.markets = String(e.message); await sleep(500); } }
  }
  const old = readOld('markets.json'); const now = Date.now();
  const quotes = SYMBOLS.map(([grp, s, n]) => {
    const q = got[s]; if (q && q.p != null) return { grp, s, n, ...q, delay: DELAY[s] ?? 0, src: 'Yahoo Finance' };
    const o = old?.quotes?.find(x => x.s === s); return o ? { ...o, stale: true } : { grp, s, n, p: null };
  });
  const ok = quotes.filter(q => q.p != null && !q.stale).length;
  if (ok) delete errors.markets;
  return { at: now, ok, total: quotes.length, quotes };
}

// ---------- news (RSS) ----------
const GN = (q, loc = 'hl=en-IN&gl=IN&ceid=IN:en') => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}+when:1d&${loc}`;
const FEEDS = [
  ['ET Markets', 'india', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms'],
  ['Moneycontrol', 'india', GN('site:moneycontrol.com (Sensex OR Nifty OR market OR stocks)')], // direct RSS blocks bots
  ['Mint Markets', 'india', 'https://www.livemint.com/rss/markets'],
  ['Business Standard', 'india', 'https://www.business-standard.com/rss/markets-106.rss'],
  ['Google News', 'india', GN('(Nifty OR Sensex OR "Bank Nifty" OR FII OR RBI OR rupee)')],
  ['CNBC', 'global', 'https://www.cnbc.com/id/100727362/device/rss/rss.html'],
  ['Google News', 'global', GN('(stocks OR "Wall Street" OR "oil prices" OR "Federal Reserve" OR ECB OR "Bank of Japan")', 'hl=en-US&gl=US&ceid=US:en')],
  ['Reuters', 'global', GN('site:reuters.com (markets OR stocks OR oil OR economy)', 'hl=en-US&gl=US&ceid=US:en')],
  ['Al Jazeera', 'war', 'https://www.aljazeera.com/xml/rss/all.xml'],
  ['BBC World', 'war', 'https://feeds.bbci.co.uk/news/world/rss.xml'],
  ['France 24', 'war', 'https://www.france24.com/en/rss'],
  ['DW', 'war', 'https://rss.dw.com/rdf/rss-en-world'],
  ['UN News', 'war', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'],
  ['Reuters', 'war', GN('site:reuters.com (war OR attack OR military OR missile OR Iran OR Ukraine OR Gaza)', 'hl=en-US&gl=US&ceid=US:en')],
  ['AP', 'war', GN('site:apnews.com (war OR attack OR military OR missile OR strike)', 'hl=en-US&gl=US&ceid=US:en')],
  ['Google News', 'war', GN('(airstrike OR "drone attack" OR "missile strike" OR Hormuz OR Houthi OR shelling OR frontline)', 'hl=en-US&gl=US&ceid=US:en')],
  ['CoinDesk', 'crypto', 'https://www.coindesk.com/arc/outboundfeeds/rss/'],
  ['Cointelegraph', 'crypto', 'https://cointelegraph.com/rss'],
  ['Decrypt', 'crypto', 'https://decrypt.co/feed'],
];
const dec = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return m ? dec(m[1]) : ''; };
async function news() {
  const out = []; const feedStatus = [];
  await Promise.all(FEEDS.map(async ([src, cat, url]) => {
    try {
      const r = await get(url, { Accept: 'application/rss+xml, application/xml, text/xml' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const xml = await r.text(); let n = 0;
      for (const it of (xml.match(/<(item|entry)[\s>][\s\S]*?<\/(item|entry)>/g) || []).slice(0, 40)) {
        let title = tag(it, 'title');
        let link = tag(it, 'link') || (it.match(/<link[^>]+href="([^"]+)"/) || [])[1] || tag(it, 'guid');
        const ts = Date.parse(tag(it, 'pubDate') || tag(it, 'dc:date') || tag(it, 'updated') || tag(it, 'published')) || 0;
        let source = src; const gs = tag(it, 'source');
        if (url.includes('news.google.com') && gs) { source = src === 'Google News' ? gs : src; title = title.replace(/\s+-\s+[^-]+$/, ''); }
        if (title && link && ts && Date.now() - ts < 36 * 3600e3 && ts < Date.now() + 3600e3) { out.push({ title, link: link.trim(), ts, source, cat }); n++; }
      }
      feedStatus.push({ src, cat, ok: true, n });
    } catch (e) { feedStatus.push({ src, cat, ok: false, err: String(e.message || e) }); }
  }));
  const seen = new Set(); const items = [];
  for (const n of out.sort((a, b) => b.ts - a.ts)) {
    const k = n.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60); if (seen.has(k)) continue; seen.add(k);
    n.sev = severity(n.title); const g = locate(n.title); if (g) { n.place = g.place; n.ll = g.ll; }
    items.push(n);
  }
  const perCat = {}; const kept = [];
  for (const n of items) { perCat[n.cat] = (perCat[n.cat] || 0) + 1; if (perCat[n.cat] <= 120) kept.push(n); }
  return { at: Date.now(), items: kept, feeds: feedStatus };
}

// ---------- economic calendar ----------
const KEY_EVENTS = [ // curated high-impact dates (IST). Kept alongside the automatic TradingView feed.
  { t: '2026-11-30T16:00:00+05:30', c: 'IN', title: 'India Q2 FY27 GDP + October IIP', imp: 1, note: '~7.35–7.6% expected' },
  { t: '2026-12-01T00:00:00+05:30', c: 'IN', title: 'RBI daily CRR maintenance cut to 90% takes effect', imp: 0 },
  { t: '2026-12-01T15:30:00+05:30', c: 'EU', title: 'Eurozone flash CPI (Nov)', imp: 1 },
  { t: '2026-12-04T10:00:00+05:30', c: 'IN', title: 'RBI monetary policy decision', imp: 1, note: 'repo 5.50%; 25–50 bp hike expected' },
  { t: '2026-12-04T19:00:00+05:30', c: 'US', title: 'US jobs report (Nov non-farm payrolls)', imp: 1 },
  { t: '2026-12-10T00:30:00+05:30', c: 'US', title: 'Fed FOMC rate decision', imp: 1, note: '25 bp hike ~priced' },
  { t: '2026-12-10T01:00:00+05:30', c: 'US', title: 'Fed chair press conference', imp: 1 },
];
async function calendar() {
  const items = KEY_EVENTS.map(e => ({ ...e, t: Date.parse(e.t), key: true }));
  try {
    const from = new Date(Date.now() - 86400e3).toISOString(), to = new Date(Date.now() + 14 * 86400e3).toISOString();
    const r = await get(`https://economic-calendar.tradingview.com/events?from=${from}&to=${to}&countries=IN,US,CN,EU,JP,GB`, { Origin: 'https://in.tradingview.com', Referer: 'https://in.tradingview.com/' });
    const j = await r.json();
    for (const e of j.result || []) {
      if (!(e.importance > 0 || (e.country === 'IN' && e.importance >= 0))) continue;
      if (/Auction|USDA|Ethanol|Rig Count|Mortgage|Bill/i.test(e.title)) continue;
      items.push({ t: Date.parse(e.date), c: e.country, title: e.title, imp: e.importance, a: e.actual, f: e.forecast, p: e.previous, u: e.unit || '', per: e.period || '' });
    }
  } catch (e) { errors.calendar = String(e.message || e); }
  items.sort((a, b) => a.t - b.t);
  return { at: Date.now(), items };
}

// ---------- YouTube live streams (current public live video of each channel) ----------
const CHANNELS = [
  ['war', '@AlJazeeraEnglish', 'Al Jazeera English'], ['war', '@dwnews', 'DW News'], ['war', '@SkyNews', 'Sky News'], ['war', '@France24_en', 'France 24'],
  ['war', '@WION', 'WION'], ['war', '@TRTWorld', 'TRT World'], ['war', '@euronews', 'Euronews'],
  ['markets', '@CNBC-TV18', 'CNBC-TV18'], ['markets', '@NDTVProfitIndia', 'NDTV Profit'], ['markets', '@markets', 'Bloomberg'], ['markets', '@YahooFinance', 'Yahoo Finance'], ['markets', '@CNBCAwaaz', 'CNBC Awaaz'],
];
async function videos() {
  const old = readOld('videos.json'); const items = [];
  for (const [grp, handle, name] of CHANNELS) {
    try {
      const h = await (await get(`https://www.youtube.com/${handle}/live`, { Cookie: 'CONSENT=YES+cb; SOCS=CAI' })).text();
      if (process.env.CI && handle === '@AlJazeeraEnglish') console.log('yt-debug', h.length, (h.match(/<link rel="canonical"[^>]*>/) || [''])[0], (h.match(/<title>[^<]*<\/title>/) || [''])[0], (h.match(/"videoId":"[\w-]{11}"/g) || []).slice(0, 3).join(','), /isLiveNow":true/.test(h));
      if (!/watch\?v=/.test(h)) (errors.videos ||= []).push(`${handle}: no live id (len ${h.length}, ${dec((h.match(/<title>([^<]+)<\/title>/) || [])[1] || '').slice(0, 40)})`);
      const v = (h.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) || [])[1];
      const ch = (h.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/) || [])[1];
      const live = /"isLive(?:Now|Content)":true/.test(h);
      const title = dec((h.match(/<title>([^<]+)<\/title>/) || [])[1] || '').replace(/ - YouTube$/, '');
      let embed = null; // oEmbed answers 401 when the owner has disabled embedding
      if (v) { try { embed = (await get(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${v}&format=json`)).ok; } catch { } }
      const o = old?.items?.find(x => x.handle === handle);
      if (v || ch) items.push({ grp, name, handle, v: v || null, ch: ch || o?.ch || null, live: !!(v && live), embed, title: v ? title : (o?.title || name + ' live'), vLast: v || o?.v || o?.vLast || null });
      else throw new Error('no id');
    } catch (e) { const o = old?.items?.find(x => x.handle === handle); if (o) items.push(o); }
    await sleep(250);
  }
  return { at: Date.now(), items };
}

// ---------- run ----------
const tasks = { markets, news, calendar, videos };
const meta = { at: Date.now(), runs: {} };
const only = process.argv.slice(2);
for (const [name, fn] of Object.entries(tasks)) {
  if (only.length && !only.includes(name)) continue;
  const t0 = Date.now();
  try { const d = await fn(); write(name + '.json', d); meta.runs[name] = { ok: true, ms: Date.now() - t0 }; }
  catch (e) { errors[name] = String(e.message || e); meta.runs[name] = { ok: false, ms: Date.now() - t0 }; }
}
// conflict layer + risk gauge derived from the news + markets just written
try {
  const n = readOld('news.json'), m = readOld('markets.json');
  const geo = (n?.items || []).filter(x => x.cat === 'war' || (x.cat === 'global' && x.sev >= 2));
  const pins = geo.filter(x => x.ll && x.sev >= 2).slice(0, 160).map(({ title, link, ts, source, sev, place, ll }) => ({ title, link, ts, source, sev, place, ll }));
  const q = s => m?.quotes?.find(x => x.s === s);
  const high6h = geo.filter(x => x.sev === 3 && Date.now() - x.ts < 6 * 3600e3).length;
  const risk = riskLevel({ high6h, vix: q('^VIX')?.p, indiaVix: q('^INDIAVIX')?.p, crudePct: q('BZ=F')?.cp || 0, goldPct: q('GC=F')?.cp || 0 });
  const byPlace = {}; for (const p of pins) { (byPlace[p.place] ||= { place: p.place, ll: p.ll, n: 0, sev: 0 }); byPlace[p.place].n++; byPlace[p.place].sev = Math.max(byPlace[p.place].sev, p.sev); }
  write('conflict.json', { at: Date.now(), pins, hot: Object.values(byPlace).sort((a, b) => b.n * b.sev - a.n * a.sev).slice(0, 12), chokepoints: chokepointStatus(geo), risk: { ...risk, high6h } });
} catch (e) { errors.conflict = String(e.message || e); }
meta.errors = errors;
write('meta.json', meta);
console.log(JSON.stringify(meta, null, 1));
