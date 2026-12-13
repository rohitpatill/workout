// Which body the 3D demos use. It is a display preference kept on the device, separate from
// the sex given in the profile: anyone can pick either figure at any time. Until someone
// chooses, the default comes from the profile when it says female, otherwise male.
const KEY = 'forge.figure';
export const FIGURE_CHOICES = [
  ['male', 'Male'],
  ['female', 'Female'],
];

let fallback = 'male';

/** Sets the default used until the person makes their own choice. */
export function setDefaultFigure(kind) {
  fallback = kind === 'female' ? 'female' : 'male';
}

export function figureChoice() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'male' || saved === 'female') return saved;
  } catch {
    /* storage unavailable */
  }
  return fallback;
}

export function chooseFigure(kind) {
  try {
    localStorage.setItem(KEY, kind);
  } catch {
    /* storage unavailable: the choice lasts for this visit only */
    fallback = kind;
  }
}
