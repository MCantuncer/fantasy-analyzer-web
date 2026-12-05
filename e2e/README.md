# UI checks

Every pull request opens the main pages in a real browser (Chromium, through Playwright) at phone widths 360, 390
and 430 and at desktop 1280, each in light and dark, and fails when a page shows something a person would call
broken:

| Check | What fails |
| --- | --- |
| covered | Text hidden under another box (a card, a pinned column, a badge) that is not the page's own pinned bar |
| text-overlap | Two texts drawn over each other |
| clipped | Text cut off by its box (`overflow: hidden` without an ellipsis or a line clamp) |
| off-screen | Text running past the screen's edge where no scroll brings it back |
| too-wide | A page wider than the phone (phones zoom out to fit it) |
| console | Any error in the browser console, or a crash |

The page is checked one screen at a time from top to bottom. A failure lists each problem and attaches a full-page
screenshot with every problem boxed in red and numbered: in the pull request, open the failed **UI checks** run,
then **Artifacts → ui-checks-report** (open `index.html`).

The pages run on recorded data (`fixtures/api.json`): no server, no ESPN cookies. The browser's clock is set to the
moment of the recording, so "tonight" is the recorded night.

## Run it locally

```sh
npm run build
npx playwright install chromium   # once
npm run test:ui                   # every page, every size
npx playwright test --project=phone-390-dark -g estimates
npx playwright show-report        # the marked screenshots
E2E_SHOTS=1 npm run test:ui       # also keep a screenshot of every page in test-results/
```

`audit.spec.ts` tests the checker itself: a page with one of each break must fail, and the patterns the site
means (an ellipsis, a pinned top bar, a whole-row button, a full-height pinned column) must pass.

## When a check is wrong

- A cut or overlap that is the design: mark the element (or a parent) with `data-e2e-ok="clip"` or
  `data-e2e-ok="overlap"`.
- A real problem that can't be fixed in this pull request: add it to `known-issues.json` with the page, the kind,
  a piece of the element path from the failure message, and why. The checks skip it until it is fixed.

## Add a page

Add it to `pages.json` (a name and the address; `click` opens something first, like a player card), then
record its data again.

A page can run on answers the recording doesn't hold: `answers` names a fixtures file whose answers stand in for
the recorded ones (`fixtures/crazy-calls.json`: a settled night of Crazy 1's calls with both bars and his record).

## Record the data again

The recording comes from a local API on the public sample league, signed in as a local account seated on a team.

```sh
# in fantasy-analyzer-api (no DATABASE_URL: accounts live in memory)
uv sync --locked --no-dev
PYTHONPATH=. LINE_LOG_LEAGUE_ID=744636428 SAMPLE_LEAGUE_ID=744636428 SAMPLE_SEASON=2027 SECRET_KEY=x \
  .venv/bin/python - <<'PY'
import uvicorn
from app.accounts import MemoryAccountStore
from app.main import create_app
acc = MemoryAccountStore()
acc.teams[(744636428, 2027, 3)] = 1  # the first account is seated on team 3
uvicorn.run(create_app(accounts=acc), host="127.0.0.1", port=8000)
PY
# sign up (POST /api/auth/signup), add the league (POST /api/my-leagues/add), warm the sample (GET /api/sample/refresh)

# in this repo: the preview proxies /api to the local API
npm run build && npx vite preview --port 5173 &
E2E_TOKEN=<token from sign-up> node e2e/record.mjs          # PAGES=moves,scores to record only some
```

The sample league is public on ESPN; the recording holds its team names (as the README screenshots do), no
manager names and no cookies.
