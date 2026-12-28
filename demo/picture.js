// picture.js - a simple drawing of the knobs seen from above that follows the real controls: the larger bottom knob
// ('outer') and the smaller top knob ('inner') stacked on the same center each turn by one notch per click, and the
// top knob lights up while it is pushed in. Not to scale; not copied from photos.
export const PICTURE_W = 640;
export const PICTURE_H = 300;
const STEP = (Math.PI * 2) / 16;         // 22.5 degrees per click: the Knobster V2 clicks 16 times per full turn (other knob boxes may differ)

/** What the picture shows, from a Controller: turn counts and the push state. */
export function viewState(device) {
  const v = device?.values || {};
  return { inner: v.inner || 0, outer: v.outer || 0, push: !!v.push };
}

function ring(ctx, x, y, r, fill, stroke) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

export function drawPicture(ctx, s) {
  const cx = 200, cy = 150;
  ctx.clearRect(0, 0, PICTURE_W, PICTURE_H);
  ctx.fillStyle = '#0f141a'; ctx.fillRect(0, 0, PICTURE_W, PICTURE_H);
  // the box
  ctx.fillStyle = '#1c2128'; ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(cx - 130, cy - 130, 260, 260, 24); ctx.fill(); ctx.stroke();
  // bottom (larger) knob with grip ridges, turned by its click count; only its edge shows around the top knob
  ring(ctx, cx, cy, 100, '#2d333b', '#57606a');
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(s.outer * STEP);
  ctx.strokeStyle = '#6e7681'; ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 84, Math.sin(a) * 84); ctx.lineTo(Math.cos(a) * 98, Math.sin(a) * 98); ctx.stroke(); }
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -91, 5, 0, Math.PI * 2); ctx.fill();          // outer marker
  ctx.restore();
  // top (smaller) knob, lit while pushed in
  ring(ctx, cx, cy, 58, s.push ? '#3b5b2a' : '#22272e', s.push ? '#7ee787' : '#57606a');
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(s.inner * STEP);
  ctx.strokeStyle = '#8b949e'; ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); ctx.lineTo(Math.cos(a) * 56, Math.sin(a) * 56); ctx.stroke(); }
  ctx.fillStyle = '#79c0ff'; ctx.fillRect(-3, -50, 6, 22);                                                 // inner marker
  ctx.restore();
  // labels
  ctx.fillStyle = '#e6edf3'; ctx.font = '600 18px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Bottom knob (outer)', 370, 70);
  ctx.fillText('Top knob (inner)', 370, 145);
  ctx.fillText('Push (top knob)', 370, 220);
  ctx.font = '16px ui-monospace, monospace'; ctx.fillStyle = '#ffd166';
  ctx.fillText(`${s.outer > 0 ? '+' : ''}${s.outer} clicks`, 370, 95);
  ctx.fillStyle = '#79c0ff';
  ctx.fillText(`${s.inner > 0 ? '+' : ''}${s.inner} clicks`, 370, 170);
  ctx.fillStyle = s.push ? '#7ee787' : '#8b949e';
  ctx.fillText(s.push ? 'pressed' : 'up', 370, 245);
  ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#8b949e';
  ctx.fillText('+ = clockwise', 370, 280);
}
