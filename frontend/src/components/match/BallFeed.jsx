import { useState } from "react";

import { ballMark, oversOf, overLabel } from "../../services/cricket.js";
import { EmptyState } from "../shared/States.jsx";
import BallChip from "./BallChip.jsx";

const PAGE = 30;

const headline = (ball) => {
  if (ball.wickets.length) return "WICKET! ";
  if (ball.runs.batter === 6) return "SIX! ";
  if (ball.runs.batter === 4) return "FOUR! ";
  return "";
};

function BallFeed({ balls, limit }) {
  const [shown, setShown] = useState(limit ?? PAGE);
  const overs = new Map(oversOf(balls).map((over) => [over.key, over]));
  const visible = balls.slice(-shown).reverse();

  if (!balls.length) {
    return (
      <EmptyState title="The match is about to start">
        Balls will appear here as they are bowled.
      </EmptyState>
    );
  }

  return (
    <>
      {!balls.at(-1).commentary && (
        <p className="text-xs text-muted">
          AI commentary for this over arrives when it ends.
        </p>
      )}
      <ol aria-label="Ball by ball, latest first">
        {visible.map((ball, index) => {
          const over = overs.get(`${ball.innings}:${ball.over}`);
          const isOverEnd =
            over.legal === 6 && visible[index - 1]?.over !== ball.over;

          return (
            <li key={ball.seq} className="animate-enter">
              {isOverEnd && (
                <p className="my-2 rounded-lg bg-raised px-3 py-1.5 text-xs font-semibold text-muted">
                  End of over {ball.over}: {over.runs} runs
                  {over.wickets > 0 && `, ${over.wickets} wicket(s)`}
                </p>
              )}
              <div className="flex items-start gap-3 border-b border-line py-3">
                <span className="w-9 pt-2 text-sm text-muted tabular-nums">
                  {overLabel(ball)}
                </span>
                <BallChip ball={ball} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">
                    {ball.bowler} to {ball.batter}
                  </p>
                  <p className="text-muted">
                    <strong className="text-white">{headline(ball)}</strong>
                    {ball.commentary ?? `${ballMark(ball).label}.`}
                    {ball.commentarySource === "ai" && (
                      <span className="ml-1.5 rounded border border-ai/40 px-1 text-[11px] font-bold text-ai">
                        AI
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {!limit && balls.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className="mt-3 min-h-11 w-full rounded-xl border border-line text-sm font-semibold"
        >
          Show earlier balls
        </button>
      )}
    </>
  );
}

export default BallFeed;
