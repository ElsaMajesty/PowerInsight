# Milestones and submission checklist

## M1: 11/25 Team list & Product Idea ✅
Member list plus a 2-3 page idea covering the four questions: product and users, what the device does, what the app shows, what the app can control.

## M2: 11/26 Prototype + Data Contract + Mock ✅ (not submitted, checked in class)
- app prototype: page layout and navigation
- data contract: `docs/01-Data-Contract.md`
- mock data: `cpd/src/mock/*.json`, fields identical to the contract

## W6: 11/30 - 12/03 Node-RED endpoints done (not submitted)
- [ ] Node-RED 4.1.15 installed and running
- [ ] `ctcp/flows/powerinsight-flows.json` imported and deployed
- [ ] all endpoints verified one by one in the browser or with curl
- [ ] device state context persists (contextStorage in settings.js)
- [ ] error branches (400 / 409) trigger and return the right code

## W7: 12/07 - 12/10 end-to-end integration
- [ ] app points at the computer IPv4, mock disabled
- [ ] home / prices / forecast / device all on real data
- [ ] command sent → backend state changes → app refreshes, full loop
- [ ] phone and computer on the same Wi-Fi, tested both near and away from the router

## M3: 12/13 Final submission (LMS, everything together)

| # | Deliverable | Form | Owner | Check |
| --- | --- | --- | --- | --- |
| 1 | The App | React Native source in `cpd/`, the lecturer can `npm install && npm start` | M1 | no hard-coded IPs, no mock switch left on |
| 2 | Presentation slides | outline in `slides/` → final deck (PDF backup) | M7 | all eight mandatory sections present |
| 3 | Poster | copy and diagram in `poster/` → A3/A4 output | M7 | diagram shows App ↔ HTTP ↔ Node-RED ↔ Hardware |
| annex | Node-RED flows.json | `ctcp/flows/powerinsight-flows.json` | M5 | importing restores the backend |
| annex | data contract | `docs/01-Data-Contract.md` (PDF export allowed) | M1 | matches the real responses |

Must pass before submission: `docs/05-integration-checklist.md`

## Live demo: 12/14 08:00-12:00 and 12/17 14:00-18:00

- live chain: app action → HTTP → Node-RED → device state update → app refresh
- three guaranteed demo actions:
  1. open the app, the home screen shows live prices and device SOC
  2. switch the device to charge and watch `currentPowerKw` go negative
  3. switch to auto, set a threshold and show one-tap cheap-window charging
- network fallback: phone hotspot with a fixed computer IPv4; edit `API_BASE_URL` in `cpd/src/config.js` in advance (locally, never committed)
