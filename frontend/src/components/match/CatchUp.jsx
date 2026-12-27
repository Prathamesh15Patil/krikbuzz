import { useEffect, useRef } from "react";

import { useApp } from "../../services/appContext.js";
import BallFeed from "./BallFeed.jsx";

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The balls bowled while the fan was offline, in the order they happened
function CatchUp() {
  const { balls, catchUp, goLive } = useApp().live;
  const box = useRef(null);
  const missed = balls.filter((ball) => ball.seq > catchUp.after);
  const runs = missed.reduce((sum, ball) => sum + ball.runs.total, 0);
  const wickets = missed.reduce((sum, ball) => sum + ball.wickets.length, 0);

  useEffect(() => {
    box.current.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div ref={box}>
      <div className="sticky top-0 z-10 -mx-4 -mt-4 flex items-center justify-between gap-3 rounded-t-2xl border-b border-lime/40 bg-raised px-4 py-3">
        <p className="text-sm" role="status">
          <strong>You missed {count(missed.length, "ball")}</strong>
          <span className="block text-muted">
            {count(runs, "run")}, {count(wickets, "wicket")}
          </span>
        </p>
        <button
          type="button"
          onClick={() => {
            goLive();
            window.scrollTo(0, 0);
          }}
          className="min-h-11 shrink-0 rounded-xl bg-lime px-4 font-bold text-ink"
        >
          Go live
        </button>
      </div>
      <BallFeed balls={missed} oldestFirst />
    </div>
  );
}

export default CatchUp;
