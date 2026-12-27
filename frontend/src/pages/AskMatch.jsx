import AskPanel from "../components/ask/AskPanel.jsx";
import Icon from "../components/shared/Icon.jsx";
import PageTitle from "../components/shared/PageTitle.jsx";

function AskMatch() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="rounded-3xl bg-[radial-gradient(ellipse_at_50%_0%,rgba(183,156,255,0.3),transparent_70%)] py-6 text-center">
        <span className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full border border-ai/50 bg-surface">
          <Icon name="ask" className="size-8 text-ai" />
        </span>
        <PageTitle>Ask the match</PageTitle>
        <p className="mt-1 text-sm text-muted">
          Answers come only from this match's data.
        </p>
      </div>
      <AskPanel />
    </div>
  );
}

export default AskMatch;
