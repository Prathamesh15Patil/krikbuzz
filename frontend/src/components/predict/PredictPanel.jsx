import { useState } from "react";

import { api } from "../../services/api.js";
import { useApp } from "../../services/appContext.js";
import { BUCKETS, isRoundOpen } from "../../services/cricket.js";
import Icon from "../shared/Icon.jsx";
import LoginPrompt from "../shared/LoginPrompt.jsx";

// What is happening now, next to the over being predicted
const nowPlaying = (round, last) => {
  if (!last || last.innings !== round.innings) {
    return "The innings has not started yet.";
  }
  const left = 6 - (last.ballInOver - (last.isLegalDelivery ? 0 : 1));
  return left
    ? `Over ${last.over} is being played, ${left} ball${left === 1 ? "" : "s"} left.`
    : `Over ${last.over} has finished.`;
};

function PredictPanel() {
  const { auth, live, predictions } = useApp();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(null);
  const { round, balls } = live;
  const open = isRoundOpen(round, balls);
  const saved =
    round &&
    predictions.picks.find(
      (pick) => pick.innings === round.innings && pick.over === round.over,
    );
  const selected = saved?.bucket ?? sending;

  // One tap submits: an over is too short for a second step
  const submit = async (bucket) => {
    const pick = { innings: round.innings, over: round.over, bucket };
    setSending(bucket);
    setError("");
    try {
      await api.predict(pick, auth.token);
      predictions.remember({ ...pick, cycleId: live.cycleId });
    } catch (failure) {
      if (failure.status === 401) auth.signOut();
      setError(failure.message);
    }
    setSending(null);
  };

  return (
    <section className="card" aria-label="Predict the next over">
      {open ? (
        <>
          <p className="text-center text-sm text-muted">
            {nowPlaying(round, balls.at(-1))}
          </p>
          <h2 className="mt-1 text-center text-lg font-bold">
            Next: runs in over {round.over}
          </h2>
          <p className="text-center text-sm text-muted">
            Balls {round.over - 1}.1 to {round.over - 1}.6,{" "}
            {round.innings === 1 ? "1st" : "2nd"} innings
          </p>
          <div role="group" aria-label="Runs" className="my-4 grid grid-cols-3 gap-2">
            {BUCKETS.map((bucket) => (
              <button
                key={bucket}
                type="button"
                aria-pressed={selected === bucket}
                disabled={!auth.user || Boolean(saved || sending)}
                onClick={() => submit(bucket)}
                className="min-h-20 rounded-xl border border-line bg-raised font-display text-3xl font-extrabold aria-pressed:border-lime aria-pressed:bg-lime aria-pressed:text-ink"
              >
                {bucket}
              </button>
            ))}
          </div>
          {auth.user ? (
            <p role="status" className="text-center text-sm font-semibold">
              {saved ? (
                <span className="text-lime">
                  Locked in: {saved.bucket} runs
                </span>
              ) : sending ? (
                "Saving"
              ) : (
                "Tap a range to submit. It cannot be changed."
              )}
            </p>
          ) : (
            <LoginPrompt action="predict" />
          )}
          <p className="mt-3 text-center text-xs text-muted">
            Right range 10 points, next range 3 points.
          </p>
        </>
      ) : (
        <div className="py-4 text-center">
          <Icon name="clock" className="mx-auto mb-2 size-8 text-muted" />
          <p className="font-semibold">Predictions are closed</p>
          <p className="text-sm text-muted">
            The next over opens as soon as a new one begins.
          </p>
        </div>
      )}
      <p role="alert" className="mt-2 text-center text-sm text-wicket empty:hidden">
        {error}
      </p>
    </section>
  );
}

export default PredictPanel;
