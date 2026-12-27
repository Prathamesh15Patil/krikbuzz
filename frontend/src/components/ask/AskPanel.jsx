import { useState } from "react";

import { api } from "../../services/api.js";
import { useApp } from "../../services/appContext.js";
import { useSpeechInput } from "../../services/useSpeechInput.js";
import Icon from "../shared/Icon.jsx";
import LoginPrompt from "../shared/LoginPrompt.jsx";

// Only questions the stored ball data can answer
const SUGGESTIONS = [
  "Who is the top scorer?",
  "Who has taken the most wickets?",
  "How many sixes have been hit?",
  "Give a quick match summary.",
];

function AskPanel() {
  const { auth } = useApp();
  const [question, setQuestion] = useState("");
  const [exchange, setExchange] = useState(null);
  const busy = exchange?.pending;

  const ask = async (text) => {
    if (!text.trim() || busy) return;
    setQuestion("");
    setExchange({ question: text, pending: true });
    try {
      const { answer } = await api.ask(text.trim(), auth.token);
      setExchange({ question: text, answer });
    } catch (failure) {
      if (failure.status === 401) auth.signOut();
      setExchange({ question: text, error: failure.message });
    }
  };
  const voice = useSpeechInput(ask);

  return (
    <div className="space-y-3">
      {!auth.user && <LoginPrompt action="ask about the match" />}
      {auth.user && (
        <ul className="space-y-2">
          {SUGGESTIONS.map((suggestion) => (
            <li key={suggestion}>
              <button
                type="button"
                disabled={busy}
                onClick={() => ask(suggestion)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 text-left text-sm font-medium disabled:opacity-45"
              >
                <Icon name="ask" className="size-4 text-ai" />
                {suggestion}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div aria-live="polite">
        {exchange && (
          <div className="card">
            <p className="text-sm text-muted">{exchange.question}</p>
            {exchange.pending && (
              <p className="mt-2 animate-pulse">Checking the scorecard...</p>
            )}
            {exchange.answer && <p className="mt-2">{exchange.answer}</p>}
            {exchange.error && (
              <p className="mt-2 text-wicket">{exchange.error}</p>
            )}
          </div>
        )}
      </div>

      {auth.user && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <label htmlFor="ask-text" className="sr-only">
            Your question about this match
          </label>
          <input
            id="ask-text"
            className="field"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={200}
            placeholder={voice.listening ? "Listening..." : "Ask about this match"}
            autoComplete="off"
          />
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              disabled={busy}
              aria-label="Ask by voice"
              aria-pressed={voice.listening}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-line disabled:opacity-45 aria-pressed:animate-pulse aria-pressed:border-wicket aria-pressed:text-wicket"
            >
              <Icon name="mic" />
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !question.trim()}
            aria-label="Ask"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-lime text-ink disabled:opacity-45"
          >
            <Icon name="send" />
          </button>
        </form>
      )}
      <p role="alert" className="text-sm text-wicket empty:hidden">
        {voice.error}
      </p>
    </div>
  );
}

export default AskPanel;
