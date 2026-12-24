import { describe, it, expect, beforeEach } from "vitest";
import {
  CHRISTMAS_FEATURE_ACTIVE,
  dismissChristmasPrompt,
  setChristmasSnowPreference,
} from "@/components/shared/christmas-animation";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("Christmas Animation Preference Persistence", () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    const listeners = new Map<string, Array<() => void>>();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage,
      addEventListener: (event: string, fn: () => void) => {
        listeners.set(event, [...(listeners.get(event) || []), fn]);
      },
      removeEventListener: () => {},
      dispatchEvent: (ev: { type: string }) => {
        for (const fn of listeners.get(ev.type) || []) fn();
        return true;
      },
    };
  });

  it("exposes single developer toggle and persists on/off choices until user re-enables", () => {
    expect(CHRISTMAS_FEATURE_ACTIVE).toBe(true);

    // User clicks Turn Off -> persists 'off' and dismisses prompt
    setChristmasSnowPreference(false, true);
    expect(window.localStorage.getItem("newgen_christmas_snow_v1")).toBe("off");
    expect(window.localStorage.getItem("newgen_christmas_prompt_dismissed_v1")).toBe("1");

    // Dismissing alone only updates prompt flag without re-enabling snow
    dismissChristmasPrompt();
    expect(window.localStorage.getItem("newgen_christmas_snow_v1")).toBe("off");

    // Re-enabling from Settings restores 'on'
    setChristmasSnowPreference(true, true);
    expect(window.localStorage.getItem("newgen_christmas_snow_v1")).toBe("on");
  });
});
