import { useState } from "react";

import { api } from "../../services/api.js";
import { useApp } from "../../services/appContext.js";

function AdminControls() {
  const { auth, live } = useApp();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const paused = live.simulator?.paused ?? false;

  if (auth.user?.role !== "admin") return null;

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      await api.simulate(paused ? "resume" : "pause", auth.token);
    } catch (failure) {
      if (failure.status === 401) auth.signOut();
      setError(failure.message);
    }
    setBusy(false);
  };

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
      <p>
        <strong>Admin</strong>{" "}
        <span className="text-muted">
          {paused
            ? "Paused. Resumes by itself within 60s."
            : "Simulator running"}
        </span>
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="min-h-11 rounded-xl border border-lime px-4 font-bold text-lime disabled:opacity-45"
      >
        {paused ? "Resume" : "Pause"}
      </button>
      {error && (
        <p className="w-full text-wicket" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default AdminControls;
