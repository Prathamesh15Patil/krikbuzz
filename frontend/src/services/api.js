// Set VITE_API_URL when the backend is on another origin
export const API_URL = import.meta.env.VITE_API_URL ?? "";

const request = async (path, { body, token } = {}) => {
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection. Check your network and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message ?? "Something went wrong. Try again.");
    error.status = response.status;
    throw error;
  }
  return data;
};

const match = "/matches/demo";

export const api = {
  signup: (body) => request("/auth/signup", { body }),
  login: (body) => request("/auth/login", { body }),
  balls: (since) => request(`${match}/balls?since=${since}`),
  leaderboard: () => request(`${match}/leaderboard`),
  predict: (body, token) => request(`${match}/predictions`, { body, token }),
  chat: (text, token) => request(`${match}/chat`, { body: { text }, token }),
  ask: (question, token) =>
    request(`${match}/ask`, { body: { question }, token }),
  simulate: (action, token) =>
    request(`${match}/simulate`, { body: { action }, token }),
};
