# Repository permissions and collaboration setup

Repository: `ElsaMajesty/PowerInsight` (private).

## 1. Invite the team (free)

Settings → Collaborators → Add people → enter their GitHub username or linked email → they accept.

Private repositories do not charge per collaborator; no organisation upgrade or paid plan needed.

Everyone should fill in their GitHub username below (commit once so PRs are easy to trace):

| ID | Name | GitHub username | Area |
| --- | --- | --- | --- |
| M1 | | | data and data endpoints |
| M2 | | | app base + device view + device state machine |
| M3 | | | map page |
| M4 | | | prices page |
| M5 | | | supply page |
| M6 | | | forecast page |

## 2. Branch protection (prevents accidents, free)

Settings → Branches → Add branch protection rule:

- branch name pattern: `main`
- enable Require a pull request before merging
- enable Require approvals (1 is enough)

Nobody can push to main directly, so nothing gets overwritten the night before the defence.

## 3. PR flow (two minutes to learn)

1. `git checkout -b feat/map` locally
2. `git push origin feat/map`
3. on the web, Compare & pull request, title like `feat(map): congestion filter for the node list`
4. at least one Approve, then Squash and merge
5. locally `git checkout main && git pull`

`.github/PULL_REQUEST_TEMPLATE.md` already lists the self-check items; tick them off.

## 4. Pre-commit checks

- the raw data directory, `data/snapshot/*.json` and `.env` are not committed
- no hard-coded tokens, passwords or LAN IPs (`BASE_URL` edits stay local, or M2 applies them centrally)
- new dependencies recorded in the matching `package.json` / `requirements.txt`

## 5. Do not

- add paid Actions, enable paid Projects, or use LFS (data is not in the repo anyway)
- switch the repository to public (the data comes from a partner platform and is course-only)
- edit `docs/01-Data-Contract.md` from two sides at once; announce it in the chat first
