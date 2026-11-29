# WWAi Live

Installable web app (PWA) with live markets, crypto, a war and conflict map with satellite layers, news feeds, live TV and an economic calendar.
It runs entirely in the browser from free public sources. There is no server, no API keys and nothing to pay for.
It is read-only: it never places orders or bets.

## Where the data comes from
| Panel | Source | Freshness |
|---|---|---|
| Crypto: BTC, ETH, SOL, XRP, BNB | Binance WebSocket (`@ticker`), straight from your browser; CoinGecko as backup | **Live** (tick by tick); CoinGecko every 60 s |
| Fear & Greed | alternative.me | daily index, checked every 10 min |
| Indices, commodities, FX, rates (Nifty, Bank Nifty, Sensex, India VIX, S&P, Nasdaq, Dow, Nikkei, Hang Seng, Kospi, Shanghai, DAX, FTSE, Euro Stoxx, Brent, WTI, gold, silver, copper, USD/INR, DXY, US 10Y, EUR/USD) | Yahoo Finance, fetched by GitHub Actions | **Delayed**: snapshot every ~10 min, plus the exchange's own delay (shown on each row) |
| News (Geopolitics/war, India markets, Global, Crypto) | RSS: Al Jazeera, BBC, France 24, DW, UN, Reuters and AP (via Google News), ET Markets, Moneycontrol (via Google News), Mint, Business Standard, CNBC, CoinDesk, Cointelegraph, Decrypt | ~10 min |
| War map pins, chokepoint status, risk gauge | geo-tagged headlines from the news feeds (`site/geo.mjs`) | ~10 min |
| Map layers | Esri dark grey, OpenStreetMap, Esri World Imagery, NASA GIBS (VIIRS true colour from yesterday, Black Marble night lights, VIIRS active fires) | tiles load live; NASA imagery is daily |
| Live TV | each channel's current YouTube live stream, found by Actions | stream list ~10 min |
| Economic calendar | TradingView public calendar + hand-picked key dates (`KEY_EVENTS` in `scripts/fetch-data.mjs`) | ~10 min |

Browsers can't call Yahoo, RSS feeds or TradingView directly because those sites block cross-origin requests (CORS).
So `scripts/fetch-data.mjs` runs in GitHub Actions every ~10 minutes, writes `site/data/*.json`, and deploys the site to GitHub Pages.
GitHub Actions minutes are free and unlimited for public repositories.

## Run locally
```bash
node scripts/fetch-data.mjs      # refresh site/data/*.json
cd site && python3 -m http.server 8080
```

## Install on a phone
- **Android (Chrome):** open the site, tap **Install app** in the header (or ⋮ → *Install app* / *Add to Home screen*).
- **iPhone (Safari):** open the site, tap Share → *Add to Home Screen*.

## Notes
- Scheduled workflows can run a few minutes late at busy times. GitHub pauses them after 60 days without commits, so the workflow makes an empty keep-alive commit every ~40 days.
- Live TV: YouTube hides the current live-stream id from GitHub's servers, so the app plays the last known 24/7 stream id saved in `site/data/videos.json` (these rarely change), with a link to the channel's live page. To refresh the ids, run `node scripts/fetch-data.mjs videos` on a normal computer and commit `site/data/videos.json`.
- To change the key calendar dates, edit `KEY_EVENTS` in `scripts/fetch-data.mjs`.
- Not trading advice.
