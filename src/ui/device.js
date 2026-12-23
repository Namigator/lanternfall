// Is this being played by touch, and labels that differ there. Interface: device.touch · device.onChange(touch) · duo(pcHtml, phoneHtml) · fillScreen().
// Phones hide what they are: with "Desktop site" on, the browser's name says computer. So a finger as the main pointer counts too,
// and a finger on the glass always brings the touch controls. A computer with a touch screen goes back when its mouse or keyboard is used.
const ua = navigator.userAgent, root = document.documentElement, iPad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
const phone = !!(navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/.test(ua) || iPad || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches));
export const device = { touch: phone, onChange: () => {} };

function use(touch) { if (device.touch === touch) return; device.touch = touch; root.classList.toggle('touch', touch); device.onChange(touch); }
root.classList.toggle('touch', phone);
for (const k of ['pointerdown', 'touchstart']) addEventListener(k, e => { if (e.pointerType !== 'mouse') use(true); }, { capture: true, passive: true });
if (!phone) { addEventListener('pointermove', e => { if (e.pointerType === 'mouse') use(false); }, true); addEventListener('keydown', () => use(false), true); }

/** "Desktop site" squeezes a wide page onto the phone, which would shrink the buttons: --k undoes that. */
function scale() { const s = [screen.width, screen.height].sort((a, b) => a - b), real = innerWidth > innerHeight ? s[1] : s[0]; root.style.setProperty('--k', Math.min(3, Math.max(1, innerWidth / (real || innerWidth))).toFixed(3)); }
scale(); addEventListener('resize', scale);

/** Both labels are in the page and CSS shows one, so menus need no second version. */
export const duo = (pc, phone) => `<span class="pc">${pc}</span><span class="ph">${phone}</span>`;

/** Android can hide its bars and turn sideways after a tap. iPhones allow neither, and there this does nothing. */
export function fillScreen() {
  if (!device.touch || document.fullscreenElement) return;
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {}
}
