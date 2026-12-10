# Team roles (6 people)

Course requirement: CPD and CTCP must be the same people, and every member must be able to explain the whole chain, not only their own part.

Principle: one owner per area, no overlapping directories, and interface fields follow `docs/01-Data-Contract.md`; nobody changes a field privately.

## 1. Overview

| ID | Role | Directories / files | Deliverables | Defence focus |
| --- | --- | --- | --- | --- |
| M1 | Data and data endpoints | `data-platform/`, `modules/*/src/`, `data/snapshot/`, data flows | crawl/clean/export scripts, forecast chain, `docs/03-data-dictionary.md`, the data read-only endpoints | where the data comes from, how definitions are unified, how forecasts are computed, how snapshots become endpoints |
| M2 | App base + device view + device state machine | `cpd/App.js`, `cpd/src/{theme,api,components}/`, `DeviceScreen.js`, the three device endpoints | navigation, visual rules, request wrapper, device view, device GET+POST, deck and poster layout | app skeleton, why two-way read/write, how state updates, the live closed loop |
| M3 | Map page | `MapScreen.js`, `modules/01-map/` | nodal price page: summary card, node list, curve, congestion filter | where the 37 nodes come from, what the congestion flag means |
| M4 | Prices page | `PriceScreen.js`, `modules/02-spot-price/` | 96-point day-ahead/real-time curves, peaks and spreads, negative price hints | how 96 points become 24, peak definitions, how the spread is computed |
| M5 | Supply page | `SupplyScreen.js`, `modules/03-supply-demand/` | six switchable series, peak/valley, load factor, renewable share, monthly stats | why clearing space is outside the series, how renewable share is computed |
| M6 | Forecast page | `ForecastScreen.js`, `modules/04-forecast/` | 4-day forecast with bands, model metrics | how features are built, why time-based splits, how to read MAPE |

> Why M2 also owns the device view: it is the only page that POSTs, and it is coupled to `client.js`, polling and global error handling; splitting it only creates waiting.

## 2. A typical day

M1: re-export the snapshots needed that day, `curl` the five GETs, fix the script (never the contract) when fields are off.

M2: maintains the base and the device view only; when the other four ask for a new component, he adds it to `components/` - pages must not each write their own.

M3-M6: only change their own `screens/XxxScreen.js` and their `modules/0X-xxx/`; they do not touch `client.js`, `theme.js` or `App.js`.

## 3. Dependency order (cannot be reversed)

1. contract (M1 drafts, everyone confirms) - done, see `docs/01-Data-Contract.md`
2. snapshot JSON (M1) → 3. mock sync (M2) → 4. pages (M3-M6) → 5. Node-RED endpoints (M1 data + M2 device) → 6. integration

Page work does not wait for the backend: the mocks are real snapshots with identical fields, so `USE_MOCK=false` is enough to integrate.

## 4. Branches and merging

| Branch | Owner | Scope |
| --- | --- | --- |
| `feat/data` | M1 | `data-platform/`, `modules/*/src/`, data flows |
| `feat/app-base` | M2 | `cpd/App.js`, `theme/api/components`, `DeviceScreen.js`, device flows |
| `feat/map` | M3 | `MapScreen.js`, `modules/01-map/` |
| `feat/price` | M4 | `PriceScreen.js`, `modules/02-spot-price/` |
| `feat/supply` | M5 | `SupplyScreen.js`, `modules/03-supply-demand/` |
| `feat/forecast` | M6 | `ForecastScreen.js`, `modules/04-forecast/` |

`main` is never pushed directly; everything goes through a PR. Before merging, check three things: fields match the contract, error branches are handled, no data or secrets committed.

## 5. Two-week schedule (from 2026-11-30)

| Dates | Everyone | M1 | M2 | M3-M6 |
| --- | --- | --- | --- | --- |
| 11/30-12/02 | branch and local environment | snapshot scripts frozen, five GETs curl-able | base + device skeleton + mock sync | static layout from mocks |
| 12/03-12/06 | W6 gate: all Node-RED endpoints work | import data flows, Deploy, curl each | three device endpoints work, thresholds and cheap charge usable | all interactions running on mocks |
| 12/07-12/10 | W7 integration | fix scripts or flows when endpoints disagree | change `BASE_URL`, disable mock, fix global issues | point own page at real endpoints, manual refresh tests |
| 12/11-12/12 | wrap-up | final snapshots and data charts | deck and poster final, export flows.json | page screenshots, demo GIFs |
| 12/13 | submission | package | package | package |
| 12/14 / 12/17 | live demo | present data and backend | present app and device loop | each presents their page |

## 6. Deck and poster

- Deck: M2 owns layout and outline, M1 supplies data and model diagrams, M3-M6 submit screenshots plus three lines each; M2 does the final layout.
- Poster: one A3, and the system diagram is mandatory: `RN App ←HTTP→ Node-RED ←→ Simulated Storage`; M2 draws it, M1 labels the data path.
- Screenshots must use the same phone and the same date (the 2026-11-30 snapshot is recommended) so it does not look like five different apps.

## 7. Defence division (everyone must still be able to answer)

| Question type | Primary | Minimum for everyone else |
| --- | --- | --- |
| data sources, definitions, forecast models | M1 | explain how snapshots are built and why 96 points |
| app navigation, state management, POST commands | M2 | explain what happens after a button tap |
| meaning of a field on some page | the matching M3-M6 | name the fields their own page uses |
| why Node-RED and not MQTT | M2 | state that only HTTP GET/POST is used |
| how to import and reproduce the flows | M1 | port 1880 + Deploy |

## 8. Pitfalls

1. A field change must update `docs/01-Data-Contract.md`, `cpd/src/mock/` and `ctcp/flows/` in one commit.
2. Snapshot dates must match the page date; never show 11-29 data on the 11-30 page.
3. Always Deploy after editing Node-RED; not deploying means not changed.
4. Phone and computer on the same Wi-Fi, network profile set to Private, firewall opening 1880.
