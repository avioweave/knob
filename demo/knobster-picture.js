// knobster-picture.js - the two knobs stacked on the same center, seen from above: the larger bottom knob ('outer')
// and the smaller top knob ('inner') each turn one notch per click, the top knob lights green while pushed in, and
// the last turn shows a short arrow. Not to scale; not copied from photos.
export const SIZE = 560;
// Seen on a real knob: each knob has 12 ridges and clicks into 16 positions per full turn (22.5 degrees per click).
export const CLICKS_PER_TURN = 16;
export const RIDGES = 12;
const STEP = (Math.PI * 2) / CLICKS_PER_TURN;

function disc(ctx, r, fill, stroke, w = 2) {
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); }
}
function ridges(ctx, n, r0, r1, color, w) {
  ctx.strokeStyle = color; ctx.lineWidth = w;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
  }
}
function arrow(ctx, r, dir, color) {
  const a0 = -Math.PI / 2 - dir * 0.15, a1 = a0 + dir * 0.75;
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
  const x = Math.cos(a1) * r, y = Math.sin(a1) * r, t = a1 + dir * Math.PI / 2;
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x + Math.cos(t) * 14, y + Math.sin(t) * 14);
  ctx.lineTo(x + Math.cos(a1) * 10, y + Math.sin(a1) * 10);
  ctx.lineTo(x - Math.cos(a1) * 10, y - Math.sin(a1) * 10);
  ctx.closePath(); ctx.fill();
}

/** s = { inner, outer, push, last: { dial, direction, time } | null, now } */
export function drawKnobs(ctx, s) {
  const c = SIZE / 2;
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = '#0f141a'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.save(); ctx.translate(c, c);
  // the box
  ctx.fillStyle = '#1c2128'; ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-245, -245, 490, 490, 36); ctx.fill(); ctx.stroke();
  // bottom (larger) knob, turned by its click count; only its edge shows around the top knob
  disc(ctx, 190, '#2d333b', '#57606a', 3);
  ctx.save(); ctx.rotate(s.outer * STEP);
  ridges(ctx, RIDGES, 160, 186, '#6e7681', 6);
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -173, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // top (smaller) knob, lit while pushed in
  disc(ctx, 112, s.push ? '#3b5b2a' : '#22272e', s.push ? '#7ee787' : '#57606a', s.push ? 5 : 3);
  ctx.save(); ctx.rotate(s.inner * STEP);
  ridges(ctx, RIDGES, 90, 108, '#8b949e', 5);
  ctx.fillStyle = '#79c0ff'; ctx.fillRect(-5, -96, 10, 40);
  ctx.restore();
  // the last turn, as an arrow that fades over half a second
  const age = s.last ? (s.now ?? Date.now()) - s.last.time : Infinity;
  if (age < 500) {
    ctx.globalAlpha = 1 - age / 500;
    if (s.last.dial === 'outer') arrow(ctx, 215, s.last.direction, '#ffd166');
    if (s.last.dial === 'inner') arrow(ctx, 132, s.last.direction, '#79c0ff');
    ctx.globalAlpha = 1;
  }
  // label in the middle
  ctx.fillStyle = s.push ? '#7ee787' : '#8b949e'; ctx.font = '600 20px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(s.push ? 'PUSHED' : 'push', 0, 8);
  ctx.restore();
  ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.fillText('● bottom knob (outer)', 14, SIZE - 14);
  ctx.fillStyle = '#79c0ff'; ctx.textAlign = 'right'; ctx.fillText('top knob (inner) ▮', SIZE - 14, SIZE - 14);
}
