import test from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../public/js/upstairs/plan.js';

test('you can walk from the elevator through the garden to the desk', () => {
  let at = { x: 0, z: 11 };
  const goals = [{ x: 0, z: 0.4 }, ...plan.PATH.line.map(([x, z]) => ({ x, z })), { x: plan.SEAT.x, z: plan.SEAT.z }];
  for (const goal of goals) {
    for (let i = 0; i < 400 && Math.hypot(goal.x - at.x, goal.z - at.z) > 0.05; i++) {
      const d = Math.hypot(goal.x - at.x, goal.z - at.z);
      const step = Math.min(0.06, d);
      at = plan.resolveUpstairs(at.x + ((goal.x - at.x) / d) * step, at.z + ((goal.z - at.z) / d) * step);
    }
    assert.ok(Math.hypot(goal.x - at.x, goal.z - at.z) < 0.15, `reached ${goal.x}, ${goal.z}, stopped at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`);
  }
});

test('nobody ends up outside the walls or in the water', () => {
  for (let x = -20; x <= 20; x += 0.7) for (let z = -30; z <= 14; z += 0.7) {
    const p = plan.resolveUpstairs(x, z);
    assert.ok(plan.insideUpstairs(p.x, p.z, 0.1), `${x}, ${z} went to ${p.x}, ${p.z}`);
    const inGarden = Math.hypot((p.x - plan.GARDEN.x) / plan.GARDEN.rx, (p.z - plan.GARDEN.z) / plan.GARDEN.rz) < 1;
    if (inGarden) assert.ok(plan.onPath(p.x, p.z).d < plan.PATH.w / 2 + 0.05);
  }
});
