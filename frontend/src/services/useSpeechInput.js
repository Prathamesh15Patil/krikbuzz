import { useEffect, useRef, useState } from "react";

// Built into the browser; missing in some, such as Firefox
const Recognition =
  window.SpeechRecognition ?? window.webkitSpeechRecognition;

const PROBLEMS = {
  "not-allowed": "Microphone access is blocked. You can still type.",
  "no-speech": "Did not hear anything. Try again.",
  "audio-capture": "No microphone found. You can still type.",
  network: "Voice input needs a connection. You can still type.",
};

// Listens for one sentence and hands the text to onText
export const useSpeechInput = (onText) => {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const current = useRef(null);

  // Stop the microphone when the screen is left
  useEffect(() => () => current.current?.abort(), []);

  const toggle = () => {
    if (listening) {
      current.current.stop();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.onresult = (event) => onText(event.results[0][0].transcript);
    recognition.onerror = (event) =>
      setError(PROBLEMS[event.error] ?? "Voice input failed. You can type.");
    recognition.onend = () => setListening(false);
    current.current = recognition;
    setError("");
    setListening(true);
    recognition.start();
  };

  return { supported: Boolean(Recognition), listening, error, toggle };
};
