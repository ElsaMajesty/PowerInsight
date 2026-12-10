# Coding standards

Applies to all code in this repository: `cpd/` (React Native), `ctcp/` (Node-RED), `data-platform/`, `modules/` (Python).

## 1. Branches

| Branch | Purpose | Rule |
| --- | --- | --- |
| `main` | runnable version | never pushed directly, merged through pull requests |
| `feat/<module>` | personal work branch | branched from main, e.g. `feat/map`, `feat/supply`, `feat/forecast`, `feat/ctcp` |

The module-to-person mapping is in `docs/00-team-roles.md`. When two people touch the same module, agree in the group chat first, and never edit `docs/01-Data-Contract.md` simultaneously.

## 2. Daily flow

```bash
git checkout main && git pull
git checkout -b feat/map          # first time
git checkout feat/map && git merge main   # later syncs
git add . && git commit -m "feat(map): export node prices"
git push origin feat/map          # open a PR on the web
```

After a PR merges, go back to main and pull again.

## 3. Commit messages

`<type>(<scope>): <description>`, where type is `feat` / `fix` / `docs` / `refactor` / `chore` and scope is `cpd` / `ctcp` / `map` / `price` / `supply` / `forecast` / `data`.

## 4. Python (data-platform, modules)

- Python 3.10+, dependencies listed in the local `requirements.txt`, not agreed verbally.
- UTF-8; lowercase snake_case for files and functions, UPPER_CASE for constants.
- Every script uses `argparse`; required arguments get no default; output paths come from `--out`, never hard-coded absolute paths.
- Read files with `pathlib.Path`, not string concatenation.
- Missing files or fields should `raise SystemExit(...)` with a clear message, never silently return empty.
- Serialise with `json.dump(..., ensure_ascii=False, separators=(",", ":"))` for compact payloads; human-facing reports may be indented.
- For large volumes, scope with `--start/--end` instead of running everything by default.

## 5. JavaScript (cpd)

- Pages never call `fetch` directly, only `src/api/endpoints.js`, and never build URLs themselves.
- Colours and radii come from `src/theme.js`; no hex values in styles (chart series colours excepted).
- Every page needs loading and error states; no white screens.
- New endpoint order: contract → mock → page. Never reversed.

## 6. Node-RED (ctcp)

- Pinned to 4.1.15; HTTP GET/POST only.
- Node names describe the function; no default names like `function 1`.
- Device state lives only in flow context, with no duplicated copies across nodes.
- Response fields must match `docs/01-Data-Contract.md`; after any change, Deploy and verify with curl.
- Commit the exported `flows.json` so the lecturer can reproduce the backend by importing it.

## 7. Changing the contract

1. The proposer explains in the group chat which field changes and why.
2. Change all three places together: `docs/01-Data-Contract.md`, the matching file in `cpd/src/mock/`, and the node in `ctcp/flows/`.
3. Keep the three changes in one commit in the PR.

## 8. Never commit

Data files, `.env`, `node_modules/`, model weights (`*.lgb`, `*.pkl`), logs, editor settings. All covered by `.gitignore`.
Credentials (platform token, clientId) must be read from environment variables and never hard-coded. An old crawler once hard-coded a token; that was removed - do not regress.

## 9. Code review

At least one reviewer before merging. Check three things: fields match the contract, error branches are handled, no data or secrets committed by mistake.
