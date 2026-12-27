import { useSyncExternalStore } from "react";

const key = "newgen:new-year-animation";
const eventName = "newgen:animation-change";
type Preference = "on" | "off" | null;
let memory: Preference = null;

function read(): Preference {
  try {
    const value = localStorage.getItem(key);
    return value === "on" || value === "off" ? value : memory;
  } catch {
    return memory;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(eventName, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(eventName, notify);
  };
}

export function useAnimationPreference() {
  // Do not paint the animation before the browser preference is known.
  return useSyncExternalStore(subscribe, read, () => undefined);
}

export function saveAnimationPreference(enabled: boolean) {
  memory = enabled ? "on" : "off";
  try {
    localStorage.setItem(key, memory);
  } catch {
    // Private browsing can disable persistent storage.
  }
  window.dispatchEvent(new Event(eventName));
}
