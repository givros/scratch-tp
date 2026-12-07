const WORLD_WIDTH = 480;
const WORLD_HEIGHT = 360;
const FLOOR = 296;
const CUBE_SIZE = 32;
const artwork = typeof Image === 'undefined' ? null : new Image();
const pendingFrames = new Map();

if (artwork) {
  artwork.addEventListener('load', () => {
    for (const [canvas, state] of pendingFrames) {
      if (canvas.isConnected) drawStage(canvas, state);
    }
    pendingFrames.clear();
  });
  artwork.addEventListener('error', () => pendingFrames.clear());
  artwork.src = new URL('./art/horizon.webp', import.meta.url).href;
}

export const initialStage = Object.freeze({
  cube: Object.freeze({x: -145, y: -100}),
  obstacle: Object.freeze({x: 225, y: -102}),
  running: false,
  hit: false,
  time: 0,
});

function path(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
}

function background(ctx, time) {
  if (artwork?.naturalWidth) {
    const scale = Math.max(WORLD_WIDTH / artwork.naturalWidth, WORLD_HEIGHT / artwork.naturalHeight) * 1.032;
    const width = artwork.naturalWidth * scale;
    const height = artwork.naturalHeight * scale;
    const drift = Math.sin(time * .35) * 5;
    ctx.drawImage(artwork, (WORLD_WIDTH - width) / 2 + drift, (WORLD_HEIGHT - height) / 2, width, height);
    return;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR);
  sky.addColorStop(0, '#6557d7');
  sky.addColorStop(.58, '#ba83c9');
  sky.addColorStop(1, '#ffc69a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
}

function ground(ctx, time) {
  const surface = ctx.createLinearGradient(0, FLOOR, 0, WORLD_HEIGHT);
  surface.addColorStop(0, '#5e497f');
  surface.addColorStop(.56, '#403067');
  surface.addColorStop(1, '#2b214e');
  ctx.fillStyle = surface;
  ctx.fillRect(0, FLOOR, WORLD_WIDTH, WORLD_HEIGHT - FLOOR);
  ctx.fillStyle = '#21193b';
  ctx.fillRect(0, FLOOR - 2, WORLD_WIDTH, 5);
  ctx.fillStyle = '#f9d494';
  ctx.fillRect(0, FLOOR + 1, WORLD_WIDTH, 3);
  ctx.fillStyle = '#ab699b';
  ctx.fillRect(0, FLOOR + 4, WORLD_WIDTH, 3);
  ctx.fillStyle = '#7b5188';
  ctx.fillRect(0, FLOOR + 11, WORLD_WIDTH, 1);

  const scroll = (time * 72) % 46;
  for (let x = -46 - scroll; x < WORLD_WIDTH + 46; x += 46) {
    ctx.fillStyle = '#ed9bb46b';
    ctx.fillRect(x + 13, FLOOR + 8, 14, 2);
    ctx.strokeStyle = '#d99fca62';
    ctx.lineWidth = .85;
    path(ctx, [[x, FLOOR + 11], [x + 10, FLOOR + 32], [x + 2, WORLD_HEIGHT]]);
    ctx.stroke();
    ctx.strokeStyle = '#e0a6ce36';
    path(ctx, [[x + 4, FLOOR + 13], [x + 14, FLOOR + 32], [x + 8, WORLD_HEIGHT]]);
    ctx.stroke();
  }
  ctx.fillStyle = '#f1a4bb3d';
  ctx.fillRect(0, FLOOR + 32, WORLD_WIDTH, 1);
  ctx.fillStyle = '#281c4db0';
  ctx.fillRect(0, FLOOR + 33, WORLD_WIDTH, 1.6);
  ctx.fillStyle = '#241a42';
  ctx.fillRect(0, WORLD_HEIGHT - 4, WORLD_WIDTH, 4);
}

function contactShadow(ctx, x, height, width) {
  ctx.save();
  ctx.fillStyle = `rgba(30, 18, 54, ${Math.max(.13, .48 - height * .004)})`;
  ctx.beginPath();
  ctx.ellipse(x, FLOOR + 1, width / 2, 3, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

function drawObstacle(ctx, x, y, hit) {
  if (x < -30 || x > 510) return;
  contactShadow(ctx, x, Math.max(0, FLOOR - y - 14), 29);
  ctx.save();
  ctx.translate(x, y);
  const shade = ctx.createLinearGradient(-7, -13, 9, 15);
  shade.addColorStop(0, '#ffbb9b');
  shade.addColorStop(.46, hit ? '#ff7a66' : '#f47870');
  shade.addColorStop(1, '#a74674');
  ctx.fillStyle = shade;
  ctx.strokeStyle = '#372244';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  path(ctx, [[0, -14], [17, 14], [-17, 14]]);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#ffdbb3';
  ctx.lineWidth = 1.3;
  path(ctx, [[0, -10], [-12, 11], [10, 11]]);
  ctx.stroke();
  ctx.fillStyle = '#ffe4ba';
  ctx.fillRect(-1.5, 0, 3, 6);
  ctx.fillRect(-1.5, 8, 3, 2.3);
  ctx.restore();
}

function drawCube(ctx, x, y, hit, spin) {
  contactShadow(ctx, x, Math.max(0, FLOOR - y - CUBE_SIZE / 2), 34);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin || 0);
  const edge = CUBE_SIZE / 2;
  const shade = ctx.createLinearGradient(-edge, -edge, edge, edge);
  shade.addColorStop(0, hit ? '#ffccc0' : '#fff3a1');
  shade.addColorStop(.47, hit ? '#ff978b' : '#ffd169');
  shade.addColorStop(1, hit ? '#dc5d63' : '#e98c4e');
  ctx.fillStyle = shade;
  ctx.strokeStyle = '#332047';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-edge, -edge, CUBE_SIZE, CUBE_SIZE, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#fff1be';
  ctx.lineWidth = 1.25;
  path(ctx, [[-12, 4], [-12, -9], [-9, -12], [8, -12]]);
  ctx.stroke();
  ctx.fillStyle = '#66364f';
  ctx.fillRect(-8, -6.5, 4.5, 5.5);
  ctx.fillRect(3.5, -6.5, 4.5, 5.5);
  ctx.fillRect(-5, 4.4, 10, 2.3);
  ctx.fillStyle = '#ff8b89';
  ctx.fillRect(-11, 2.2, 3.5, 2.4);
  ctx.fillRect(7.5, 2.2, 3.5, 2.4);
  ctx.restore();
}

export function drawStage(canvas, state = initialStage) {
  if (!canvas) return;
  if (artwork && !artwork.complete) pendingFrames.set(canvas, state);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const time = Number.isFinite(state.time) ? state.time : 0;
  ctx.setTransform(canvas.width / WORLD_WIDTH, 0, 0, canvas.height / WORLD_HEIGHT, 0, 0);
  background(ctx, time);
  ground(ctx, time);
  if (Number.isFinite(state.guideY)) {
    const y = 180 - state.guideY;
    ctx.save();
    ctx.strokeStyle = '#33204fa8';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    path(ctx, [[0, y], [WORLD_WIDTH, y]]);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff2d6';
    ctx.fillRect(7, Math.max(1, y - 21), 65, 17);
    ctx.fillStyle = '#35204f';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText(`y = ${state.guideY}`, 13, Math.max(14, y - 8));
  }
  if (Array.isArray(state.guideObstacles)) {
    for (const point of state.guideObstacles) drawObstacle(ctx, 240 + point.x, 180 - (point.y ?? -102), false);
  }
  if (state.obstacle && state.obstacle.visible !== false) {
    drawObstacle(ctx, 240 + state.obstacle.x, 180 - state.obstacle.y, state.hit);
  }
  if (state.cube && state.cube.visible !== false) {
    drawCube(ctx, 240 + state.cube.x, 180 - state.cube.y, state.hit, state.spin);
  }
  if (state.message) {
    const message = String(state.message).slice(0, 66);
    ctx.font = 'bold 13px Arial, sans-serif';
    const width = Math.min(420, ctx.measureText(message).width + 25);
    const left = (WORLD_WIDTH - width) / 2;
    ctx.fillStyle = '#352155';
    ctx.fillRect(left + 2, 18, width, 27);
    ctx.fillStyle = state.hit ? '#ffd4bf' : '#fff0bd';
    ctx.fillRect(left, 15, width, 27);
    ctx.strokeStyle = '#352155';
    ctx.lineWidth = 1.35;
    ctx.strokeRect(left, 15, width, 27);
    ctx.fillStyle = '#352155';
    ctx.textAlign = 'center';
    ctx.fillText(message, WORLD_WIDTH / 2, 33, width - 14);
    ctx.textAlign = 'start';
  }
}
