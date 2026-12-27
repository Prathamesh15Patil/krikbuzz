import LeaderboardTable from "../components/leaderboard/LeaderboardTable.jsx";
import Podium from "../components/leaderboard/Podium.jsx";
import MatchGate from "../components/shared/MatchGate.jsx";
import PageTitle from "../components/shared/PageTitle.jsx";
import { EmptyState, Loading } from "../components/shared/States.jsx";
import { useApp } from "../services/appContext.js";

function Standings() {
  const { auth, live } = useApp();
  const rows = live.leaderboard;

  if (!rows) return <Loading />;
  if (!rows.length) {
    return (
      <div className="card">
        <EmptyState icon="rank" title="No points yet">
          Predict an over to get on the board.
        </EmptyState>
      </div>
    );
  }

  return (
    <>
      <Podium rows={rows} />
      <div className="card">
        <LeaderboardTable rows={rows} userId={auth.user?._id} />
      </div>
    </>
  );
}

function Leaderboard() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle>The leaderboard</PageTitle>
      <p className="text-sm text-muted">Points for this match, updated after every over.</p>
      <MatchGate>
        <Standings />
      </MatchGate>
    </div>
  );
}

export default Leaderboard;
