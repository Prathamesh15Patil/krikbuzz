import { useState } from "react";

import LiveChat from "../components/chat/LiveChat.jsx";
import LeaderboardTable from "../components/leaderboard/LeaderboardTable.jsx";
import AdminControls from "../components/match/AdminControls.jsx";
import BallFeed from "../components/match/BallFeed.jsx";
import CatchUp from "../components/match/CatchUp.jsx";
import InningsSummary from "../components/match/InningsSummary.jsx";
import MatchStats from "../components/match/MatchStats.jsx";
import Scorecard from "../components/match/Scorecard.jsx";
import PredictPanel from "../components/predict/PredictPanel.jsx";
import MatchGate from "../components/shared/MatchGate.jsx";
import ScoreHero from "../components/shared/ScoreHero.jsx";
import Tabs from "../components/shared/Tabs.jsx";
import { useApp } from "../services/appContext.js";

function MatchView({ initialTab }) {
  const { auth, live } = useApp();
  const [tab, setTab] = useState(initialTab);
  const { balls, match, leaderboard } = live;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr_1fr]">
      <div className="min-w-0 space-y-4">
        <h1 className="sr-only">Match centre: {match.teams.join(" vs ")}</h1>
        <ScoreHero>
          <AdminControls />
        </ScoreHero>
        {live.summary && <InningsSummary summary={live.summary} />}
        <Tabs
          label="Match sections"
          tabs={["Live", "Chat", "Scorecard", "Stats"]}
          value={tab}
          onChange={setTab}
        />
        <div className="card">
          {tab === "Live" &&
            (live.catchUp ? <CatchUp /> : <BallFeed balls={balls} />)}
          {tab === "Chat" && (
            <>
              <BallFeed balls={balls} limit={3} />
              <LiveChat className="mt-4 lg:hidden" />
              <p className="mt-4 hidden text-sm text-muted lg:block">
                Live chat is open beside the feed.
              </p>
            </>
          )}
          {tab === "Scorecard" && <Scorecard balls={balls} match={match} />}
          {tab === "Stats" && (
            <MatchStats balls={balls} innings={match.currentInnings} />
          )}
        </div>
      </div>
      <LiveChat className="hidden lg:flex" />
      <div className="hidden space-y-4 lg:block">
        <PredictPanel />
        {leaderboard?.length > 0 && (
          <section className="card">
            <h2 className="font-bold">Leaderboard</h2>
            <LeaderboardTable
              // Top five, and your own row if it is lower
              rows={leaderboard.filter(
                (row) => row.rank <= 5 || row.userId === auth.user?._id,
              )}
              userId={auth.user?._id}
            />
          </section>
        )}
      </div>
    </div>
  );
}

function MatchCentre({ initialTab = "Live" }) {
  return (
    <MatchGate>
      <MatchView initialTab={initialTab} />
    </MatchGate>
  );
}

export default MatchCentre;
