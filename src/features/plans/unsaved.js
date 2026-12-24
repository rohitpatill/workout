// Plan edits that have not been saved yet, kept on the device so that leaving the editor or
// the phone closing the app does not lose them. The saved plan is only changed by Save.
const keyFor = (userId) => `forge.unsaved.${userId ?? 'local'}`;

function read(userId) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(userId)) ?? 'null') ?? {};
  } catch {
    return {};
  }
}
function write(userId, all) {
  try {
    if (Object.keys(all).length) localStorage.setItem(keyFor(userId), JSON.stringify(all));
    else localStorage.removeItem(keyFor(userId));
  } catch {
    /* storage unavailable */
  }
}

/** route is the editor's own address: 'new', 'edit/<id>' or 'copy/<id>'. */
export const unsavedFor = (userId, route) => read(userId)[route] ?? null;
/** [{ route, name }] for everything left unsaved. */
export const unsavedPlans = (userId) => Object.entries(read(userId)).map(([route, u]) => ({ route, name: u.name }));
export const keepUnsaved = (userId, route, work) => write(userId, { ...read(userId), [route]: work });
export function dropUnsaved(userId, route) {
  const all = read(userId);
  delete all[route];
  write(userId, all);
}
