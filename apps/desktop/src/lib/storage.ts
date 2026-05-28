const CONFIG_KEY = "veyra.emby.config";
const SESSION_KEY = "veyra.emby.session";

export function readStorage<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeStorage<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export const storageKeys = {
  config: CONFIG_KEY,
  session: SESSION_KEY,
};
