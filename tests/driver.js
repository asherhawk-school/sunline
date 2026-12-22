// A closed-loop practice driver shared by the tests. It uses only the inputs
// and actions a player has, and it follows traffic, signal and siren rules.
import { STEP, plannedTurn, parkingAt, isFinal, scanNeeded, safeLimit, safeGap } from '../shared/simulation.js';
import { PULLED_OVER } from '../shared/siren.js';
import { edges, ENTRY, MPH } from '../shared/world.js';

export function drive(s, p, { rain = false, park = true, hold = false } = {}) {
  const e = edges[p.edge],
    final = park && isFinal(p),
    want = final ? 1 : isFinal(p) ? null : plannedTurn(p);
  const line = e.len - ENTRY - p.s,
    remaining = final ? parkingAt(e) - p.s : line;
  if (p.siren && !p.cross) {
    if (!p.pullOver && !final) s.action(p.id, 'right');
  } else if (!p.cross && want && !p.sig && remaining < 65) s.action(p.id, want > 0 ? 'right' : 'left');
  let target = (safeLimit(rain, e.limit) - 1) / MPH;
  if (final && remaining < 38) target = 3.4;
  if (p.sig && !final && !p.pullOver && remaining < 33) target = Math.min(target, 4);
  if (p.cross) target = 4.2;
  if (p.gap != null) target = Math.min(target, Math.max(0, (p.gap - 4) / (safeGap(rain) + 0.4)));
  if (p.bus) target = Math.min(target, Math.sqrt(8 * Math.max(0, p.bus.d - 1)));
  if (p.siren && !p.cross && !final) target = Math.min(target, p.lat > PULLED_OVER + 0.1 ? 0 : 3);
  if (!p.cross && (p.block || final || (p.siren && line < 14)))
    target = Math.min(target, Math.sqrt((rain ? 6 : 8) * Math.max(0, remaining - 1)));
  if (hold && line < 40) target = Math.min(target, Math.sqrt(8 * Math.max(0, line - 1)));
  if (p.v === 0 && final && Math.abs(remaining) < 4) s.action(p.id, 'park');
  s.input(p.id, {
    lookLeft: scanNeeded(p) && p.scan !== 1,
    lookRight: scanNeeded(p) && p.scan === 1,
    gas: p.v < target - 0.025 && !scanNeeded(p),
    brake: p.v > target + 0.15 || target === 0,
  });
  s.step(STEP);
}
