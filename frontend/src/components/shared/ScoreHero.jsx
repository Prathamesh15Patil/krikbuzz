import { useApp } from "../../services/appContext.js";
import { shortName } from "../../services/cricket.js";
import TeamBadge from "./TeamBadge.jsx";

const ballsLeft = (innings) => 120 - innings.legalBalls;

function ScoreHero({ children }) {
  const { match } = useApp().live;
  const { currentInnings, score, status } = match;
  const innings = score[`innings${currentInnings}`];
  const first = score.innings1;
  const batting = innings.battingTeam ?? match.teams[0];
  const bowling = match.teams.find((team) => team !== batting);
  const target = first.runs + 1;

  return (
    <section
      aria-label="Scoreboard"
      className="relative overflow-hidden rounded-3xl border border-line bg-surface bg-[radial-gradient(circle_at_50%_-20%,rgba(212,255,31,0.22),transparent_65%)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-muted">{match.venue}</p>
        <span className="rounded-full bg-lime px-2.5 py-0.5 text-xs font-bold text-ink uppercase">
          {status}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <TeamBadge team={batting} />
        <div className="text-center tabular-nums">
          <p className="font-display text-6xl leading-none font-extrabold">
            {innings.runs}/{innings.wickets}
          </p>
          <p className="text-sm text-muted">{innings.overs} overs</p>
        </div>
        <TeamBadge team={bowling} />
      </div>

      <p className="mt-3 text-center text-sm text-muted tabular-nums">
        CRR {innings.runRate.toFixed(2)}
        <span className="mx-2 text-line">|</span>
        {currentInnings === 1 ? "1st innings" : "2nd innings"}
      </p>
      {currentInnings === 2 && (
        <p className="mt-1 text-center text-sm font-semibold tabular-nums">
          {innings.runs >= target
            ? `${shortName(batting)} reached the target of ${target}`
            : `${shortName(batting)} need ${target - innings.runs} from ${ballsLeft(innings)} balls`}
        </p>
      )}
      {children}
    </section>
  );
}

export default ScoreHero;
