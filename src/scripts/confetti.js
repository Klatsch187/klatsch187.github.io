/**
 * Confetti in the colours of the trail signs: call confetti() for a success.
 *
 * Adapted from beUI's confetti (https://beui.dev,
 * https://github.com/starc007/ui-components), Copyright (c) 2026 Saurabh
 * Chauhan, MIT License, see THIRD_PARTY.md. Changed: trail-marker diamonds and
 * the site's palette. The canvas only exists while pieces are in the air, and
 * nothing is drawn with reduced motion.
 */
const COLOURS = ['#ffc800', '#ffc800', '#d8232a', '#ffffff', '#0a6eb4'];
const GRAVITY = 0.22;
const DRAG = 0.94;

let canvas = null, context = null, pieces = [], frame = 0, last = 0;

function resize() {
  if (!canvas) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * ratio);
  canvas.height = Math.round(innerHeight * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}
function mount() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', maxWidth: 'none', pointerEvents: 'none', zIndex: '90' });
  document.body.append(canvas);
  context = canvas.getContext('2d');
  resize();
  addEventListener('resize', resize);
}
function unmount() {
  removeEventListener('resize', resize);
  canvas?.remove();
  canvas = context = null;
}

function tick(now) {
  if (!context) return;
  const step = Math.min(Math.max(0, (now - last) / (1000 / 60)), 3);
  last = Math.max(last, now);
  context.clearRect(0, 0, innerWidth, innerHeight);
  pieces = pieces.filter((p) => {
    const age = now - p.born;
    if (age < 0) return true;
    if (age > p.life || p.y > innerHeight + 40) return false;
    const drag = DRAG ** step;
    p.vx *= drag;
    p.vy = p.vy * drag + GRAVITY * step;
    p.sway += p.swaySpeed * step;
    p.x += (p.vx + Math.sin(p.sway) * p.swayWidth) * step;
    p.y += p.vy * step;
    p.turn += p.spin * step;
    p.flip += p.flipSpeed * step;
    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, (p.life - age) / 600));
    context.translate(p.x, p.y);
    context.rotate(p.turn);
    context.scale(1, Math.cos(p.flip)); // paper tumbling: narrow to an edge and back
    context.beginPath();
    context.moveTo(0, -p.size * 0.66);
    context.lineTo(p.size, 0);
    context.lineTo(0, p.size * 0.66);
    context.lineTo(-p.size, 0);
    context.closePath();
    context.fillStyle = p.colour;
    context.fill();
    context.lineWidth = 1;
    context.strokeStyle = '#000';
    context.stroke();
    context.restore();
    return true;
  });
  if (pieces.length) frame = requestAnimationFrame(tick);
  else { frame = 0; unmount(); }
}

/** `origin` is an element; the burst starts at its centre. */
export function confetti(origin, { count = 90, spread = 80, power = 1 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = origin.getBoundingClientRect();
  const now = performance.now();
  mount();
  for (let i = 0; i < count; i++) {
    const direction = ((90 + (Math.random() - 0.5) * spread) * Math.PI) / 180;
    const speed = (11 + Math.random() * 9) * power;
    pieces.push({
      x: box.left + box.width / 2 + (Math.random() - 0.5) * 8,
      y: box.top + box.height / 2 + (Math.random() - 0.5) * 8,
      vx: Math.cos(direction) * speed, vy: -Math.sin(direction) * speed,
      turn: (Math.random() - 0.5) * 0.8, spin: (Math.random() - 0.5) * 0.12,
      flip: Math.random() * Math.PI, flipSpeed: 0.06 + Math.random() * 0.1,
      sway: Math.random() * Math.PI * 2, swaySpeed: 0.05 + Math.random() * 0.06, swayWidth: 0.4 + Math.random() * 0.7,
      size: 6 + Math.random() * 6, colour: COLOURS[i % COLOURS.length],
      born: now + Math.random() * 70, life: 2400 + Math.random() * 1000,
    });
  }
  if (!frame) { last = now; frame = requestAnimationFrame(tick); }
}
