import { useEffect, useRef } from "react";

import BottomNav from "./components/shared/BottomNav.jsx";
import Header from "./components/shared/Header.jsx";
import AskMatch from "./pages/AskMatch.jsx";
import ChatRoom from "./pages/ChatRoom.jsx";
import Home from "./pages/Home.jsx";
import Leaderboard from "./pages/Leaderboard.jsx";
import Login from "./pages/Login.jsx";
import MatchCentre from "./pages/MatchCentre.jsx";
import Predict from "./pages/Predict.jsx";
import { AppContext } from "./services/appContext.js";
import { useAuth } from "./services/useAuth.js";
import { useHashRoute } from "./services/useHashRoute.js";
import { useLiveMatch } from "./services/useLiveMatch.js";
import { usePredictions } from "./services/usePredictions.js";

const PAGES = {
  "": Home,
  match: MatchCentre,
  chat: ChatRoom,
  predict: Predict,
  leaderboard: Leaderboard,
  ask: AskMatch,
  login: Login,
};

// Read out to screen readers as it happens
const announcement = (ball) => {
  if (!ball) return "";
  if (ball.wickets.length) return `Wicket. ${ball.wickets[0].playerOut} is out.`;
  if (ball.runs.batter === 6) return `Six by ${ball.batter}.`;
  if (ball.runs.batter === 4) return `Four by ${ball.batter}.`;
  return "";
};

function App() {
  const requested = useHashRoute();
  const route = requested in PAGES ? requested : "";
  const Page = PAGES[route];
  const tab = route === "chat" ? "match" : route;
  const auth = useAuth();
  const live = useLiveMatch();
  const predictions = usePredictions(auth.user, live.cycleId);
  const main = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    main.current.focus({ preventScroll: true });
  }, [route]);

  return (
    <AppContext value={{ auth, live, predictions }}>
      <button
        type="button"
        onClick={() => main.current.focus()}
        className="sr-only rounded-lg bg-lime px-4 py-2 font-bold text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </button>
      <Header active={tab} />
      {live.status === "reconnecting" && (
        <p
          role="alert"
          className="mx-4 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-sm text-amber-200"
        >
          Connection lost. Reconnecting; missed balls will be filled in.
        </p>
      )}
      <main
        ref={main}
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 pt-3 pb-28 outline-none lg:pb-8"
      >
        <Page />
      </main>
      <p className="sr-only" aria-live="polite">
        {announcement(live.balls.at(-1))}
      </p>
      <BottomNav active={tab} />
    </AppContext>
  );
}

export default App;
