import { oversOf } from "../../services/cricket.js";
import { EmptyState } from "../shared/States.jsx";

function MatchStats({ balls, innings }) {
  const played = balls.filter((ball) => ball.innings === innings);
  if (!played.length) {
    return (
      <EmptyState title="No stats yet">
        They appear with the first ball.
      </EmptyState>
    );
  }

  const overs = oversOf(played);
  const most = Math.max(...overs.map((over) => over.runs), 1);
  const count = (test) => played.filter(test).length;
  const totals = [
    ["Fours", count((ball) => ball.runs.batter === 4)],
    ["Sixes", count((ball) => ball.runs.batter === 6)],
    ["Dot balls", count((ball) => ball.runs.total === 0)],
    ["Extras", played.reduce((sum, ball) => sum + ball.runs.extras, 0)],
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        {totals.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-raised p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-display text-3xl font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-4 mb-2 font-semibold">Runs per over</h2>
      <ul className="space-y-1.5">
        {overs.map((over) => (
          <li key={over.key} className="flex items-center gap-2 text-xs">
            <span className="w-12 text-muted">Over {over.over}</span>
            <span className="h-3 flex-1 rounded-full bg-raised">
              <span
                className="block h-full rounded-full bg-lime"
                style={{ width: `${(over.runs / most) * 100}%` }}
              />
            </span>
            <span className="w-14 text-right tabular-nums">
              {over.runs}
              {over.wickets > 0 && (
                <span className="text-wicket"> {over.wickets}W</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default MatchStats;
