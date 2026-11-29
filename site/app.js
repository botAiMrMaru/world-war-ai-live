// WWAi Live: runs entirely in the browser. Live: Binance WS, CoinGecko, alternative.me.
// Snapshot JSON (data/*.json) is rebuilt by GitHub Actions about every 10 minutes (markets, news, calendar, conflict pins, TV ids).
import { SEV_COLOR, HOTSPOTS } from './geo.mjs';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IST = { timeZone: 'Asia/Kolkata' };
const fmtT = ms => new Date(ms).toLocaleTimeString('en-IN', { ...IST, hour: '2-digit', minute: '2-digit', hour12: false });
const fmtDT = ms => new Date(ms).toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const ago = ms => { const s = (Date.now() - ms) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'; };
const nf = (x, d) => x == null || isNaN(x) ? '–' : (+x).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
const dp = p => p >= 1000 ? 2 : p >= 10 ? 2 : p >= 1 ? 3 : 4;
const cls = x => x > 0.001 ? 'up' : x < -0.001 ? 'dn' : 'flat';
const pct = x => x == null || isNaN(x) ? '–' : (x > 0 ? '+' : '') + x.toFixed(2) + '%';
const asof = (id, ms, label = '', staleMin = 30) => { const el = $('#asof-' + id); if (!el) return; el.textContent = (label ? label + ' · ' : '') + 'as of ' + fmtDT(ms) + ' IST (' + ago(ms) + ')'; el.classList.toggle('stale', Date.now() - ms > staleMin * 60e3); el.dataset.ms = ms; el.dataset.label = label; el.dataset.stale = staleMin; };
const state = { markets: null, news: null, conflict: null, cal: null, videos: null, crypto: {}, newsCat: 'all', calCat: 'key' };

// ---------- tabs (mobile) ----------
const setHdr = () => document.documentElement.style.setProperty('--hdr', document.querySelector('.top').offsetHeight + 'px');
addEventListener('resize', setHdr); setHdr();
function showView(v) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.dataset.v === v));
  if (v === 'map') initMap(); history.replaceState(null, '', '#' + v); window.scrollTo({ top: 0 });
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showView(b.dataset.v); });
const desk = matchMedia('(min-width:1100px)');

// ---------- clock + NSE status ----------
function nseStatus() {
  const p = new Intl.DateTimeFormat('en-GB', { ...IST, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const wd = p.find(x => x.type === 'weekday').value, h = +p.find(x => x.type === 'hour').value, m = +p.find(x => x.type === 'minute').value, t = h * 60 + m;
  const open = !['Sat', 'Sun'].includes(wd) && t >= 555 && t < 930;
  return open ? ['NSE open', 'ok'] : !['Sat', 'Sun'].includes(wd) && t >= 540 && t < 555 ? ['NSE pre-open', 'warn'] : ['NSE closed', ''];
}
function tick() {
  $('#clock').textContent = new Date().toLocaleTimeString('en-IN', { ...IST, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' IST';
  const [t, c] = nseStatus(); const el = $('#mkt-status'); el.textContent = t; el.className = 'pill ' + c;
  document.querySelectorAll('.asof[data-ms]').forEach(el => asof(el.id.slice(5), +el.dataset.ms, el.dataset.label, +el.dataset.stale));
}
setInterval(tick, 1000); tick();
addEventListener('online', () => { $('#net').className = 'pill ok'; $('#net').textContent = '●'; refreshAll(); });
addEventListener('offline', () => { $('#net').className = 'pill bad'; $('#net').textContent = 'offline'; });

// ---------- snapshot loader ----------
async function loadJSON(name) {
  const r = await fetch(`data/${name}.json?t=${Math.floor(Date.now() / 30000)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(name + ' ' + r.status); return r.json();
}

// ---------- markets ----------
const GROUPS = { india: 'India', us: 'United States', asia: 'Asia', europe: 'Europe', cmdty: 'Commodities', fx: 'Currencies & rates' };
function spark(a, up) {
  if (!a || a.length < 2) return '<svg class="spk"></svg>';
  const mn = Math.min(...a), mx = Math.max(...a), w = 64, h = 22, r = mx - mn || 1;
  const pts = a.map((v, i) => `${(i / (a.length - 1) * w).toFixed(1)},${(h - 2 - (v - mn) / r * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spk" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${up ? '#16c784' : '#ff4d5e'}" stroke-width="1.4" points="${pts}"/></svg>`;
}
function renderMarkets() {
  const d = state.markets; if (!d) return;
  let html = '', grp = '';
  for (const q of d.quotes) {
    if (q.grp !== grp) { grp = q.grp; html += `<div class="grp">${GROUPS[grp] || grp}</div>`; }
    const d2 = q.s === 'USDINR=X' || q.s === 'EURUSD=X' ? 4 : 2;
    const tagT = q.stale ? '<span class="tag">stale</span>' : q.delay ? `<span class="tag">+${q.delay}m delay</span>` : '';
    const when = q.t ? fmtDT(q.t * 1000) : '';
    html += `<div class="qrow"><div class="n">${esc(q.n)}${tagT}<small>${esc(q.s)} · last trade ${when}</small></div><div class="p">${nf(q.p, d2)}</div>${spark(q.spark, (q.cp || 0) >= 0)}<div class="cp ${cls(q.cp)}">${pct(q.cp)}</div></div>`;
  }
  $('#markets').innerHTML = html || '<p class="err">No market data yet.</p>';
  asof('markets', d.at, 'snapshot', 30);
  // ticker tape
  const pick = ['^NSEI', '^NSEBANK', '^BSESN', '^INDIAVIX', '^GSPC', '^IXIC', 'BZ=F', 'GC=F', 'USDINR=X', 'DX-Y.NYB'];
  const qs = pick.map(s => d.quotes.find(q => q.s === s)).filter(q => q && q.p != null);
  const cr = ['BTC', 'ETH', 'SOL'].map(k => state.crypto[k]).filter(Boolean);
  $('#tape').innerHTML = cr.map(c => `<span><b>${c.k}</b>$${nf(c.p, dp(c.p))} <i class="${cls(c.cp)}">${pct(c.cp)}</i></span>`).join('') +
    qs.map(q => `<span><b>${esc(q.n)}</b>${nf(q.p, q.s === 'USDINR=X' ? 2 : 2)} <i class="${cls(q.cp)}">${pct(q.cp)}</i></span>`).join('');
}

// ---------- crypto (live) ----------
const COINS = [['BTC', 'btcusdt', 'bitcoin', 'Bitcoin'], ['ETH', 'ethusdt', 'ethereum', 'Ethereum'], ['SOL', 'solusdt', 'solana', 'Solana'], ['XRP', 'xrpusdt', 'ripple', 'XRP'], ['BNB', 'bnbusdt', 'binancecoin', 'BNB']];
let lastCryptoAt = 0, wsLive = false;
function renderCrypto(flash) {
  $('#crypto').innerHTML = COINS.map(([k, , , name]) => {
    const c = state.crypto[k];
    if (!c) return `<div class="card"><div class="sym">${name}<span>${k}</span></div><div class="px">…</div></div>`;
    return `<div class="card ${flash === k ? (c.dir > 0 ? 'fu' : 'fd') : ''}" id="c-${k}"><div class="sym">${name}<span>${k}${c.src === 'Binance' ? '<span class="tag live">live</span>' : ''}</span></div>
      <div class="px">$${nf(c.p, dp(c.p))}</div><div class="${cls(c.cp)}">${pct(c.cp)} <span class="meta">24h</span></div>
      <div class="meta">H ${nf(c.h, dp(c.p))} · L ${nf(c.l, dp(c.p))}${c.vol ? ' · Vol $' + (c.vol / 1e9).toFixed(2) + 'B' : ''}</div></div>`;
  }).join('');
}
let renderPending = null;
function cryptoUpdate(k, v) {
  const prev = state.crypto[k]; const dir = prev ? Math.sign(v.p - prev.p) : 0;
  state.crypto[k] = { ...prev, ...v, k, dir }; lastCryptoAt = Date.now();
  if (!renderPending) renderPending = setTimeout(() => { renderPending = null; renderCrypto(); asof('crypto', lastCryptoAt, wsLive ? 'Binance live' : 'CoinGecko', 5); }, 500);
}
const WS_HOSTS = ['wss://stream.binance.com:443', 'wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'];
let wsTry = 0, ws;
function connectWS() {
  const url = WS_HOSTS[wsTry % WS_HOSTS.length] + '/stream?streams=' + COINS.map(c => c[1] + '@ticker').join('/');
  try { ws = new WebSocket(url); } catch { wsTry++; return setTimeout(connectWS, 3000); }
  let opened = false;
  ws.onopen = () => { opened = true; wsLive = true; $('#ws-dot').classList.add('on'); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data).data; if (!m) return; const coin = COINS.find(c => c[1] === m.s.toLowerCase()); if (!coin) return;
    cryptoUpdate(coin[0], { p: +m.c, cp: +m.P, h: +m.h, l: +m.l, vol: +m.q, src: 'Binance' });
  };
  ws.onclose = () => { wsLive = false; $('#ws-dot').classList.remove('on'); if (!opened) wsTry++; setTimeout(connectWS, opened ? 2000 : 5000); };
  ws.onerror = () => { try { ws.close(); } catch { } };
}
async function coingecko() {
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=' + COINS.map(c => c[2]).join(',') + '&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true');
    const j = await r.json();
    for (const [k, , id] of COINS) { const x = j[id]; if (!x) continue; if (wsLive && state.crypto[k]?.src === 'Binance') continue; cryptoUpdate(k, { p: x.usd, cp: x.usd_24h_change, vol: x.usd_24h_vol, src: 'CoinGecko' }); }
  } catch (e) { console.warn('coingecko', e.message); }
}
async function fearGreed() {
  try {
    const j = await (await fetch('https://api.alternative.me/fng/?limit=2')).json();
    const [n, p] = j.data; const v = +n.value;
    $('#fng').innerHTML = `<div><div class="meta" style="color:var(--mut);font-size:11px">Crypto Fear &amp; Greed</div><div class="v" style="color:${v < 25 ? 'var(--dn)' : v < 50 ? 'var(--amb)' : 'var(--up)'}">${v}</div></div>
      <div style="flex:1"><div style="margin-bottom:6px">${esc(n.value_classification)} <span style="color:var(--mut);font-size:11px">(yesterday ${p ? p.value : '–'}) · alternative.me, updated ${fmtDT(n.timestamp * 1000)} IST</span></div><div class="bar"><i style="left:calc(${v}% - 2px)"></i></div></div>`;
  } catch (e) { $('#fng').innerHTML = '<span class="err">Fear &amp; Greed unavailable right now.</span>'; }
}

// ---------- news ----------
function renderNews() {
  const d = state.news; if (!d) return;
  const q = $('#news-q').value.trim().toLowerCase();
  const items = d.items.filter(n => (state.newsCat === 'all' || n.cat === state.newsCat) && (!q || n.title.toLowerCase().includes(q))).slice(0, 150);
  const lab = { war: 'War', india: 'India', global: 'Global', crypto: 'Crypto' };
  $('#news').innerHTML = items.map(n => `<li class="${n.cat === 'war' || n.sev >= 3 ? 's' + n.sev : ''}"><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="m"><span class="cat">${lab[n.cat] || n.cat}</span>${esc(n.source)} · ${fmtT(n.ts)} IST · ${ago(n.ts)}${n.place ? ' · 📍' + esc(n.place) : ''}</div></li>`).join('') || '<li class="note">No headlines match.</li>';
  const ok = d.feeds.filter(f => f.ok).length;
  asof('news', d.at, `${ok}/${d.feeds.length} feeds`, 30);
}
$('#news-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.newsCat = b.dataset.c; document.querySelectorAll('#news-tabs button').forEach(x => x.classList.toggle('on', x === b)); renderNews(); });
$('#news-q').addEventListener('input', renderNews);

// ---------- map ----------
let map, pinLayer, chokeLayer, hotLayer;
function ymd(daysBack) { return new Date(Date.now() - daysBack * 86400e3).toISOString().slice(0, 10); }
function initMap() {
  if (map) { setTimeout(() => map.invalidateSize(), 50); return; }
  if (!window.L) return;
  map = L.map('map', { worldCopyJump: true, zoomControl: true }).setView([27, 50], 3);
  const att = { osm: '&copy; OpenStreetMap contributors', esriDark: 'Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors', esri: 'Tiles &copy; Esri, Maxar, Earthstar Geographics', nasa: 'Imagery: NASA GIBS / EOSDIS' };
  const base = {
    'Dark (Esri)': L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { attribution: att.esriDark, maxZoom: 16 }), L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 })]),
    'Street (OSM)': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: att.osm, maxZoom: 19 }),
    'Satellite (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: att.esri, maxZoom: 19 }),
    [`NASA true colour (${ymd(1)})`]: L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${ymd(1)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { attribution: att.nasa, maxNativeZoom: 9, maxZoom: 12 }),
    'NASA night lights': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', { attribution: att.nasa, maxNativeZoom: 8, maxZoom: 12 }),
  };
  base['Dark (Esri)'].addTo(map);
  pinLayer = L.layerGroup().addTo(map); chokeLayer = L.layerGroup().addTo(map); hotLayer = L.layerGroup();
  const fires = L.tileLayer.wms('https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi', { layers: 'VIIRS_NOAA20_Thermal_Anomalies_375m_All', format: 'image/png', transparent: true, version: '1.3.0', time: ymd(1), attribution: att.nasa, opacity: .9 });
  const labels = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: att.esri });
  L.control.layers(base, { 'Conflict headlines': pinLayer, 'Oil & trade chokepoints': chokeLayer, 'Market hotspots': hotLayer, [`Active fires, NASA VIIRS (${ymd(1)})`]: fires, 'Borders & place labels (for satellite)': labels }, { collapsed: true }).addTo(map);
  renderMap(); setTimeout(() => map.invalidateSize(), 100);
}
function renderMap() {
  const c = state.conflict;
  if (c) {
    asof('map', c.at, `${c.pins.length} geo-tagged headlines`, 30);
    $('#choke').innerHTML = c.chokepoints.map(k => `<div><b>${esc(k.name)}</b><span class="lv-${k.level}">${k.level}</span> · ${k.hits} hits/24h<br><span style="color:var(--mut)">${esc(k.share)}</span>${k.latest ? `<br><a href="${esc(k.latest.link)}" target="_blank" rel="noopener">${esc(k.latest.title.slice(0, 90))}</a>` : ''}</div>`).join('');
    const r = c.risk; const el = $('#risk'); el.textContent = `Risk ${r.level}/5`; el.className = 'pill ' + (r.level <= 2 ? 'bad' : r.level === 3 ? 'warn' : 'ok'); el.title = `Heuristic risk gauge (1 = extreme, 5 = calm). Score ${r.score}/100, ${r.high6h} high-severity headlines in 6 h.`;
  }
  if (!map || !c) return;
  pinLayer.clearLayers(); chokeLayer.clearLayers(); hotLayer.clearLayers();
  const groups = {};
  for (const p of c.pins) { const k = p.ll.join(','); (groups[k] ||= []).push(p); }
  for (const ps of Object.values(groups)) {
    const sev = Math.max(...ps.map(p => p.sev)); const jitter = () => (Math.random() - .5) * 0.3;
    L.circleMarker([ps[0].ll[0] + jitter(), ps[0].ll[1] + jitter()], { radius: 5 + Math.min(10, ps.length * 1.5), color: SEV_COLOR[sev], fillColor: SEV_COLOR[sev], fillOpacity: .45, weight: 1.5 })
      .bindPopup(`<b>${esc(ps[0].place)}</b> (${ps.length})<br>` + ps.slice(0, 6).map(p => `<div style="margin-top:6px"><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.title)}</a><br><small>${esc(p.source)} · ${fmtT(p.ts)} IST</small></div>`).join(''))
      .addTo(pinLayer);
  }
  for (const k of c.chokepoints) {
    const col = k.level === 'HIGH' ? '#ff4d5e' : k.level === 'ELEVATED' ? '#ffb020' : '#16c784';
    L.marker(k.ll, { icon: L.divIcon({ className: '', html: `<div style="width:14px;height:14px;transform:rotate(45deg);background:${col};border:2px solid #fff;box-shadow:0 0 8px ${col}"></div>`, iconSize: [14, 14] }) })
      .bindPopup(`<b>${esc(k.name)}</b><br>${k.level} · ${k.hits} headlines in 24 h<br>${esc(k.share)}`).addTo(chokeLayer);
  }
  const m = state.markets;
  if (m) for (const [s, n, lat, lon] of HOTSPOTS) { const q = m.quotes.find(x => x.s === s); if (!q || q.p == null) continue;
    L.marker([lat, lon], { icon: L.divIcon({ className: '', html: `<div style="background:#0d1420;border:1px solid #1d2a3d;border-radius:6px;padding:2px 5px;font-size:11px;white-space:nowrap;color:${(q.cp || 0) >= 0 ? '#16c784' : '#ff4d5e'}">${esc(n)} ${pct(q.cp)}</div>`, iconSize: null }) }).addTo(hotLayer); }
}

// ---------- live TV ----------
let curVid = null;
function renderTV() {
  const d = state.videos; if (!d) return;
  const items = d.items.filter(x => x.v || x.ch);
  if (!curVid) curVid = items[0];
  $('#tv-chips').innerHTML = items.map((x, i) => `<button data-i="${i}" class="${curVid && x.handle === curVid.handle ? 'on' : ''}">${x.live ? '🔴 ' : ''}${esc(x.name)}</button>`).join('');
  $('#tv-chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; curVid = items[+b.dataset.i]; renderTV(); play(); };
  if (curVid) curVid = items.find(x => x.handle === curVid.handle) || curVid;
  if (curVid) $('#tv-note').innerHTML = `${esc(curVid.title || curVid.name)}${curVid.embed === false ? ' · <b>this channel blocks embedding</b>' : ''} · <a href="https://www.youtube.com/${curVid.handle}/live" target="_blank" rel="noopener">Open on YouTube</a>${!curVid.v && curVid.ch ? ' · <a href="#" id="alt-vid">Not playing? Try the channel feed</a>' : ''}`;
  const alt = $('#alt-vid'); if (alt) alt.onclick = e => { e.preventDefault(); $('#player-slot').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/live_stream?channel=${curVid.ch}&autoplay=1&mute=1&playsinline=1" title="live" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`; };
  asof('tv', d.at, 'stream list', 90);
}
function play(forceV) {
  if (!curVid) return;
  if (typeof forceV === 'string') { $('#player-slot').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${forceV}?autoplay=1&mute=1&playsinline=1&rel=0" title="live" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; return; }
  const vid = curVid.v || curVid.vLast;
  const src = vid ? `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&mute=1&playsinline=1&rel=0` : `https://www.youtube-nocookie.com/embed/live_stream?channel=${curVid.ch}&autoplay=1&mute=1&playsinline=1`;
  $('#player-slot').innerHTML = `<iframe src="${src}" title="${esc(curVid.name)} live" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
}
$('#playbtn').addEventListener('click', () => play());

// ---------- calendar ----------
function renderCal() {
  const d = state.cal; if (!d) return;
  const now = Date.now(), cat = state.calCat;
  const items = d.items.filter(e => e.t > now - 86400e3 * 1.5 && (cat === 'all' || (cat === 'key' ? (e.key || e.imp >= 1) : e.c === cat)));
  let html = '', day = '';
  for (const e of items.slice(0, 200)) {
    const dd = new Date(e.t).toLocaleDateString('en-IN', { ...IST, weekday: 'short', day: 'numeric', month: 'short' });
    if (dd !== day) { day = dd; html += `<div class="calday">${dd}</div>`; }
    const left = e.t - now; const cd = left > 0 && left < 7 * 86400e3 && e.key ? `<span class="cd">in ${left < 3600e3 ? Math.round(left / 60e3) + 'm' : left < 86400e3 ? Math.round(left / 3600e3) + 'h' : Math.round(left / 86400e3) + 'd'}</span>` : '';
    const x = [e.note, e.a != null ? 'Actual ' + e.a + (e.u || '') : '', e.f != null ? 'Fcst ' + e.f + (e.u || '') : '', e.p != null ? 'Prev ' + e.p + (e.u || '') : ''].filter(Boolean).join(' · ');
    html += `<div class="cev ${e.key ? 'key' : ''} ${left < 0 ? 'past' : ''}"><span class="t">${fmtT(e.t)}</span><span class="c">${esc(e.c)}</span><div><span class="ti">${esc(e.title)}</span>${cd}${x ? `<div class="x">${esc(x)}</div>` : ''}</div></div>`;
  }
  $('#cal').innerHTML = html || '<p class="note">No events.</p>';
  asof('cal', d.at, 'TradingView + key dates', 180);
}
$('#cal-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.calCat = b.dataset.c; document.querySelectorAll('#cal-tabs button').forEach(x => x.classList.toggle('on', x === b)); renderCal(); });

// ---------- refresh loop ----------
async function refresh(name, fn) { try { state[name === 'calendar' ? 'cal' : name] = await loadJSON(name); fn(); } catch (e) { console.warn(name, e.message); } }
async function refreshAll() {
  await Promise.all([
    refresh('markets', () => { renderMarkets(); renderMap(); }),
    refresh('news', renderNews), refresh('conflict', renderMap), refresh('calendar', renderCal), refresh('videos', renderTV),
  ]);
}
refreshAll(); setInterval(refreshAll, 60e3);
renderCrypto(); connectWS(); coingecko(); setInterval(coingecko, 60e3); fearGreed(); setInterval(fearGreed, 10 * 60e3);
setInterval(() => renderMarkets(), 5000); // keeps the tape's crypto prices current
if (desk.matches) initMap(); desk.addEventListener('change', () => desk.matches && initMap());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshAll(); coingecko(); if (!wsLive) connectWS(); } });

// ---------- PWA ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
let deferred; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#install').hidden = true; });
fetch('data/meta.json?t=' + Date.now()).then(r => r.json()).then(m => { $('#ver').textContent = '· data build ' + fmtDT(m.at) + ' IST'; }).catch(() => { });

if (location.hash && document.querySelector(`.panel[data-v="${location.hash.slice(1)}"]`)) showView(location.hash.slice(1));
