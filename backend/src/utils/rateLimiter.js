// Allows each key `max` calls per window. In memory, so it covers one instance.
export const createRateLimiter = (max, windowMs) => {
  const recentByKey = new Map();

  return (key) => {
    const now = Date.now();
    const recent = (recentByKey.get(key) ?? []).filter(
      (time) => now - time < windowMs,
    );
    const limited = recent.length >= max;
    if (!limited) recent.push(now);
    recentByKey.set(key, recent);

    return limited;
  };
};
