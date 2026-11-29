// Every pixel Scrapline draws: the dusk yard, its slabs and beacons, each part rendered from its
// material, impact particles, the build-mode ghost and the frame that sells the weight.
import { jointAnchor } from './physics.js';

const W = 1280;
const H = 720;
const GROUND_TOP = 566;

const PALETTE = {
  skyTop: '#08121b',
  skyMid: '#152530',
  skyLow: '#4b3a34',
  horizon: '#d08148',
  far: '#0b1720',
  mid: '#12212a',
  near: '#1b2a30',
  steel: '#5d6a74',
  steelLight: '#a7b3bc',
  rust: '#9a5a33',
  brass: '#c99545',
  hazard: '#e5a63d',
  cyan: '#63d7c0',
};

function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function makeStars() {
  const stars = [];
  let seed = 7;
  for (let i = 0; i < 70; i += 1) {
    seed = (seed * 16807) % 2147483647;
    const x = (seed / 2147483647) * W;
    seed = (seed * 16807) % 2147483647;
    const y = (seed / 2147483647) * 330;
    seed = (seed * 16807) % 2147483647;
    stars.push({ x, y, r: 0.6 + (seed / 2147483647) * 1.5, phase: i });
  }
  return stars;
}

const STARS = makeStars();

function drawSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.42, PALETTE.skyMid);
  sky.addColorStop(0.68, PALETTE.skyLow);
  sky.addColorStop(0.85, '#2a211f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(1030, 520, 20, 1030, 520, 520);
  glow.addColorStop(0, 'rgba(224, 134, 78, 0.34)');
  glow.addColorStop(0.5, 'rgba(158, 90, 58, 0.13)');
  glow.addColorStop(1, 'rgba(20, 20, 24, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  for (const star of STARS) {
    const twinkle = 0.35 + 0.35 * Math.sin(time * 1.4 + star.phase);
    ctx.fillStyle = `rgba(212, 226, 232, ${twinkle.toFixed(3)})`;
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }

  ctx.save();
  ctx.shadowColor = 'rgba(190, 214, 222, 0.5)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#cfd9d4';
  ctx.beginPath();
  ctx.arc(1075, 112, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(8, 15, 20, 0.35)';
  ctx.beginPath();
  ctx.arc(1084, 106, 19, 0, Math.PI * 2);
  ctx.fill();
}

function drawSkyline(ctx, time) {
  // Far chimneys and tanks.
  ctx.fillStyle = PALETTE.far;
  const farBlocks = [
    [60, 300, 90, 300], [180, 348, 64, 252], [292, 316, 120, 284],
    [470, 360, 58, 240], [590, 330, 96, 270], [742, 356, 76, 244],
    [880, 322, 70, 278], [1000, 350, 120, 250], [1148, 318, 92, 282],
  ];
  for (const [x, y, w, h] of farBlocks) ctx.fillRect(x, y, w, h);
  ctx.fillRect(148, 250, 26, 350);
  ctx.fillRect(360, 226, 22, 374);
  ctx.fillRect(930, 262, 20, 338);

  // Faint window lights.
  for (let i = 0; i < 46; i += 1) {
    const x = 70 + ((i * 97) % 1120);
    const y = 340 + ((i * 53) % 160);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(236, 170, 92, 0.24)' : 'rgba(130, 190, 190, 0.12)';
    ctx.fillRect(x, y, 4, 6);
  }

  // Mid-layer gantries.
  ctx.fillStyle = PALETTE.mid;
  ctx.fillRect(0, 392, W, 26);
  for (let x = 40; x < W; x += 150) {
    ctx.fillRect(x, 392, 14, 120);
  }
  ctx.strokeStyle = 'rgba(130, 160, 164, 0.18)';
  ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x + 7, 392);
    ctx.lineTo(x + 80, 512);
    ctx.stroke();
  }

  // Drifting chimney smoke.
  ctx.save();
  for (let i = 0; i < 3; i += 1) {
    const px = 158 + i * 8 + Math.sin(time * 0.2 + i) * 30;
    const py = 244 - i * 34 - ((time * 12 + i * 22) % 60);
    ctx.fillStyle = `rgba(38, 46, 50, ${0.28 - i * 0.06})`;
    ctx.beginPath();
    ctx.arc(px, py, 26 + i * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPit(ctx) {
  const pit = ctx.createLinearGradient(0, GROUND_TOP, 0, H);
  pit.addColorStop(0, 'rgba(4, 8, 10, 0.92)');
  pit.addColorStop(0.5, 'rgba(6, 11, 14, 0.98)');
  pit.addColorStop(1, '#04080a');
  ctx.fillStyle = pit;
  ctx.fillRect(0, GROUND_TOP - 2, W, H - GROUND_TOP + 2);

  ctx.save();
  ctx.strokeStyle = 'rgba(120, 160, 160, 0.10)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const x = 20 + i * 150;
    ctx.beginPath();
    ctx.moveTo(x, GROUND_TOP);
    ctx.lineTo(x + 40, H);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(220, 130, 70, 0.10)';
  for (let i = 0; i < 6; i += 1) {
    const y = GROUND_TOP + 28 + i * 26;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function groundTopAt(bodies, x) {
  let top = null;
  for (const body of bodies) {
    if (!body.isStatic) continue;
    if (x < body.x - body.halfWidth || x > body.x + body.halfWidth) continue;
    const bodyTop = body.y - body.halfHeight;
    if (top === null || bodyTop < top) top = bodyTop;
  }
  return top;
}

function drawGroundBody(ctx, body) {
  const x = body.x - body.halfWidth;
  const y = body.y - body.halfHeight;
  const w = body.width;
  const h = body.height;
  const isDeck = body.kind === 'platform';

  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, isDeck ? '#3a464c' : '#263136');
  fill.addColorStop(0.16, isDeck ? '#2c363b' : '#1e282d');
  fill.addColorStop(1, '#10171b');
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);

  // Rust blooms.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < Math.max(2, Math.floor(w / 120)); i += 1) {
    const rx = x + ((i * 197 + (body.id * 61)) % Math.max(1, w));
    ctx.fillStyle = 'rgba(122, 76, 44, 0.16)';
    ctx.beginPath();
    ctx.ellipse(rx, y + 18 + (i * 31) % Math.max(20, h - 26), 34, 13, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top plate, bright edge and bolts.
  ctx.fillStyle = '#46545b';
  ctx.fillRect(x, y, w, isDeck ? 6 : 9);
  ctx.fillStyle = 'rgba(180, 198, 200, 0.55)';
  ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = '#151e22';
  for (let bx = x + 16; bx < x + w - 8; bx += 46) {
    ctx.beginPath();
    ctx.arc(bx, y + (isDeck ? 3 : 5), 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isDeck) {
    ctx.save();
    ctx.strokeStyle = 'rgba(229, 166, 61, 0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 2);
    ctx.lineTo(x + w - 3, y + 2);
    ctx.stroke();
    ctx.restore();
  } else {
    // Hazard chevrons on the lip of each slab.
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y + 9, Math.min(54, w), 14);
    ctx.rect(x + w - Math.min(54, w), y + 9, Math.min(54, w), 14);
    ctx.clip();
    for (let sx = x - 30; sx < x + w + 30; sx += 22) {
      ctx.fillStyle = 'rgba(229, 166, 61, 0.22)';
      ctx.beginPath();
      ctx.moveTo(sx, y + 23);
      ctx.lineTo(sx + 12, y + 9);
      ctx.lineTo(sx + 22, y + 9);
      ctx.lineTo(sx + 10, y + 23);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPad(ctx, pad, time, skyPad) {
  if (!pad) return;
  const x = pad.x - pad.w / 2;
  const y = pad.y - pad.h / 2;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);

  ctx.save();
  const beam = ctx.createLinearGradient(0, y - 210, 0, y + pad.h);
  beam.addColorStop(0, 'rgba(99, 215, 192, 0)');
  beam.addColorStop(1, `rgba(99, 215, 192, ${0.10 + pulse * 0.09})`);
  ctx.fillStyle = beam;
  ctx.fillRect(x + 8, y - 210, pad.w - 16, 210);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(99, 215, 192, 0.85)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = 'rgba(16, 54, 52, 0.9)';
  roundedRect(ctx, x, y, pad.w, pad.h, 6);
  ctx.fill();
  ctx.strokeStyle = `rgba(99, 215, 192, ${0.55 + pulse * 0.4})`;
  ctx.lineWidth = 3;
  roundedRect(ctx, x + 3, y + 3, pad.w - 6, pad.h - 6, 5);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = `rgba(99, 215, 192, ${0.35 + pulse * 0.3})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(pad.x, pad.y, pad.w / 2 - 14 + pulse * 5, pad.h / 2 - 10 + pulse * 3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#c8f3e7';
  ctx.font = '600 15px "Segoe UI", Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pad.label, pad.x, y - 14);
  ctx.fillStyle = 'rgba(158, 232, 214, 0.75)';
  ctx.font = '11px "Cascadia Mono", Consolas, monospace';
  ctx.fillText(skyPad ? 'HIGH DOCK // WINCH RATED' : 'FREIGHT DROP // 6 T', pad.x, y - 31);
}

function drawDecor(ctx, decor, time) {
  for (const item of decor) {
    if (item.type === 'sign') {
      ctx.fillStyle = '#2a343a';
      ctx.fillRect(item.x - 3, item.y + 22, 6, 44);
      ctx.fillStyle = '#d8c9a3';
      roundedRect(ctx, item.x - 34, item.y - 4, 68, 26, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 48, 30, 0.6)';
      ctx.lineWidth = 1.5;
      roundedRect(ctx, item.x - 34, item.y - 4, 68, 26, 3);
      ctx.stroke();
      ctx.fillStyle = '#2c2b27';
      ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(item.text, item.x, item.y + 13);
    } else if (item.type === 'lamp') {
      const glow = ctx.createRadialGradient(item.x, item.y, 2, item.x, item.y, 70);
      glow.addColorStop(0, 'rgba(255, 205, 128, 0.34)');
      glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(item.x - 70, item.y - 70, 140, 140);
      ctx.fillStyle = '#20282d';
      ctx.fillRect(item.x - 2, item.y + 6, 4, 36);
      ctx.fillStyle = '#ffd99a';
      ctx.beginPath();
      ctx.arc(item.x, item.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === 'cone') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(item.x, item.y + 12, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cf6a3c';
      ctx.beginPath();
      ctx.moveTo(item.x, item.y - 10);
      ctx.lineTo(item.x + 9, item.y + 12);
      ctx.lineTo(item.x - 9, item.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e7d6b7';
      ctx.fillRect(item.x - 6, item.y + 2, 12, 3);
    } else if (item.type === 'cable') {
      ctx.strokeStyle = 'rgba(150, 168, 172, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(item.x, 0);
      ctx.quadraticCurveTo(item.x + 6, item.length / 2, item.x + Math.sin(time * 0.7) * 4, item.length);
      ctx.stroke();
      ctx.fillStyle = '#2b3439';
      ctx.fillRect(item.x - 7, item.length - 8, 14, 12);
    } else if (item.type === 'crane') {
      ctx.save();
      ctx.strokeStyle = '#2a353b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(item.x, item.y - 150);
      ctx.lineTo(item.x - 190, item.y - 150);
      ctx.stroke();
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(item.x - i * 30, item.y - 150);
        ctx.lineTo(item.x - i * 30 + 24, item.y - 122);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(170, 188, 190, 0.4)';
      ctx.lineWidth = 2;
      const sway = Math.sin(time * 0.5) * 8;
      ctx.beginPath();
      ctx.moveTo(item.x - 186, item.y - 148);
      ctx.lineTo(item.x - 186 + sway, item.y - 40);
      ctx.stroke();
      ctx.fillStyle = '#3a4449';
      ctx.beginPath();
      ctx.arc(item.x - 186 + sway, item.y - 34, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function speedStreaks(ctx, body, time) {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed < 620) return;
  const len = Math.min(90, speed * 0.08);
  const nx = body.vx / speed;
  const ny = body.vy / speed;
  ctx.save();
  ctx.strokeStyle = `rgba(220, 235, 235, ${Math.min(0.3, speed / 6000)})`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const off = (i - 1) * 10;
    ctx.beginPath();
    ctx.moveTo(body.x - nx * len + ny * off, body.y - ny * len - nx * off);
    ctx.lineTo(body.x + ny * off, body.y - nx * off);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrate(ctx, body, w, h) {
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#c98c4d');
  grad.addColorStop(1, '#8a572f');
  ctx.fillStyle = grad;
  roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 32, 18, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(74, 45, 24, 0.5)';
  for (let y = -h / 2 + 10; y < h / 2 - 4; y += 12) ctx.fillRect(-w / 2 + 3, y, w - 6, 1.5);
  ctx.fillStyle = '#d9b475';
  ctx.fillRect(-w / 2, -h / 2, 4, h);
  ctx.fillRect(w / 2 - 4, -h / 2, 4, h);
  ctx.fillStyle = 'rgba(35, 38, 38, 0.8)';
  for (const sx of [-w / 2 + 4, w / 2 - 4]) {
    for (const sy of [-h / 2 + 4, h / 2 - 4]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(52, 32, 18, 0.55)';
  ctx.font = '700 9px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('YARD', 0, 3);
}

function drawCargo(ctx, body, w, h) {
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#e4b567');
  grad.addColorStop(0.55, '#c28f3d');
  grad.addColorStop(1, '#8e6328');
  ctx.fillStyle = grad;
  roundedRect(ctx, -w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.strokeStyle = '#f2d59a';
  ctx.lineWidth = 1.5;
  roundedRect(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(58, 42, 20, 0.8)';
  ctx.fillRect(-w / 2 + 6, -9, w - 12, 4);
  ctx.fillRect(-w / 2 + 6, 7, w - 12, 4);
  ctx.fillStyle = '#38301f';
  ctx.fillRect(-7, -h / 2 + 4, 14, 8);
  ctx.fillStyle = '#f4e1b0';
  ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FRT-09', 0, 4);
  ctx.font = '8px "Cascadia Mono", Consolas, monospace';
  ctx.fillText('KEEP DRY', 0, 21);
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 8, -h / 2 + 8);
  ctx.lineTo(-w / 2 + 8, -h / 2 + 18);
  ctx.moveTo(w / 2 - 8, h / 2 - 8);
  ctx.lineTo(w / 2 - 8, h / 2 - 18);
  ctx.stroke();
}

function drawTarget(ctx, body, w, h) {
  ctx.fillStyle = '#c4453a';
  roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
  ctx.clip();
  ctx.fillStyle = 'rgba(244, 232, 209, 0.85)';
  for (let i = -2; i < 3; i += 1) {
    ctx.save();
    ctx.rotate(-0.6);
    ctx.fillRect(-w, i * 18 - 4, w * 2, 8);
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(50, 20, 16, 0.7)';
  ctx.lineWidth = 2;
  roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
  ctx.stroke();
  ctx.strokeStyle = '#2a2320';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2a2320';
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlank(ctx, body, w, h) {
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#aab6bf');
  grad.addColorStop(0.35, '#7c8993');
  grad.addColorStop(1, '#4b565f');
  ctx.fillStyle = grad;
  roundedRect(ctx, -w / 2, -h / 2, w, h, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 38, 42, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(223, 234, 238, 0.5)';
  ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, 2);
  ctx.fillStyle = 'rgba(28, 36, 40, 0.65)';
  for (let x = -w / 2 + 12; x < w / 2 - 6; x += 22) {
    ctx.beginPath();
    ctx.arc(x, 0, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(26, 32, 36, 0.8)';
  ctx.fillRect(-w / 2, -h / 2, 5, h);
  ctx.fillRect(w / 2 - 5, -h / 2, 5, h);
}

function drawWheel(ctx, body) {
  const r = body.radius;
  ctx.fillStyle = '#23282c';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#11161a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.rotate(body.angle * 0.35);
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(150, 160, 165, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1));
    ctx.lineTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#c79a48';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a28';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#6b5228';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a352b';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawThruster(ctx, body, w, h, time) {
  ctx.fillStyle = '#38434b';
  roundedRect(ctx, -w / 2, -h / 2, w, h, 4);
  ctx.fill();
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#6c7882');
  grad.addColorStop(1, '#2b343b');
  ctx.fillStyle = grad;
  roundedRect(ctx, -w / 2 + 3, -h / 2 + 3, w - 6, h - 8, 3);
  ctx.fill();
  ctx.fillStyle = '#1d2429';
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, h / 2 - 4);
  ctx.lineTo(w / 2 - 6, h / 2 - 4);
  ctx.lineTo(w / 2 - 12, h / 2 + 10);
  ctx.lineTo(-w / 2 + 12, h / 2 + 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 232, 236, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, -h / 2 + 6);
  ctx.lineTo(w / 2 - 6, -h / 2 + 6);
  ctx.stroke();
  ctx.fillStyle = '#e08a3f';
  ctx.fillRect(-w / 2 + 7, -h / 2 + 8, 5, 5);
  if (body.thrusting) {
    const flicker = 0.7 + 0.3 * Math.sin(time * 52 + body.id);
    const len = 26 + flicker * 22;
    const flame = ctx.createLinearGradient(0, h / 2, 0, h / 2 + len);
    flame.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
    flame.addColorStop(0.35, 'rgba(255, 156, 58, 0.9)');
    flame.addColorStop(1, 'rgba(255, 84, 30, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-9, h / 2 + 2);
    ctx.quadraticCurveTo(-4, h / 2 + len * 0.7, 0, h / 2 + len);
    ctx.quadraticCurveTo(4, h / 2 + len * 0.7, 9, h / 2 + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 220, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(-3, h / 2 + 2);
    ctx.lineTo(0, h / 2 + len * 0.4);
    ctx.lineTo(3, h / 2 + 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBalloon(ctx, body, time) {
  const r = body.radius;
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 2, 0, 0, r);
  grad.addColorStop(0, '#a5e7db');
  grad.addColorStop(0.45, '#4c9f97');
  grad.addColorStop(1, '#265e5b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(17, 50, 48, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210, 248, 238, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, -2.4, -1.2);
  ctx.stroke();
  const sway = Math.sin(time * 1.4 + body.id) * 2.4;
  ctx.strokeStyle = 'rgba(220, 220, 200, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.quadraticCurveTo(sway, r + 12, sway * 1.6, r + 24);
  ctx.stroke();
  ctx.fillStyle = '#2c3834';
  ctx.fillRect(sway * 1.6 - 5, r + 22, 10, 8);
}

function drawAnvil(ctx, body, w, h) {
  ctx.fillStyle = '#3d3b44';
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, h / 2);
  ctx.lineTo(-w / 2, -h / 2 + 10);
  ctx.lineTo(-w / 2 + 8, -h / 2);
  ctx.lineTo(w / 2 - 12, -h / 2);
  ctx.lineTo(w / 2, -h / 2 + 14);
  ctx.lineTo(w / 2 - 6, h / 2);
  ctx.closePath();
  ctx.fill();
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#8a8794');
  grad.addColorStop(0.5, '#5d5a66');
  grad.addColorStop(1, '#33313a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, -h / 2 + 2);
  ctx.lineTo(w / 2 - 16, -h / 2 + 2);
  ctx.lineTo(w / 2 - 6, -h / 2 + 14);
  ctx.lineTo(w / 2 - 14, h / 2 - 4);
  ctx.lineTo(-w / 2 + 8, h / 2 - 4);
  ctx.lineTo(-w / 2 + 2, -h / 2 + 16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(208, 210, 222, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(24, 22, 28, 0.65)';
  ctx.fillRect(-w / 2 + 12, -h / 2 + 18, w - 26, 5);
  ctx.fillStyle = '#d9c27b';
  ctx.font = '700 9px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('1 T', 0, 5);
}

function drawCracks(ctx, body, w, h) {
  if (body.health >= body.maxHealth * 0.62) return;
  const strength = 1 - body.health / body.maxHealth;
  ctx.strokeStyle = `rgba(34, 25, 20, ${0.35 + strength * 0.5})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h / 2);
  ctx.lineTo(-w * 0.12, -h * 0.18);
  ctx.lineTo(-w * 0.22, 0);
  ctx.lineTo(-w * 0.08, h / 2);
  ctx.moveTo(w * 0.32, -h * 0.45);
  ctx.lineTo(w * 0.16, -h * 0.05);
  ctx.lineTo(w * 0.3, h * 0.22);
  ctx.stroke();
}

function drawBody(ctx, body, time) {
  if (body.isStatic) return;
  const w = body.width;
  const h = body.height;

  speedStreaks(ctx, body, time);
  if (Math.hypot(body.vx, body.vy) > 480) speedStreaks(ctx, body, time);

  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);

  if (body.kind === 'wheel' || body.kind === 'balloon') {
    if (body.kind === 'wheel') drawWheel(ctx, body);
    else drawBalloon(ctx, body, time);
    const stress = body.stress ?? 0;
    if (stress > 0.45) {
      ctx.strokeStyle = `rgba(255, 76, 48, ${(stress - 0.45) * 1.2})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (body.kind === 'crate') drawCrate(ctx, body, w, h);
  else if (body.kind === 'cargo') drawCargo(ctx, body, w, h);
  else if (body.kind === 'target') drawTarget(ctx, body, w, h);
  else if (body.kind === 'plank') drawPlank(ctx, body, w, h);
  else if (body.kind === 'thruster') drawThruster(ctx, body, w, h, time);
  else if (body.kind === 'anvil') drawAnvil(ctx, body, w, h);

  if (body.kind === 'crate' || body.kind === 'plank' || body.kind === 'target') {
    drawCracks(ctx, body, w, h);
  }
  if (body.damageFlash > 0.05) {
    ctx.fillStyle = `rgba(255, 120, 60, ${body.damageFlash * 0.28})`;
    roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fill();
  }
  // A part carrying an overloaded weld blushes red before the joint lets go.
  const stress = body.stress ?? 0;
  if (stress > 0.45) {
    ctx.fillStyle = `rgba(255, 68, 44, ${(stress - 0.45) * 0.5})`;
    roundedRect(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 96, 64, ${(stress - 0.45) * 1.1})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawShadows(ctx, world) {
  ctx.save();
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    const top = groundTopAt(world.bodies, body.x);
    if (top === null) continue;
    const height = top - body.y;
    if (height < 0 || height > 420) continue;
    const scale = Math.max(0.2, 1 - height / 460);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.32 * scale})`;
    ctx.beginPath();
    ctx.ellipse(body.x, top + 5, 24 * scale + 6, 6 * scale + 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Weld stress colour: cool teal when calm, amber near the limit, hot red when it is about to go. */
function stressColor(ratio) {
  const t = Math.max(0, Math.min(1, ratio));
  const from = t < 0.55
    ? { r: 99, g: 215, b: 192 }
    : { r: 242, g: 162, b: 74 };
  const to = t < 0.55 ? { r: 242, g: 162, b: 74 } : { r: 255, g: 77, b: 58 };
  const k = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
  return `rgb(${Math.round(from.r + (to.r - from.r) * k)}, ${Math.round(from.g + (to.g - from.g) * k)}, ${Math.round(from.b + (to.b - from.b) * k)})`;
}

/** Stress each body inherits from the welds bolted to it, for the red overload tint. */
function applyStressTint(world) {
  for (const body of world.bodies) body.stress = 0;
  for (const joint of world.joints) {
    if (joint.dead) continue;
    const load = joint.load ?? 0;
    joint.a.stress = Math.max(joint.a.stress ?? 0, load);
    joint.b.stress = Math.max(joint.b.stress ?? 0, load);
  }
  // Parts still hanging off a snapped weld stay flushed red until the joint is re-laid.
  for (const scar of world.scars) {
    scar.joint.a.stress = Math.max(scar.joint.a.stress ?? 0, 1);
    scar.joint.b.stress = Math.max(scar.joint.b.stress ?? 0, 1);
  }
}

/** Welds and axles as visible hardware: a stress-lit ring at the pin, red when it is failing. */
function drawJoints(ctx, world, game, time) {
  const selected = game.selectedJoint;
  for (const joint of world.joints) {
    if (joint.dead) continue;
    const at = jointAnchor(joint);
    const ratio = Math.max(0, Math.min(1, joint.load ?? 0));
    const color = stressColor(ratio);
    const mx = (at.ax + at.bx) / 2;
    const my = (at.ay + at.by) / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55 + ratio * 0.45;
    ctx.lineWidth = 2 + ratio * 2.4;
    ctx.beginPath();
    ctx.moveTo(at.ax, at.ay);
    ctx.lineTo(at.bx, at.by);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(9, 16, 19, 0.85)';
    ctx.beginPath();
    ctx.arc(mx, my, 6 + ratio * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 + ratio * 2;
    ctx.stroke();
    if (joint.type === 'revolute') {
      ctx.beginPath();
      ctx.arc(mx, my, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    if (selected === joint) {
      ctx.strokeStyle = '#f7efd8';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(mx, my, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '700 11px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${joint.type === 'revolute' ? 'AXLE' : 'WELD'} ${Math.round(ratio * 100)}%`, mx + 22, my - 5);
    }
    ctx.restore();
  }
  // Snapped joints keep a scar: a red crack, sparks and the repair prompt, until it is re-laid.
  for (const scar of world.scars) {
    const hot = selected === scar.joint;
    const pulse = 0.65 + 0.35 * Math.sin(time * 9 + scar.time * 7);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 90, 54, 0.85)';
    ctx.shadowBlur = hot ? 22 : 12;
    ctx.strokeStyle = `rgba(255, 92, 56, ${pulse})`;
    ctx.lineWidth = 2.4;
    const r = 10;
    ctx.beginPath();
    ctx.moveTo(scar.x - r, scar.y - 5);
    ctx.lineTo(scar.x - 3, scar.y + 2);
    ctx.lineTo(scar.x + 2, scar.y - 6);
    ctx.lineTo(scar.x + r, scar.y + 4);
    ctx.moveTo(scar.x - 2, scar.y - 10);
    ctx.lineTo(scar.x + 3, scar.y + 9);
    ctx.stroke();
    // Sparks spitting out of the break.
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 2.4;
      const len = 5 + ((i * 37 + Math.floor(time * 30)) % 11);
      ctx.strokeStyle = i % 2 === 0 ? '#ffd27a' : '#ff7b3d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(scar.x + Math.cos(a) * 7, scar.y + Math.sin(a) * 7);
      ctx.lineTo(scar.x + Math.cos(a) * (7 + len), scar.y + Math.sin(a) * (7 + len));
      ctx.stroke();
    }
    if (hot) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffe3c4';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(scar.x, scar.y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff8a5c';
      ctx.font = '700 11px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('BROKEN WELD — F TO RE-LAY', scar.x + 28, scar.y + 4);
    }
    ctx.restore();
  }
}

function drawRepairCursor(ctx, game) {
  const p = game.pointer;
  if (p === undefined) return;
  const target = game.world.nearestJoint(p, 46);
  const near = target !== null;
  ctx.save();
  ctx.strokeStyle = near ? 'rgba(255, 210, 150, 0.95)' : 'rgba(190, 230, 220, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash(near ? [] : [4, 5]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, near ? 16 : 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(p.x - 20, p.y);
  ctx.lineTo(p.x - 10, p.y);
  ctx.moveTo(p.x + 10, p.y);
  ctx.lineTo(p.x + 20, p.y);
  ctx.moveTo(p.x, p.y - 20);
  ctx.lineTo(p.x, p.y - 10);
  ctx.moveTo(p.x, p.y + 10);
  ctx.lineTo(p.x, p.y + 20);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, effects) {
  for (const p of effects.particles) {
    const life = Math.max(0, p.life / p.max);
    if (p.kind === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.min(1, life * 1.6);
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
      ctx.stroke();
    } else if (p.kind === 'debris' || p.kind === 'confetti') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 1.8);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle ?? 0);
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    } else {
      ctx.globalAlpha = p.kind === 'smoke' ? life * 0.32 : life * 0.5;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, builder) {
  const ghost = builder.ghost;
  if (ghost === null) return;
  if (ghost.tool === 'erase') {
    ctx.save();
    ctx.strokeStyle = '#ff6b4a';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ghost.x - 9, ghost.y - 9);
    ctx.lineTo(ghost.x + 9, ghost.y + 9);
    ctx.moveTo(ghost.x + 9, ghost.y - 9);
    ctx.lineTo(ghost.x - 9, ghost.y + 9);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const valid = ghost.valid;
  const color = valid ? 'rgba(111, 224, 189, 0.9)' : 'rgba(255, 107, 74, 0.9)';
  const fill = valid ? 'rgba(111, 224, 189, 0.15)' : 'rgba(255, 107, 74, 0.15)';
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  ctx.strokeStyle = color;
  ctx.fillStyle = fill;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  if (ghost.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    roundedRect(ctx, -ghost.width / 2, -ghost.height / 2, ghost.width, ghost.height, 3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.font = '600 11px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  const label = ghost.kind === 'plank' ? `BEAM ${Math.round(ghost.length)}` : ghost.kind.toUpperCase();
  ctx.fillText(label, 0, -ghost.height / 2 - 8);
  ctx.restore();

  // Snap crosshair.
  ctx.save();
  ctx.strokeStyle = 'rgba(190, 230, 220, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.moveTo(ghost.x, ghost.y + 20);
  ctx.lineTo(ghost.x, 612);
  ctx.stroke();
  ctx.restore();
}

function drawBuildGrid(ctx, pointer) {
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 190, 190, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 96);
    ctx.lineTo(x + 0.5, 612);
    ctx.stroke();
  }
  for (let y = 96; y <= 612; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120, 190, 190, 0.12)';
  for (let x = 0; x <= W; x += 100) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 96);
    ctx.lineTo(x + 0.5, 612);
    ctx.stroke();
  }
  for (let y = 100; y <= 612; y += 100) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  if (pointer.inside) {
    ctx.strokeStyle = 'rgba(130, 220, 205, 0.35)';
    ctx.beginPath();
    ctx.moveTo(pointer.x - 12, pointer.y);
    ctx.lineTo(pointer.x + 12, pointer.y);
    ctx.moveTo(pointer.x, pointer.y - 12);
    ctx.lineTo(pointer.x, pointer.y + 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette(ctx) {
  const vignette = ctx.createRadialGradient(W / 2, H / 2, 320, W / 2, H / 2, 780);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0, 5, 8, 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

/** Paint one frame of the yard. `game` carries world, level, builder, effects and mode. */
export function renderScene(ctx, game) {
  const { world, level, builder, effects, mode, time } = game;
  const shakeX = effects.shake > 0 ? (Math.random() - 0.5) * effects.shake : 0;
  const shakeY = effects.shake > 0 ? (Math.random() - 0.5) * effects.shake : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  drawSky(ctx, time);
  drawSkyline(ctx, time);
  drawPit(ctx);
  if (mode === 'edit') drawBuildGrid(ctx, builder.pointer);

  for (const body of world.bodies) {
    if (!body.isStatic) continue;
    drawGroundBody(ctx, body);
  }
  drawDecor(ctx, level.decor, time);
  drawPad(ctx, level.pad, time, level.skyPad);
  drawShadows(ctx, world);
  applyStressTint(world);
  for (const body of world.bodies) drawBody(ctx, body, time);
  drawJoints(ctx, world, game, time);
  if (level.mission && level.mission.id === 'break') {
    ctx.fillStyle = 'rgba(244, 214, 178, 0.9)';
    ctx.font = '700 14px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`MARKED CRATES DOWN  ${level.mission.down} / 3`, 700, 368);
    ctx.fillStyle = 'rgba(244, 214, 178, 0.45)';
    ctx.font = '10px "Cascadia Mono", Consolas, monospace';
    ctx.fillText('DEMOLITION CONTRACT', 700, 386);
  }
  drawParticles(ctx, effects);
  if (mode === 'edit' && game.tool !== 'repair') drawGhost(ctx, builder);
  if (game.tool === 'repair') drawRepairCursor(ctx, game);
  ctx.restore();
  drawVignette(ctx);
}

