import { useSyncExternalStore } from "react";

const subscribe = (notify) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

// "#/predict" becomes "predict". Keeps the back button and links working.
export const useHashRoute = () =>
  useSyncExternalStore(subscribe, () =>
    window.location.hash.replace(/^#\/?/, ""),
  );

export const goTo = (route) => {
  window.location.hash = `/${route}`;
};
