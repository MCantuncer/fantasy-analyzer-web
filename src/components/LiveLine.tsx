import { useQuery } from "@tanstack/react-query";
import { CaretDown } from "@phosphor-icons/react";
import { useId, useState, type CSSProperties } from "react";
import { fetchLiveLines } from "../api/client";
import type { Game } from "../api/client";
import type { Credentials } from "../lib/credentials";
import {
  foulTag,
  gameCell,
  honesty,
  rowSentence,
  scaleOf,
  sideRows,
  vsLine,
} from "../lib/liveline";
import { teamLight } from "../lib/nbaTeams";
import { useFeature } from "../lib/pro";
import { PlayerLink } from "./PlayerCard";
import { PlayerHead, TeamLogo } from "./PlayerHead";
import { ProLock } from "./Pro";
import { LiveQuarters } from "./LiveQuarters";
import "./LiveLine.css";

/**
 * Live line under the box score of a game in progress (Can 2026-11-23): where each player of the clubs on show
 * ends tonight, from his line at tip-off, his night so far and the score. One track a player, all on the same
 * scale: what he has (solid), what is still to come (soft), his line at tip-off (a tick). Pro. Prefix lvl-.
 * It starts folded to one line, where each club ends tonight (Can 2026-12-01: "too many scrolls for something
 * I didn't ask"); a tap opens the quarters and the players.
 */
export function LiveLine({
  game,
  teams,
  day,
  leagueId,
  season,
  creds,
}: {
  game: Game;
  /** The clubs whose players are listed: both where the box shows both, the picked one on a phone. */
  teams: Game["away"][];
  day: number | null;
  leagueId: number;
  season: number;
  creds: Credentials | null;
}) {
  const pro = useFeature("pregame");
  const [open, setOpen] = useState(false);
  const body = useId();
  const q = useQuery({
    queryKey: ["live-lines", leagueId, season, game.id, creds?.swid ?? null],
    queryFn: () => fetchLiveLines(leagueId, season, game.id, day, creds),
    enabled: pro && game.status === "live",
    staleTime: 50_000,
    refetchInterval: 60_000,
  });
  if (game.status !== "live") return null;
  if (!pro)
    return (
      <div className="lvl lvl-locked">
        <ProLock words="Where each player's night ends" />
      </div>
    );
  const data = q.data;
  if (!data || data.status !== "live" || data.elapsed == null) return null;
  const sides = teams
    .map((team) => ({ team, rows: sideRows(data, team.pro_team_id) }))
    .filter((x) => x.rows.length > 0);
  const rows = sides.flatMap((x) => x.rows);
  if (!rows.length && !data.quarters) return null;
  // One scale for every club on show, so a track on one reads against a track on the other.
  const max = scaleOf(rows);
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  // Folded, the line is where each club ends tonight, away then home, as a scoreboard.
  const quarters = data.quarters;
  const ends = quarters
    ? [
        {
          team: game.away,
          ends: gameCell(quarters.away, quarters.period).ends,
        },
        {
          team: game.home,
          ends: gameCell(quarters.home, quarters.period).ends,
        },
      ]
    : null;
  return (
    <section
      className="lvl"
      aria-label="Live line"
      data-open={open ? "" : undefined}
    >
      <header className="lvl-head">
        <h3>
          <button
            type="button"
            className="lvl-fold"
            aria-expanded={open}
            aria-controls={open ? body : undefined}
            onClick={() => setOpen((o) => !o)}
          >
            <CaretDown className="lvl-caret" weight="bold" aria-hidden="true" />
            <span className="lvl-title">Live line</span>
            {!open && ends && (
              <span className="lvl-ends num" aria-hidden="true">
                <span className="lvl-ends-k">Ends</span>
                <span className="lvl-board">
                  {ends.map((e, i) => (
                    <span
                      key={e.team.pro_team_id}
                      className={`lvl-end-side${e.ends < ends[1 - i].ends ? " trail" : ""}`}
                    >
                      {i === 0 && (
                        <TeamLogo abbrev={e.team.abbrev} size={20} fallback />
                      )}
                      <b>{e.ends}</b>
                      {i === 1 && (
                        <TeamLogo abbrev={e.team.abbrev} size={20} fallback />
                      )}
                    </span>
                  ))}
                </span>
              </span>
            )}
          </button>
        </h3>
        {!open && ends && (
          <span className="sr-only">
            Ends about{" "}
            {ends.map((e) => `${e.team.abbrev} ${e.ends}`).join(", ")}
          </span>
        )}
        {open && (
          <p className="lvl-sub">
            Where the quarters and each player end tonight
            {data.clock ? <>, as of {data.clock}</> : null}
          </p>
        )}
      </header>
      {open && (
        <div id={body}>
          {data.quarters && (
            <>
              <LiveQuarters game={game} quarters={data.quarters} />
              <p className="lvl-note lvl-qnote small muted">
                Played quarters are real; the rest is our number, moved by the
                score. A team ahead of the margin we called gives back about
                6.5% of the extra each quarter left; a team in the bonus scores
                about 0.1 more a minute left in the quarter. Half of quarters
                land within 4 points of our number.
              </p>
            </>
          )}
          {rows.length > 0 && (
            <>
              <div className="lvl-cols" aria-hidden="true">
                <span />
                <span />
                <span>Now</span>
                <span>Ends</span>
                <span className="lvl-ln">Line</span>
                <span>vs Line</span>
              </div>
              {sides.map(({ team, rows }) => (
                <div
                  key={team.pro_team_id}
                  className="lvl-side"
                  style={
                    {
                      "--tl": teamLight(team.abbrev) ?? "var(--accent)",
                    } as CSSProperties
                  }
                >
                  {sides.length > 1 && (
                    <h4 className="lvl-team">{team.name}</h4>
                  )}
                  <ol className="lvl-rows" aria-label={team.name}>
                    {rows.map((r) => {
                      const v = vsLine(r);
                      const pf = foulTag(r.fouls, data.elapsed ?? 0);
                      return (
                        <li key={r.player_id} className="lvl-row">
                          <span className="lvl-name">
                            <PlayerLink
                              player={{ id: r.player_id, name: r.name }}
                              decorative
                            >
                              <PlayerHead
                                player={{ id: r.player_id, name: r.name }}
                                size={22}
                                team={team.abbrev}
                              />
                            </PlayerLink>
                            <span className="lvl-who">
                              <PlayerLink
                                player={{ id: r.player_id, name: r.name }}
                              />
                            </span>
                            {pf && (
                              <span
                                className={`lvl-pf lvl-pf-${pf.level}`}
                                aria-hidden="true"
                              >
                                {pf.text}
                              </span>
                            )}
                            <span className="sr-only">
                              : {rowSentence(r, data.elapsed ?? 0)}
                            </span>
                          </span>
                          <span className="lvl-track" aria-hidden="true">
                            <span
                              className="lvl-rest"
                              style={{ width: pct(r.final) }}
                            />
                            <span
                              className="lvl-now"
                              style={{ width: pct(r.pts) }}
                            />
                            <span
                              className="lvl-tick"
                              style={{ left: pct(r.line_pts) }}
                            />
                          </span>
                          <span className="lvl-n num" aria-hidden="true">
                            {r.pts}
                          </span>
                          <span
                            className="lvl-n lvl-end num"
                            aria-hidden="true"
                          >
                            {Math.round(r.final)}
                          </span>
                          <span className="lvl-n lvl-ln num" aria-hidden="true">
                            {Math.round(r.line_pts)}
                          </span>
                          <span
                            className={`lvl-n lvl-vs num ${v.dir}`}
                            aria-hidden="true"
                          >
                            {v.text}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
              <p className="lvl-note small muted">
                From his line at tip-off, his night so far and the score. A
                quiet start isn't made up later; a big lead or deficit costs
                starters minutes, and so do foul trouble and 5 fouls.{" "}
                {honesty(data)}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
