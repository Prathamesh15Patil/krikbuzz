import { scorecard, shortName } from "../../services/cricket.js";
import { EmptyState } from "../shared/States.jsx";

function Table({ caption, head, rows }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-xs text-muted">
          {head.map((title, index) => (
            <th
              key={title}
              scope="col"
              className={`py-2 font-semibold ${index ? "w-9 text-right" : "text-left"}`}
            >
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, note, cells }) => (
          <tr key={key} className="border-t border-line">
            <th scope="row" className="py-2 text-left font-semibold">
              {key}
              {note && (
                <span className="block text-xs font-normal text-muted">
                  {note}
                </span>
              )}
            </th>
            {cells.map((cell, index) => (
              <td key={index} className="text-right">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Scorecard({ balls, match }) {
  if (!balls.length) {
    return (
      <EmptyState title="No scorecard yet">
        It fills up with the first ball.
      </EmptyState>
    );
  }

  return [2, 1]
    .filter((innings) => balls.some((ball) => ball.innings === innings))
    .map((innings) => {
      const card = scorecard(balls.filter((ball) => ball.innings === innings));
      const score = match.score[`innings${innings}`];

      return (
        <section key={innings} className="mb-4">
          <h2 className="flex justify-between font-display text-2xl font-extrabold">
            <span>{shortName(score.battingTeam ?? "")}</span>
            <span className="tabular-nums">
              {score.runs}/{score.wickets} ({score.overs})
            </span>
          </h2>
          <Table
            caption={`Batting, innings ${innings}`}
            head={["Batter", "R", "B", "4s", "6s"]}
            rows={card.batters.map((b) => ({
              key: b.name,
              note: b.out ?? "not out",
              cells: [b.runs, b.balls, b.fours, b.sixes],
            }))}
          />
          <Table
            caption={`Bowling, innings ${innings}`}
            head={["Bowler", "O", "R", "W"]}
            rows={card.bowlers.map((b) => ({
              key: b.name,
              cells: [
                `${Math.floor(b.legal / 6)}.${b.legal % 6}`,
                b.runs,
                b.wickets,
              ],
            }))}
          />
        </section>
      );
    });
}

export default Scorecard;
