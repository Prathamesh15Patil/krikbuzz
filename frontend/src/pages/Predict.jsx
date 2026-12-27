import PredictionHistory from "../components/predict/PredictionHistory.jsx";
import PredictPanel from "../components/predict/PredictPanel.jsx";
import MatchGate from "../components/shared/MatchGate.jsx";
import PageTitle from "../components/shared/PageTitle.jsx";
import { useApp } from "../services/appContext.js";
import { shortName } from "../services/cricket.js";

function LiveScoreLine() {
  const { match } = useApp().live;
  const score = match.score[`innings${match.currentInnings}`];

  return (
    <p className="flex justify-between gap-2 text-sm font-semibold tabular-nums">
      <span>{match.teams.map(shortName).join(" vs ")}</span>
      <span>
        {shortName(score.battingTeam ?? "")} {score.runs}/{score.wickets} (
        {score.overs})
      </span>
    </p>
  );
}

function Predict() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle>Predict</PageTitle>
      <MatchGate>
        <LiveScoreLine />
        <PredictPanel />
        <PredictionHistory />
      </MatchGate>
    </div>
  );
}

export default Predict;
