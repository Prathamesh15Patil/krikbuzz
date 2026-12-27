import { useApp } from "../../services/appContext.js";
import { ErrorState, Loading } from "./States.jsx";

// Shows its children once the match has arrived
function MatchGate({ children }) {
  const { live } = useApp();

  if (live.match) return children;
  return live.failures >= 3 ? <ErrorState /> : <Loading />;
}

export default MatchGate;
