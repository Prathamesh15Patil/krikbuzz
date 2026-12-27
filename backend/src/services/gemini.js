// Minimal Gemini call that returns parsed JSON
const DEFAULT_MODEL = "gemini-flash-lite-latest";

export const generateJson = async ({
  apiKey,
  instruction,
  input,
  schema,
  timeoutMs,
}) => {
  if (!apiKey) throw new Error("Gemini API key is not configured");

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );

  if (!res.ok) {
    const error = new Error(`Gemini request failed with ${res.status}`);
    error.status = res.status;
    throw error;
  }

  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts[0].text);
};
