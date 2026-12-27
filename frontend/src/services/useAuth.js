import { useState } from "react";

const KEY = "krikbuzz.session";

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};

export const useAuth = () => {
  const [session, setSession] = useState(read);

  const signIn = (next) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    setSession(next);
  };
  const signOut = () => {
    localStorage.removeItem(KEY);
    setSession(null);
  };

  return {
    user: session?.user ?? null,
    token: session?.token ?? null,
    signIn,
    signOut,
  };
};
