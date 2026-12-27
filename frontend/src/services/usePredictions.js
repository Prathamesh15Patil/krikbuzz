import { useState } from "react";

// The server has no list of a fan's own picks, so this device remembers them
const keyFor = (user) => `krikbuzz.picks.${user?._id}`;

const read = (user) => {
  try {
    return JSON.parse(localStorage.getItem(keyFor(user))) ?? [];
  } catch {
    return [];
  }
};

export const usePredictions = (user, cycleId) => {
  const [saved, setSaved] = useState({});
  const all = saved[user?._id] ?? read(user);

  const remember = (pick) => {
    const next = [...all.filter((item) => item.cycleId === cycleId), pick];
    localStorage.setItem(keyFor(user), JSON.stringify(next));
    setSaved((current) => ({ ...current, [user._id]: next }));
  };

  return {
    picks: user ? all.filter((item) => item.cycleId === cycleId) : [],
    remember,
  };
};
