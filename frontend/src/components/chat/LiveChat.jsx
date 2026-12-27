import { useEffect, useId, useRef, useState } from "react";

import { api } from "../../services/api.js";
import { useApp } from "../../services/appContext.js";
import Icon from "../shared/Icon.jsx";
import LoginPrompt from "../shared/LoginPrompt.jsx";

const AVATARS = ["bg-violet-600", "bg-emerald-600", "bg-amber-600", "bg-sky-600"];

const time = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

function LiveChat({ className = "" }) {
  const { auth, live } = useApp();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef(null);
  // The page holds a phone and a desktop copy, so ids must differ
  const id = useId();

  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight;
  }, [live.chat]);

  const send = async (event) => {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await api.chat(text.trim(), auth.token);
      setText("");
    } catch (failure) {
      if (failure.status === 401) auth.signOut();
      setError(failure.message);
    }
    setSending(false);
  };

  return (
    <section className={`card flex flex-col gap-3 ${className}`}>
      <h2 className="font-bold">Live chat</h2>
      <ul
        ref={list}
        role="log"
        aria-label="Fan messages"
        tabIndex={0}
        className="h-80 space-y-3 overflow-y-auto"
      >
        {!live.chat.length && (
          <li className="pt-10 text-center text-sm text-muted">
            No messages yet. Start the conversation.
          </li>
        )}
        {live.chat.map((message) => (
          <li key={message.id ?? message.key} className="flex gap-2.5">
            <span
              aria-hidden="true"
              className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase ${AVATARS[message.name.charCodeAt(0) % AVATARS.length]}`}
            >
              {message.name[0]}
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                {message.name}
                <span className="ml-2 text-xs font-normal text-muted">
                  {time(message.createdAt)}
                </span>
                {message.simulated && (
                  <span className="ml-2 text-[11px] font-normal text-muted">
                    Simulated
                  </span>
                )}
              </p>
              <p className="wrap-anywhere">{message.text}</p>
            </div>
          </li>
        ))}
      </ul>

      {auth.user ? (
        <form onSubmit={send} className="flex gap-2">
          <label htmlFor={`${id}text`} className="sr-only">
            Message
          </label>
          <input
            id={`${id}text`}
            name="message"
            className="field"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={300}
            placeholder="Type a message"
            autoComplete="off"
            aria-describedby={`${id}error`}
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send message"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-lime text-ink disabled:opacity-45"
          >
            <Icon name="send" />
          </button>
        </form>
      ) : (
        <LoginPrompt action="chat" />
      )}
      <p id={`${id}error`} role="alert" className="text-sm text-wicket empty:hidden">
        {error}
      </p>
    </section>
  );
}

export default LiveChat;
