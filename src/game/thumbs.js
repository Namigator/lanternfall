// Turns thumbs into one tick of input, the way phone arena games do: the stick runs, attacks find the opponent, dragged skills go where they were dragged.
// Pure, so tests can run it. Interface: new Thumbs() · press(bit, yaw?) queues a move, aimed or at the opponent · read({stick, guard, attack, foe, dist, reach, acting}) -> input. Angles are yaws or null.
import { BTN, aimBits } from '../sim/sim.js';
import { RULES } from '../data/fighters.js';

const AGAIN = 6, HOLD = 12;

export class Thumbs {
  constructor() { this.reset(); }
  reset() { this.bits = 0; this.cast = null; this.quiet = 0; this.held = 0; }
  press(bit, yaw = null) {
    this.bits |= bit;
    // A move can wait in the rules' buffer, and it takes its direction when it starts, so the aim must last as long.
    this.cast = bit === BTN.DODGE ? null : { yaw, left: RULES.bufferTicks + 2 }; this.quiet = bit === BTN.LIGHT ? 0 : RULES.bufferTicks + 2;
  }
  read({ stick, guard, attack, foe, dist, reach, acting }) {
    let out = this.bits, run = stick; this.bits = 0; if (this.quiet > 0) this.quiet--;
    this.held = attack ? this.held + 1 : 0;
    if (this.held > HOLD && !guard) {
      if (stick === null && !acting && dist > reach) run = foe; // Held from afar, the attack button walks up to the opponent.
      else if (this.held % AGAIN === 0 && !this.quiet) out |= BTN.LIGHT;
    }
    const casting = this.cast && this.cast.left-- > 0; if (this.cast && !casting && !acting) this.cast = null;
    const yaw = casting || acting ? this.cast?.yaw ?? foe : guard ? foe : run ?? foe;
    if (guard) out |= BTN.GUARD;
    // While a dragged skill starts, the stick must not bend a dash away from where it was aimed.
    if (run !== null && !(casting && this.cast.yaw !== null)) {
      const fwd = Math.cos(yaw - run), right = Math.sin(yaw - run);
      if (fwd > 0.38) out |= BTN.FWD; if (fwd < -0.38) out |= BTN.BACK; if (right > 0.38) out |= BTN.RIGHT; if (right < -0.38) out |= BTN.LEFT;
    }
    return out | aimBits(Math.sin(yaw), Math.cos(yaw));
  }
}
