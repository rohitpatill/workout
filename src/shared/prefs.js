// Settings that belong to this device rather than to the account (sound, keeping the
// screen on). Kept apart from the logs so they are never synced or exported.
const KEY = 'gym.prefs';
const DEFAULTS = { sound: true, awake: true };

function read() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const pref = (name) => read()[name];
export function setPref(name, value) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [name]: value }));
  } catch {
    /* storage unavailable: the setting lasts for this visit only */
  }
}
