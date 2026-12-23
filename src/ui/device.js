// Is this a phone or tablet, and labels that differ there. Interface: device.touch · duo(pcHtml, phoneHtml) · fillScreen().
// Decided once from what the browser says it runs on. A computer with a touch screen keeps the mouse camera and controls.
const ua = navigator.userAgent, iPad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
export const device = { touch: navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/.test(ua) || iPad };
document.documentElement.classList.toggle('touch', device.touch);

/** Both labels are in the page and CSS shows one, so menus need no second version. */
export const duo = (pc, phone) => `<span class="pc">${pc}</span><span class="ph">${phone}</span>`;

/** Android can hide its bars and turn sideways after a tap. iPhones allow neither, and there this does nothing. */
export function fillScreen() {
  if (!device.touch || document.fullscreenElement) return;
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {}
}
