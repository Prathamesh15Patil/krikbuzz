import { useApp } from "../../services/appContext.js";
import { predictionResult } from "../../services/cricket.js";

function Badge({ result }) {
  const [text, tone] = !result
    ? ["Pending", "bg-amber-400/15 text-amber-300"]
    : result.points
      ? [`+${result.points} pts`, "bg-run/15 text-run"]
      : ["Missed", "bg-wicket/15 text-wicket"];

  return (
    <span className={`w-20 rounded-full py-1 text-center text-xs font-bold ${tone}`}>
      {text}
    </span>
  );
}

function PredictionHistory() {
  const { live, predictions } = useApp();
  if (!predictions.picks.length) return null;

  return (
    <section className="card">
      <h2 className="mb-1 font-bold">Your predictions</h2>
      <ul>
        {predictions.picks.toReversed().map((pick) => {
          const result = predictionResult(pick, live.balls, live.match);

          return (
            <li
              key={`${pick.innings}:${pick.over}`}
              className="flex items-center justify-between gap-2 border-b border-line py-3 text-sm last:border-0"
            >
              <span className="text-muted">
                Inn {pick.innings}, over {pick.over}
              </span>
              <span className="font-bold">
                {pick.bucket}
                {result && (
                  <span className="font-normal text-muted">
                    {" "}
                    (made {result.runs})
                  </span>
                )}
              </span>
              <Badge result={result} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default PredictionHistory;
