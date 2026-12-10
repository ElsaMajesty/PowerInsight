# PowerInsight · Shaanxi spot-power interconnect product (CPD + CTCP) — development master plan

> Repo: GitHub `PowerInsight`, `main` is protected; raw data never goes into Git — only code, scripts, docs, flows and slides.
> Hardware: **simulated hardware** (no physical board). Device state lives in Node-RED context variables, which is allowed by option A of the course.

## 1. What already exists

- data source: spiritfox.cn Shaanxi spot market platform; crawler, cleaning and ML/NN forecast code done
- data output: standardised snapshot JSON (15-minute steps, 96 points per day) following the data contract
- repository skeleton and `.gitignore` (all data folders, keys, caches excluded)
- documentation skeleton: roles, API contract, environment notes, integration checklist
- M1 product idea and the four core tabs agreed (map nodes / spot price / supply and units / price forecast)
- chain model: App ↔ HTTP GET/POST ↔ Node-RED ↔ simulated hardware state

## 2. Still required (core list)

1. freeze the **data contract**
2. Node-RED 4.1.15 flows: every HTTP endpoint, state persistence, snapshot reading, command handling, exported `flows.json`
3. React Native app foundation: routing, bottom tabs, global request wrapper, loading/error components, shared styling
4. the four business tabs (map, price, supply, forecast)
5. the device control page (the course mandates POST commands to close the two-way loop)
6. mock JSON files identical to the contract, for M2 frontend work
7. end-to-end integration: app on real endpoints, LAN read/write loop tested
8. deliverables: presentation deck covering the eight mandatory sections, A3/A4 system-diagram poster
9. defence preparation: everyone can explain the chain, the endpoints, the code and the data flow

> Warning: **missing device control + POST endpoints loses marks (one-way communication).**

## 3. Goals

1. deliver the three M3 items — React Native app source, deck, poster — plus `flows.json` as a bonus
2. live demo loop: tap in the app → POST command → Node-RED updates device state → GET refresh → UI updates
3. every JSON structure strictly matches the data contract: CPD, CTCP and mocks agree character for character
4. HTTP GET/POST only, Node-RED pinned to 4.1.15, LAN access at `computer-IPv4:1880`
5. runs in Expo Go — **no native build, no paid accounts, no cloud services**
6. any member can explain the full chain, any endpoint and any module during the defence

## 4. Toolchain

### Shared basics
- Git + GitHub for collaboration
- Node-RED **pinned to 4.1.15** (`npx node-red@4.1.15`)
- VS Code as the single editor

### CPD (React Native app)
- Expo Go for on-device preview (Android first, iOS compatible, no Android Studio or paid Apple account)
- dependencies, fixed, no additions: `@react-navigation/native`, `@react-navigation/bottom-tabs`, `react-native-chart-kit`, `react-native-svg`, `expo`, `expo-status-bar`
- language: JavaScript, no TypeScript

### Data side
- Python only for crawling, cleaning, forecasting and snapshot export; Python never runs inside the app or Node-RED chain
- Conda for Python environments

### Documentation and output
- Markdown for repo docs
- PowerPoint / Figma for the poster diagram (hand-drawn is acceptable)

## 5. Six-person split: tasks, deliverables, branches, boundaries

> Member codes: A / B / C / D / E / F

### A · data + CTCP backend (crawler, forecast, Node-RED endpoints)
Branch `feature/crawler-node-red`
- freeze `docs/01-Data-Contract.md` and publish JSON samples
- run crawler and forecast scripts, export snapshot JSON to the shared drive
- set up Node-RED 4.1.15 and implement every GET/POST endpoint per the contract
- maintain the global device state, accept POST commands, mutate state
- verify each endpoint with browser or curl so responses match the contract
- export `flows.json` and commit it

Deliverables: contract, snapshot export scripts, `flows.json`, endpoint self-test record.
Dependency: B and C-F cannot start until the contract is frozen.

### B · app foundation + device control page
Branch `feature/cpd-base`
- scaffold the Expo project, bottom 4-tab navigation, status bar, global palette
- wrap `src/api/client.js`: BASE_URL, USE_MOCK switch, request layer, error capture
- shared components: loading overlay, error banner, card
- **device control page**: buttons, state display, command dispatch
- provide the shared mock import path for the four page owners
- own dependency versions and write `cpd/README`

Deliverables: runnable RN foundation, request utility, device page, mock folder.

### C · page 1, grid node map
Branch `feature/page-map` — reads `GET /api/map/nodes`; node info, load data, date filter; read-only; owns chart, layout, interaction. Deliverable: page source and screenshot for the deck.

### D · page 2, spot price
Branch `feature/page-price` — reads `GET /api/price/series`; time-of-use curve, peak/valley markers, date switch. Deliverable: page source and screenshot.

### E · page 3, supply and units
Branch `feature/supply-demand` — reads `GET /api/supply/overview`; unit output, supply/demand balance, bid space. Deliverable: page source and screenshot.

### F · page 4, price forecast
Branch `feature/page-forecast` — reads `GET /api/price/forecast`; forecast curve, band, history comparison. Deliverable: page source.

> Collaboration rules:
> 1. work only on your own feature branch, open a PR, merge after review; never push to `main` directly
> 2. request new shared components from B; page owners never edit `client.js`, navigation or global styles
> 3. when A changes the contract, everyone updates mocks, endpoints and parsing logic

## 6. Fixed endpoint list (data contract, V1.1)

> Base URL `http://[computer-IPv4]:1880`, all responses `application/json`.
> GET reads data, POST sends commands (the course requires two-way communication).

| Method | Path | Purpose | Caller |
| --- | --- | --- | --- |
| GET | `/api/health` | health check, is the backend reachable | app global |
| GET | `/api/device/status` | current simulated device state | device page |
| GET | `/api/device/log` | device command log | device page |
| POST | `/api/device/command` | send a control command (the only write endpoint) | device page |
| GET | `/api/map/nodes` | node and unit map data | map page |
| GET | `/api/price/series` | spot price series | price page |
| GET | `/api/supply/overview` | supply/demand overview | supply page |
| GET | `/api/price/forecast` | price forecast | forecast page |

Field-level detail: `docs/01-Data-Contract.md`. Quick reference: `docs/08-data-and-api-cheatsheet.md`.
