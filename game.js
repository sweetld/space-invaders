const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const hud = {
  score: document.getElementById("score"),
  lives: document.getElementById("lives"),
  level: document.getElementById("level"),
};

const config = {
  width: canvas.width,
  height: canvas.height,
  groundY: canvas.height - 56,
  playerWidth: 68,
  playerHeight: 26,
  playerSpeed: 430,
  bulletWidth: 5,
  bulletHeight: 16,
  bulletSpeed: 620,
  enemyBulletSpeed: 280,
  enemyRows: 5,
  enemyCols: 10,
  enemyWidth: 44,
  enemyHeight: 28,
  enemyGapX: 18,
  enemyGapY: 18,
  enemyMarginTop: 90,
  enemyMarginLeft: 120,
  waveDrop: 20,
  maxStars: 55,
};

const keys = new Set();
const stars = Array.from({ length: config.maxStars }, () => ({
  x: Math.random() * config.width,
  y: Math.random() * config.height,
  size: Math.random() * 2 + 1,
  speed: Math.random() * 22 + 8,
}));

const state = {
  player: null,
  bullets: [],
  enemyBullets: [],
  enemies: [],
  barriers: [],
  score: 0,
  lives: 3,
  level: 1,
  enemyDirection: 1,
  enemySpeed: 36,
  enemyFireCooldown: 0,
  shootCooldown: 0,
  gameOver: false,
  winPulse: 0,
  lastTime: 0,
};

function makePlayer() {
  return {
    x: config.width / 2 - config.playerWidth / 2,
    y: config.groundY,
    width: config.playerWidth,
    height: config.playerHeight,
    flash: 0,
  };
}

function makeEnemy(row, col) {
  const tier = row < 1 ? 30 : row < 3 ? 20 : 10;
  return {
    x: config.enemyMarginLeft + col * (config.enemyWidth + config.enemyGapX),
    y: config.enemyMarginTop + row * (config.enemyHeight + config.enemyGapY),
    width: config.enemyWidth,
    height: config.enemyHeight,
    alive: true,
    row,
    col,
    points: tier,
    wobble: Math.random() * Math.PI * 2,
  };
}

function makeBarrier(index) {
  const width = 120;
  const height = 56;
  const gap = (config.width - width * 4) / 5;
  const x = gap + index * (width + gap);
  const y = config.height - 150;
  const cells = [];
  const cols = 12;
  const rows = 6;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cutOut =
        row === rows - 1 && (col < 2 || col > cols - 3) ||
        row === rows - 2 && (col === 0 || col === cols - 1);

      if (!cutOut) {
        cells.push({
          x: x + col * (width / cols),
          y: y + row * (height / rows),
          width: width / cols - 1,
          height: height / rows - 1,
          hp: 3,
        });
      }
    }
  }

  return { x, y, width, height, cells };
}

function resetWave(level = state.level) {
  state.enemies = [];
  for (let row = 0; row < config.enemyRows; row += 1) {
    for (let col = 0; col < config.enemyCols; col += 1) {
      state.enemies.push(makeEnemy(row, col));
    }
  }

  state.enemyDirection = 1;
  state.enemySpeed = 36 + (level - 1) * 10;
  state.enemyFireCooldown = 0.9;
  state.winPulse = 0;
}

function resetGame() {
  state.player = makePlayer();
  state.bullets = [];
  state.enemyBullets = [];
  state.barriers = Array.from({ length: 4 }, (_, index) => makeBarrier(index));
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.gameOver = false;
  state.shootCooldown = 0;
  resetWave(1);
  syncHud();
}

function syncHud() {
  hud.score.textContent = String(state.score);
  hud.lives.textContent = String(state.lives);
  hud.level.textContent = String(state.level);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function overlaps(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function destroyBarrierAt(projectile) {
  for (const barrier of state.barriers) {
    for (const cell of barrier.cells) {
      if (cell.hp > 0 && overlaps(projectile, cell)) {
        cell.hp -= 1;
        return true;
      }
    }
  }
  return false;
}

function firePlayerBullet() {
  if (state.gameOver || state.shootCooldown > 0) {
    return;
  }

  state.bullets.push({
    x: state.player.x + state.player.width / 2 - config.bulletWidth / 2,
    y: state.player.y - config.bulletHeight,
    width: config.bulletWidth,
    height: config.bulletHeight,
    speed: config.bulletSpeed,
  });
  state.shootCooldown = 0.26;
}

function fireEnemyBullet(enemy) {
  state.enemyBullets.push({
    x: enemy.x + enemy.width / 2 - config.bulletWidth / 2,
    y: enemy.y + enemy.height,
    width: config.bulletWidth,
    height: config.bulletHeight,
    speed: config.enemyBulletSpeed + state.level * 16,
  });
}

function getLowestEnemies() {
  const lowestByCol = new Map();

  for (const enemy of state.enemies) {
    if (!enemy.alive) {
      continue;
    }

    const existing = lowestByCol.get(enemy.col);
    if (!existing || enemy.y > existing.y) {
      lowestByCol.set(enemy.col, enemy);
    }
  }

  return [...lowestByCol.values()];
}

function damagePlayer() {
  state.lives -= 1;
  state.player.flash = 0.4;
  syncHud();

  if (state.lives <= 0) {
    state.gameOver = true;
  } else {
    state.player.x = config.width / 2 - config.playerWidth / 2;
    state.bullets = [];
    state.enemyBullets = [];
  }
}

function updatePlayer(delta) {
  let velocity = 0;

  if (keys.has("arrowleft") || keys.has("a")) {
    velocity -= config.playerSpeed;
  }
  if (keys.has("arrowright") || keys.has("d")) {
    velocity += config.playerSpeed;
  }

  state.player.x = clamp(
    state.player.x + velocity * delta,
    20,
    config.width - state.player.width - 20
  );

  state.player.flash = Math.max(0, state.player.flash - delta);
  state.shootCooldown = Math.max(0, state.shootCooldown - delta);
}

function updateStars(delta) {
  for (const star of stars) {
    star.y += star.speed * delta;
    if (star.y > config.height) {
      star.y = -4;
      star.x = Math.random() * config.width;
    }
  }
}

function updateBullets(delta) {
  for (const bullet of state.bullets) {
    bullet.y -= bullet.speed * delta;
  }
  for (const bullet of state.enemyBullets) {
    bullet.y += bullet.speed * delta;
  }

  state.bullets = state.bullets.filter((bullet) => bullet.y + bullet.height >= 0);
  state.enemyBullets = state.enemyBullets.filter((bullet) => bullet.y <= config.height);

  state.bullets = state.bullets.filter((bullet) => {
    if (destroyBarrierAt(bullet)) {
      return false;
    }

    for (const enemy of state.enemies) {
      if (enemy.alive && overlaps(bullet, enemy)) {
        enemy.alive = false;
        state.score += enemy.points;
        syncHud();
        return false;
      }
    }

    return true;
  });

  state.enemyBullets = state.enemyBullets.filter((bullet) => {
    if (destroyBarrierAt(bullet)) {
      return false;
    }

    if (overlaps(bullet, state.player)) {
      damagePlayer();
      return false;
    }

    return true;
  });
}

function updateEnemies(delta) {
  const living = state.enemies.filter((enemy) => enemy.alive);

  if (living.length === 0) {
    state.level += 1;
    syncHud();
    resetWave(state.level);
    return;
  }

  let leftEdge = Infinity;
  let rightEdge = -Infinity;

  for (const enemy of living) {
    enemy.x += state.enemyDirection * state.enemySpeed * delta;
    enemy.wobble += delta * 3;
    leftEdge = Math.min(leftEdge, enemy.x);
    rightEdge = Math.max(rightEdge, enemy.x + enemy.width);
  }

  if (rightEdge >= config.width - 24 || leftEdge <= 24) {
    state.enemyDirection *= -1;
    for (const enemy of living) {
      enemy.y += config.waveDrop;
      if (enemy.y + enemy.height >= state.player.y) {
        state.gameOver = true;
      }
    }
  }

  if (living.length <= 14) {
    state.enemySpeed = 72 + state.level * 14;
  }
  if (living.length <= 6) {
    state.enemySpeed = 118 + state.level * 18;
  }

  state.enemyFireCooldown -= delta;
  if (state.enemyFireCooldown <= 0) {
    const shooters = getLowestEnemies();
    if (shooters.length > 0) {
      const shooter = shooters[Math.floor(Math.random() * shooters.length)];
      fireEnemyBullet(shooter);
    }

    const baseCooldown = Math.max(0.34, 1.05 - state.level * 0.08);
    state.enemyFireCooldown = baseCooldown + Math.random() * 0.35;
  }
}

function pruneBarrierCells() {
  for (const barrier of state.barriers) {
    barrier.cells = barrier.cells.filter((cell) => cell.hp > 0);
  }
}

function update(delta) {
  if (state.gameOver) {
    state.winPulse += delta;
    return;
  }

  updateStars(delta);
  updatePlayer(delta);
  updateBullets(delta);
  updateEnemies(delta);
  pruneBarrierCells();
  state.winPulse += delta;
}

function drawBackdrop() {
  const gradient = ctx.createLinearGradient(0, 0, 0, config.height);
  gradient.addColorStop(0, "#051019");
  gradient.addColorStop(1, "#010509");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, config.width, config.height);

  for (const star of stars) {
    ctx.fillStyle = `rgba(230, 255, 244, ${0.25 + star.size * 0.18})`;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }

  const horizon = ctx.createLinearGradient(0, config.height - 120, 0, config.height);
  horizon.addColorStop(0, "rgba(0, 0, 0, 0)");
  horizon.addColorStop(1, "rgba(126, 224, 197, 0.08)");
  ctx.fillStyle = horizon;
  ctx.fillRect(0, config.height - 120, config.width, 120);
}

function drawPlayer() {
  const { player } = state;
  const flash = state.player.flash > 0 ? Math.sin(state.player.flash * 40) > 0 : false;
  ctx.save();
  ctx.translate(player.x, player.y);

  ctx.fillStyle = flash ? "#ffffff" : "#7ee0c5";
  ctx.beginPath();
  ctx.moveTo(player.width / 2, 0);
  ctx.lineTo(player.width, player.height);
  ctx.lineTo(player.width * 0.76, player.height);
  ctx.lineTo(player.width * 0.64, player.height * 0.58);
  ctx.lineTo(player.width * 0.36, player.height * 0.58);
  ctx.lineTo(player.width * 0.24, player.height);
  ctx.lineTo(0, player.height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f4ffe4";
  ctx.fillRect(player.width / 2 - 5, -12, 10, 14);
  ctx.restore();
}

function drawEnemy(enemy) {
  const bob = Math.sin(enemy.wobble) * 2;
  ctx.save();
  ctx.translate(enemy.x, enemy.y + bob);

  const colors = ["#ff8a5b", "#ffe65a", "#9cfb6b", "#7ee0c5", "#7ee0c5"];
  ctx.fillStyle = colors[enemy.row] || "#7ee0c5";
  ctx.beginPath();
  ctx.rect(6, 6, enemy.width - 12, enemy.height - 12);
  ctx.fill();

  ctx.fillRect(0, 10, 8, 10);
  ctx.fillRect(enemy.width - 8, 10, 8, 10);
  ctx.fillRect(10, 0, enemy.width - 20, 6);
  ctx.fillRect(10, enemy.height - 6, 6, 6);
  ctx.fillRect(enemy.width - 16, enemy.height - 6, 6, 6);

  ctx.fillStyle = "#07131d";
  ctx.fillRect(12, 12, 6, 6);
  ctx.fillRect(enemy.width - 18, 12, 6, 6);
  ctx.restore();
}

function drawBarriers() {
  for (const barrier of state.barriers) {
    for (const cell of barrier.cells) {
      const alpha = 0.3 + cell.hp * 0.2;
      ctx.fillStyle = `rgba(126, 224, 197, ${alpha})`;
      ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
    }
  }
}

function drawBullets() {
  ctx.fillStyle = "#f4ffe4";
  for (const bullet of state.bullets) {
    ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
  }

  ctx.fillStyle = "#ff5577";
  for (const bullet of state.enemyBullets) {
    ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
  }
}

function drawGround() {
  ctx.strokeStyle = "rgba(126, 224, 197, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, config.groundY + config.playerHeight + 16);
  ctx.lineTo(config.width - 16, config.groundY + config.playerHeight + 16);
  ctx.stroke();
}

function drawOverlay() {
  ctx.save();
  ctx.fillStyle = "rgba(1, 6, 10, 0.72)";
  ctx.fillRect(0, 0, config.width, config.height);

  ctx.textAlign = "center";
  ctx.fillStyle = "#f4ffe4";
  ctx.font = '700 54px Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif';
  ctx.fillText("GAME OVER", config.width / 2, config.height / 2 - 36);

  ctx.fillStyle = "#8ab9a8";
  ctx.font = '500 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`Final score: ${state.score}`, config.width / 2, config.height / 2 + 8);

  const blink = Math.sin(state.winPulse * 4) > 0 ? 1 : 0.35;
  ctx.fillStyle = `rgba(232, 255, 116, ${blink})`;
  ctx.fillText("Press Enter to restart", config.width / 2, config.height / 2 + 52);
  ctx.restore();
}

function render() {
  drawBackdrop();
  drawGround();
  drawBarriers();

  for (const enemy of state.enemies) {
    if (enemy.alive) {
      drawEnemy(enemy);
    }
  }

  drawBullets();
  drawPlayer();

  if (state.gameOver) {
    drawOverlay();
  }
}

function frame(timestamp) {
  const delta = Math.min(0.033, (timestamp - state.lastTime) / 1000 || 0);
  state.lastTime = timestamp;

  update(delta);
  render();
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (["arrowleft", "arrowright", " ", "enter"].includes(key) || key === "a" || key === "d") {
    event.preventDefault();
  }

  keys.add(key);

  if (key === " " && !event.repeat) {
    firePlayerBullet();
  }

  if (key === "enter" && state.gameOver) {
    resetGame();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

resetGame();
requestAnimationFrame(frame);
