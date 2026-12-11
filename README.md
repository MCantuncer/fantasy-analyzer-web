<div align="center">

# COURT · Web

**Win your ESPN fantasy basketball league with trades the other owner will actually accept.**

[![CI](https://github.com/MCantuncer/fantasy-analyzer-web/actions/workflows/ci.yml/badge.svg)](https://github.com/MCantuncer/fantasy-analyzer-web/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-fantasy--analyzer--web.vercel.app-5b5bd6?logo=vercel&logoColor=white)](https://fantasy-analyzer-web.vercel.app)
[![API](https://img.shields.io/badge/API-fantasy--analyzer--api-3776AB?logo=github&logoColor=white)](https://github.com/MCantuncer/fantasy-analyzer-api)

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/query)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Deployed on Vercel](https://img.shields.io/badge/deployed_on-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com)

[Live app](https://fantasy-analyzer-web.vercel.app) · [Backend](https://github.com/MCantuncer/fantasy-analyzer-api) · [Report a bug](https://github.com/MCantuncer/fantasy-analyzer-web/issues)

</div>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [API types](#api-types)
- [Private leagues and security](#private-leagues-and-security)
- [Deployment](#deployment)

## Overview

The web client for COURT (**C**ategories, **O**dds, **U**pgrades, **R**osters, **T**rades), built for ESPN **9-category head-to-head** leagues. Enter a league ID (or paste your ESPN team page URL), verify your team, and every move is ranked by how much it changes your playoff odds: trades the other owner should accept, free agents paired with the right drop, and where your categories stand.

All the modelling happens in [fantasy-analyzer-api](https://github.com/MCantuncer/fantasy-analyzer-api). This app presents it.

## Features

| | Feature | What you get |
| --- | --- | --- |
| ⚡ | **Moves** | Your best move today (a pickup or a trade) with your playoff odds before and after, free agents whose minutes just jumped right under it (Ahead of the wire), trades to offer (Fair, where both teams' odds rise, and Bold, a win on paper for them; each trade's change in your odds is a strip of light on one scale, so trades compare down the list), and how often you win each category. |
| 🔁 | **Trade Park** | Pick up to four of your players and see every team's best deal for them, with acceptance odds, a ready-to-send pitch and your playoff odds before and after. On wide screens the players in the deal are lit and a beam of light runs from each to the centre line, where the odds stand. |
| ⚖️ | **Check a Trade** | In Trade Park: enter any trade with any team, one they offered you or one you're about to send, and see what it does to both teams: a call for you (Take it, Close call, Pass), how it lands for them, both teams' playoff odds before and after, the paper value and who else has to be cut. |
| 🧊 | **Injury risk** | Players who keep missing games carry an amber durability score (tap it for what it means), and every trade's odds count them for fewer games. |
| 🎯 | **Trade For** | Pick any rostered player: his fit with your build, his owner's needs, and three offers (best, safer, cheaper). On wide screens the offer on the table and the player you want each send a beam of light to the centre line, where your playoff odds stand. |
| 📊 | **My Team** | **My Players** on top: your ESPN lineup slot by slot, each player live (lit only while he is on the floor), final, later or idle with his game and line, refreshed every minute so moves made in ESPN show up. Before tip-off each row shows the matchup with the tip time and a countdown, plus one quiet line of his season points, rebounds and assists; one line on top gives the next tip and who sits, and players without a game show when they play next; once games start the lineup is a stat sheet with minutes drawn as a strip of light down the column, and on phones all ten figures sit under the name with nothing to swipe; plus a swap nudge when a bench player plays and a starting slot has no game. A player tagged by the injury report shows his chance to play ("Q · Leave in · 55% to play", from five seasons of NBA injury reports), and the night's one game-time call sits under the doubtful starter: who covers him from the bench and whether waiting for the final word is free (the sub tips after it usually lands) or he must decide now. Out players show games missed and their chance for the next game, with a green "Could be back" line when the news upgrades them. Then how often you win each category in an average week (locked, swing or losing), your roster's trade and category value, and keepers that are never offered or dropped. Keepers are saved with your account, so they are the same on every device. |
| 🛒 | **FA Targets** | Free agents paired with the right drop, their effect on your playoff odds drawn as a strip of light on the same scale as the trades, and the best day to add them. A free agent on a hot run is marked **Straw fire** (hot shooting that cools off fast), **Bigger role** (more minutes, the part that tends to stay) or **Role and luck**; open the row for what his run was made of and how much of it should last. Opening a row also shows **Next game**: his line for his next game (or the game on now), one number per stat, over the line of the player you would drop. |
| 🚪 | **Ahead of the wire** | Free agents whose minutes just jumped in their team's last two games, caught after the first big game and before the second. One is open (the first worth a try), the rest are short rows with their mini minutes wall, jump, cause and verdict. The open card shows the minutes game by game (coach's-decision games bracketed, usual and season lines, a gold Now line), why (teammates out with when they're back, just back, day-to-day, the team's record, or plainly no cause found), what rises like his went on to play, and his line at the new minutes against your drop in every category. **Try** when he helps your team if the minutes hold, **Watch** when he doesn't yet. |
| 🃏 | **Player cards** | Tap any player's name for his team's latest games (final score, what he did in garbage time, and the ones he missed marked out with the injury when ESPN gives it), health, news and every move of him in your league. A player on a hot run also gets the Straw fire or Bigger role story, and every card opens with **Schedule this week**: his team's games Monday to Sunday standing on one floor (played games lit with his minutes, games to come as hollow frames with the opponent's logo and the tip in your own clock, a gold Now line, back-to-backs spanned), his game count beside how many NBA teams play 1, 2, 3 or 4 that week, and a tap on a game opens his line or its US and local tip time. Then **Next game**: his line for his next game (who and when in its head), one number per stat, the same line FA Targets uses. |
| 〰️ | **Steady / Swingy** | How far a player lands from our points line night after night, sized for his line. **Steady** players land close to it, **Swingy** ones far over and under (none in between, under a 10-point line or with under 10 games). The verdict is written by hand on a thin rule in the corner under the face on FA Targets (tap it for his card at Next game) and after "% owned" on his card, where Next game adds his last 30 nights against our line and the likely low and high of his next game. |
| 🪪 | **Team & manager card** | Tap a fantasy team's name (Standings, the matchup stage, trades, Styles, Builds, Trade of the day, League Chat, news moves) for its card: manager, place, category record, games back and streak; **Scouting** puts their nine category totals against yours as lanes of light with their league ranks, our best trade idea with them (acceptance, playoff odds both ways, weekly win chance moved) and their weeks (tap a finished week to relight the lanes with that week's results); **Rotation** is their roster on the stat sheet; **Front Office** sets their moves, FAAB, lineup habits, trade door and waiver order beside yours. A player name on it opens his card on top. |
| 🔎 | **Player search** | Find any NBA player from the header on every league page: press `/` or Ctrl/Cmd+K on a computer, or the Search key at the end of the bottom bar on a phone. Results come with each key you press (accents and initials like `sga` work), each one saying who has him in your league, and filter to All, Free Agents, Taken or Yours. Pick one to open his player card; closing it brings you back to the same list. |
| 👥 | **Team card** | The same search finds the 30 NBA teams (`den`, `nugg`, `okc`, `sixers`), with your stake in each, and the team's name on any player card opens it too. The card opens on tonight: the opponent (tap it for its card on top), the tip in your own clock and how long until it. Then the walkout: the starting five in five doors under one lamp, the lamp as bright as the five is sure (nba.com's Confirmed or Expected five, else who started the last game), each door lit as far as its player is sure to play (healthy to the floor, a Questionable player down to his chance with the team's word and a tap for why). Below: the bench by minutes (a healthy player who sat 2+ games in a row says so), the deep bench folded, who is sidelined, and the last five games. Every row says who has him in your league. Back goes to the card you came from; Esc steps back one card, × closes all. |
| 📝 | **Trade feedback and rules** | Rate a trade idea to have it checked against today's league, and set rules (protect a category, skip a team, no injury-prone players) that hide ideas breaking them. |
| 🏆 | **League** | Your matchup as a stage of nine lanes of light, with a **Game plan** beside it: the one category most open this week, who still plays for it and the pickup that moves it. Then every team's build and punts, and simulated standings and playoff odds. |
| 🎬 | **Film Room** | Every finished week in review on the League tab: your tape (score and all nine categories), game balls for the player, team and pickup of the week, standout free agents still on the wire or grabbed, the week's top ten players, every final score and a few awards. |
| ⭐ | **Trade of the day** | One league-wide win-win trade between any two teams, the same for everyone that day, with a "Would you take it?" poll. |
| 📅 | **Projected final** | Who wins your matchup and each category by Sunday, and who to bench on crowded days when more players have games than you have lineup spots. |
| 🏀 | **Scores** | Live NBA scores and box scores, each player tagged with his fantasy team, plus your games still to play this week. The page opens on the night by name (Tonight, Last night, or its weekday) with where it stands, how many of your players are in action and how many of our calls came in, and the days on one line under it. The night stands on one clock: every game is a lane with its two clubs and their logos, the score, and four quarter panes set on the night's hours from its tip. A played quarter shows both sides' points and is lit from the side of the club that won it, the winner always taking more than half of it and more the wider the margin; once the third quarter is on, a small stamp on the seam after the second gives the halftime score; quarters still to come are hollow, and one line of light marks now across every lane. While a game is on, each club carries a small TV-scoreboard mark: its team fouls this period as a faint number after the abbreviation, a small upright BONUS tag, about the height of the name, on the club that shoots free throws on every foul, and its timeouts left as dots under the name (between quarters only the dots stay). On a phone the clock is drawn wide enough for each quarter's points and slides sideways under the clubs, score and our call, which stay put; a swipe on any lane moves every lane, the hours and now together. Lanes read in three groups, Live, Up next and Final, with your players and your opponent's named beside their game. Beside the night stands your matchup for that day as a ledger: each category with your figure, the margin and theirs. Under it one stat sheet lists every player of yours and your opponent's whose game has started, one side at a time with a team switch (yours first), with his line and where his game stands; pointing at a player or a category lights it everywhere on the page. What is still to play this week follows: a grid of the days left (on phones each name gets its own line above its days, so it is never cut), or a short list beside the sheet once one day is left, and every NBA game left in a row at the foot. Every game carries our call: the score we expect for each side and the total, locked at tip-off, with how sure we are of the winner and a mark that is hollow while the game is open, a green dot when we called it and a red cross when we did not. A game opens its box score right under its lane; the box draws the call large in outline over the real result. The box score stands on the site's stat sheet, one club at a time, picked with a team switch that stands right over the sheet under the call (on a phone with the score by quarter above it, and the columns sliding sideways under the pinned names), each player with his position and his owner, the club's totals last; a tap on a stat sorts both clubs by it. While a game is on, the five on the floor wear a pen ring with their position, listed first as a lineup (PG to C) above the bench; the "On court" key turns that order off. |
| 📰 | **NBA News** | Injuries, trades and role changes checked against several sources, and who gains minutes when a player is out. In your league a face is lit only if he is yours or this week's opponent's, so the stories that touch your week stand out. |
| 💬 | **League Chat** | The league's moves feed (claims, bids, adds, drops and trades) and chat, with reactions, replies and trade votes for verified managers. |
| 🔐 | **Accounts** | Email or Google sign-in, Forgot password with a single-use emailed link, followed leagues, and team verification through ESPN. |
| 🩺 | **Site health** (admins) | A crash screen with Reload instead of a blank page, and for admins a private page with daily visitors, pages opened, new accounts and analyses (counted without cookies or ids) plus server and website errors grouped with a count, to mark fixed. |
| 📏 | **Our Estimates** | A card on My leagues (tonight's biggest gap) opens a night's sportsbook lines beside ours with team logos and a plain sentence on each line and game (a player's name opens his card, in the league you manage a team in), biggest gaps above the book first, for players (points, rebounds, assists, steals, blocks, 3PM) and games (winner, margin, total, team points). Once games are final each side gets ✓ or ✗ against the actual result (within a band, e.g. ±5 points), with whose number was closer, a night tally and a field of how divided the two are. A Kupon bet whose player has a teammate who may sit (a day-to-day tag) shows both of that teammate's worlds on its Why tab as the two parts of one bar, each as wide as its chance: our number and our chance if he plays and if he sits. Pressing a part turns the answer and the build into that world; once the game is over the world that happened is the one shown, with the result on the same ruler, and the Kupon row says "Stewart sat" or "Stewart played". The page head carries the night's state under the name (how many games are live and up next, the next tip) and how the night's Kupons stand (landed, alive, lost; a count of none is not drawn), and the open night in the row of nights carries the lamp's line on the head's rule. Under the head, the board: the night's games in tip order are columns, and each game's stub holds its own pool, its two best player picks (per player the rung under 2.15 odds that pays most for our chance; a face and a short name on each), a tear line, then its two match bets (the winner and the total) drawn lighter. Only bets we call 60% or likelier are picks (Can 2026-12-03, "eliminate weak ones": over ten nights the 50-60% rungs said 54% and landed 54%, a coin flip the board had shown as a candidate): a player's pick is his best such rung, a weaker match bet is left out, and a game whose player bets all sit under it says "None at 60%+"; Surprise keeps its longer picks; Highest Confidence may take a winner (never a total for now), and a match bet it took carries its mark in full ink. The stub's side bet is the winner and no longer the handicap (Can 2026-12-09, "Winner replaces the handicap"): over ten replayed seasons at real closing lines the handicaps we called 60%+ said 64% and landed 51%, the winners said 66% and landed 62.5%; the handicap keeps its row on the game's card. Each pick carries a bar of our chance against a tick at what its odds need, gold when the odds pay at least what our chance says. Highest Confidence and Players Only are built only from those pools, and no Kupon ever carries two players of one game (iddaa won't combine them), and Highest Confidence takes one pick a game, a player or a match bet: a pick a Kupon took carries that Kupon's mark in its stub and hangs on a string under its game onto the Kupon's wire (a pick both took hangs once, between the two wires), solid where its picks have landed, hollow ahead of Now and dead after the pick that lost it, with its total odds and how it stands at the end of the wire. Surprise takes any pick, so it has a torn lane of its own under the board with no strings. The pen rings the total of the first Kupon to come in. A game's name puts it on the Game picks stage and the lamp's light falls down its column; pointing at a pick lights it wherever it lives. Under 1100px the slips come first, then each game's stub on its own (its picks side by side), and the row of games stays as the way to pick one. From 1100px the board's row of games is the picker, so the list of matches steps aside and the game's card takes the page's width right under the board, where the light lands on it: our score and the game's three bets on one side, its quarter bets with value on the other, each bet a row on a hairline (the book's tick against our dot), and ‹ › walk the night in tip order. Tapping one of the game's bets opens its whys (a bottom sheet on phones, in place under the bet on wide screens): the chance its odds need beside ours and what 100 such bets bring back, who is ruled out, our call built piece by piece to the book's line, 100 games like it with each side's dots in its team's colour, what swings and sinks the bet, and how our game bets did lately by chance band (said X%, happened Y%); a held over shows the hold dates. The board, the head's figures and the slips are linked: point at a Kupon's name, a pick or a figure (a tap on phones) and the same Kupon and pick stay lit everywhere, with the games they are played in, while the rest steps back. The page runs the board, Game picks, Our record, the slips, where we and the book disagree, then the tools. Our record's running record ends with what each bet pays back for every 100 staked: game bets by kind (two-way lines down to total points ranges) and every settled player rung by odds band, the filled part of each bar coming back and the hatched part what the book keeps. For anyone signed in. Comparison only: the sportsbook never feeds the model. |
| 🌱 | **Seeds** | A button in the Our Estimates head (five lines meeting a gold Now line) opens the engine ideas on trial before they touch the picks (`?view=seeds`). Each seed is a row: what it changes, a lane on one shared calendar with its root growing night by night towards Now (the running gap to its bar, said or needed against what happened, with the band the evidence allows, faint and wide on a few nights and only a solid edge once it clears the bar), dots for the nights still ahead to its verdict date, and its figures as said X% against happened Y% with how many bets and nights back them. Seeds that sprouted keep their record and run on as "In the picks"; dropped seeds keep theirs too as a path below tonight's line: each season they were tested on (or night they ran) at what it got against the dotted line it needed, a green dot where it helped and a cross where it did not, with its running average as the root and the band those seasons allow, ending in the cross where it was dropped and its average in its own unit. Its sheet lists every season. A seed opens its own sheet (`?seed=`): the bar in words, the chart, every night as landed and missed marks, what it needs from here to reach its bar by the verdict, and its record from before the trial. For anyone signed in. |
| 🌙 | **Crazy 1's World** | A small moon button in the Our Estimates head (its moon orbits slowly, turns to look at where your pointer comes in, then orbits on from there; hover shows "Crazy 1 · Heat Check") opens a persona's own page (`?view=crazy`), where the big moon beside the name does the same. Crazy 1 takes moonshots: players he thinks go off, far over what we expected. Tonight is a sky over the games in tip order, each moonshot (top 5 points and top 5 rebounds) a star as high as his chance he goes off, with Our chance as a hollow dot under it. Tap a star for its card (on phones and tablets it opens as a small card at the star, so the page doesn't jump; headed "Moonshot" with a small pen arc to a moon): his line, the "Goes off" bar (his big night, about 1.3x the line, the number Our chance gives 30% or less: Klay 17+ on a 13.3 line), both chances as two fills, the "Moon" bar beside it with its two chances (about twice the line, Klay 28+), and why in plain words (hot hand, wild swings, a minutes rollercoaster, done it lately; the beliefs that caught more go-off nights than expected in a blind five-season replay). Belief chips draw their constellation through the calls they pushed; the plain rows below pull open to the same reasons. Games a belief moves (a fallen contender against a recent playoff foe, a favourite bouncing back, tankers, two one-man shows) are listed as games that could break. Belief cards turn over to their seasons; a Player myths and a Game myths button each open a pop-up (a bottom sheet on phones) of the fan beliefs he tested and threw out, such as a soft defense tonight or coach vs coach; and his record counts the calls that went off (the big-night bar) against what Our chance expected of the same calls, with the ones that went all the way "to the moon" counted on their own, one tappable mark per call that opens its card at the mark (All / Went Off / Behaved; a ruler with both bars and what he got), "too early" until the 95% range clears zero; his game calls against Our call sit under it. He picks twice a night and keeps both: **First Hunch** (a crescent moon) when his calls open at 22:30 Istanbul, and **Last Word** (a full moon) 90 minutes before the first tip, with the fives and late news in; a switch under the night picker turns the whole World to either look (one still to come is a dashed moon with the minute it lands), and his record shows both side by side, caught over picks beside what Our chance expected, with "I called it" in Moonshots I missed following the look shown. His numbers never go into Our call, Our Estimates or the Kupons. |
| 🌗 | **Light and dark themes** | Designed for data-heavy screens on desktop and phone. |

## Screenshots

From a real league (Chill Primera Division), in the dark theme.

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/moves.webp" alt="Moves: the best move today with playoff odds before and after, the season outlook and how often you win each category" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Moves</b></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/trade-park.webp" alt="Trade Park: two picked players and the best deal for them, with acceptance odds, both teams' playoff odds and the pitch" /></td>
    <td width="50%"><img src="docs/screenshots/trade-for.webp" alt="Trade For: one player's fit with your build, your playoff odds if you add him, and the best offer for him" /></td>
  </tr>
  <tr>
    <td align="center"><b>Trade Park</b></td>
    <td align="center"><b>Trade For</b></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/my-team.webp" alt="My Team: weekly win chance per category and the roster with trade and category value" /></td>
    <td width="50%"><img src="docs/screenshots/league.webp" alt="League: your matchup by category, the projected final and this week's matchups" /></td>
  </tr>
  <tr>
    <td align="center"><b>My Team</b></td>
    <td align="center"><b>League</b></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/scores.webp" alt="Scores: a night of NBA games, with your players' combined line against your opponent's" /></td>
    <td width="50%"><img src="docs/screenshots/league-chat.webp" alt="League Chat: the league's waiver claims, adds and drops with reactions and replies, and FAAB spent per team" /></td>
  </tr>
  <tr>
    <td align="center"><b>Scores</b></td>
    <td align="center"><b>League Chat</b></td>
  </tr>
</table>

### On a phone

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/moves-phone.webp" alt="Moves on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/league-phone.webp" alt="League on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/scores-phone.webp" alt="Scores on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/my-team-phone.webp" alt="My Team on a phone" /></td>
  </tr>
  <tr>
    <td align="center"><b>Moves</b></td>
    <td align="center"><b>League</b></td>
    <td align="center"><b>Scores</b></td>
    <td align="center"><b>My Team</b></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart LR
    U([Browser]) --> W["fantasy-analyzer-web<br/>React + Vite on Vercel"]
    W -- "HTTPS /api, Bearer token" --> A["fantasy-analyzer-api<br/>FastAPI on Render"]
    A -- "read-only" --> E[(ESPN Fantasy API)]
    A --> D[(Postgres on Neon)]
```

```text
src/
├── api/          Typed client and OpenAPI-generated types (schema.d.ts)
├── components/   One component per screen and widget (TradePark, TradeFor, Scores, News, ...)
├── lib/          Pure helpers: formatting, credentials, ESPN URL parsing, feed and news logic
└── test/         Vitest setup and shared fixtures
```

- **Data fetching:** [TanStack Query](https://tanstack.com/query) for caching, retries and background refresh.
- **Types end to end:** request and response types are generated from the backend's OpenAPI schema, so an API change breaks the build instead of the app.
- **Testing:** Vitest and Testing Library, run in CI with lint and a full type-checked build on every pull request.

## Getting started

**Prerequisites:** Node.js 22 and a running backend (see the [API README](https://github.com/MCantuncer/fantasy-analyzer-api#getting-started); it listens on port 8000).

```sh
npm install
npm run dev
```

Open http://localhost:5173. In development, `/api` is proxied to `http://localhost:8000`.

To point a build at a deployed backend:

```sh
VITE_API_URL=https://your-api.example.com npm run build
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm test` | Run unit and component tests (Vitest) |
| `npm run lint` | Lint with ESLint |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Serve the production build locally |
| `npm run gen:api` | Regenerate API types from `src/api/openapi.json` |

## API types

`src/api/schema.d.ts` is generated from the backend's OpenAPI schema. After the API changes, copy its `openapi.json` to `src/api/openapi.json` and run:

```sh
npm run gen:api
```

## Private leagues and security

When ESPN says a league is private, the app asks for the user's `espn_s2` and `SWID` cookies and explains where to find them.

- They are kept in `sessionStorage` (gone when the tab closes), or in `localStorage` only if the user ticks "Remember on this device". "Forget ESPN cookies" clears both.
- They are sent to the backend in request headers, never in the URL. Shareable links contain only the league and team IDs.
- Production builds ship a strict Content Security Policy with no third-party scripts, to limit the risk of the cookies being read by injected code.

## Deployment

Deployed on [Vercel](https://vercel.com) at **https://fantasy-analyzer-web.vercel.app**.

1. Add New > Project, and import this repository.
2. Set the environment variable `VITE_API_URL` to the API's public URL (for example `https://fantasy-analyzer-api.onrender.com`).
3. Vercel rebuilds on every push to `main`.

`vercel.json` adds security headers; the Content Security Policy is built into the page and only allows calls to `VITE_API_URL`.
