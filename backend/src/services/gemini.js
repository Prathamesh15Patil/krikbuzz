// Minimal Gemini call that returns parsed JSON
const DEFAULT_MODEL = "gemini-flash-lite-latest";
// Has its own quota, so it takes over when the first model is used up or busy
const FALLBACK_MODEL = "gemini-3.1-flash-lite";

export const generateJson = async ({
  apiKey,
  instruction,
  input,
  schema,
  timeoutMs,
}) => {
  if (!apiKey) throw new Error("Gemini API key is not configured");

  const request = (model) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instruction }] },
          contents: [
            { role: "user", parts: [{ text: JSON.stringify(input) }] },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: schema,
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      },
    );

  let res = await request(process.env.GEMINI_MODEL || DEFAULT_MODEL);
  if (res.status === 429 || res.status === 503) {
    res = await request(FALLBACK_MODEL);
  }

  if (!res.ok) {
    const error = new Error(`Gemini request failed with ${res.status}`);
    error.status = res.status;
    throw error;
  }

  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts[0].text);
};
