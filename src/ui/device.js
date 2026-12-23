// Is this a touch screen, and labels that differ there. Interface: device.touch · setTouch(on) · duo(pcHtml, phoneHtml) · fillScreen().
export const device = { touch: false };
export function setTouch(on) { device.touch = on; document.documentElement.classList.toggle('touch', on); }
setTouch(matchMedia('(pointer: coarse)').matches);

/** Both labels are in the page and CSS shows one, so plugging in a mouse or touching a laptop screen needs no redraw. */
export const duo = (pc, phone) => `<span class="pc">${pc}</span><span class="ph">${phone}</span>`;

/** Android can hide its bars and turn sideways after a tap. iPhones allow neither, and there this does nothing. */
export function fillScreen() {
  if (!device.touch || document.fullscreenElement) return;
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {}
}
