import { shortName } from "../../services/cricket.js";

function InningsSummary({ summary }) {
  return (
    <details open className="card">
      <summary className="min-h-11 cursor-pointer font-bold">
        {shortName(summary.battingTeam)} {summary.score}: innings summary
        <span className="ml-2 rounded border border-ai/40 px-1 text-[11px] font-bold text-ai">
          AI
        </span>
      </summary>
      <p className="text-sm">{summary.summary}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
        {summary.highlights.map((highlight) => (
          <li key={highlight}>{highlight}</li>
        ))}
      </ul>
    </details>
  );
}

export default InningsSummary;
