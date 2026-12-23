// Line icons for the touch buttons, drawn in the current text colour.
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  light: svg('<path d="M20 3.5 9.5 14M20 3.5l-.6 4L10.7 16.200M20 3.5l-4 .6L7.800 13.300M6 12l6 6M8.600 15.400 4 20"/>'),
  guard: svg('<path d="M12 3l7.500 2.600v5.600c0 4.600-3 8-7.500 9.800-4.500-1.800-7.500-5.200-7.500-9.800V5.600z"/>'),
  dodge: svg('<path d="M13 5l7 7-7 7M20 12H9M6 8.500H3M6 15.500H3M5 12H2.500"/>'),
  find: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  cancel: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  pause: svg('<path d="M8.500 5.500v13M15.500 5.500v13"/>'),
};
