(function () {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const stageWrap = document.getElementById("gameStage");
  const touchPad = document.getElementById("touchPad");

  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudStage = document.getElementById("hudStage");
  const hudLives = document.getElementById("hudLives");
  const hudMult = document.getElementById("hudMult");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySub = document.getElementById("overlaySub");
  const overlayStats = document.getElementById("overlayStats");
  const overlayBtn = document.getElementById("overlayBtn");

  const btnPlay = document.getElementById("btnPlay");
  const btnPause = document.getElementById("btnPause");
  const btnRestart = document.getElementById("btnRestart");
  const btnMute = document.getElementById("btnMute");
  const btnFullscreen = document.getElementById("btnFullscreen");

  const W = 800;
  const H = 500;
  const COLS = 10;
  const BRICK_W = 68;
  const BRICK_H = 22;
  const GAP = 6;
  const OFFSET_TOP = 54;
  const OFFSET_LEFT = (W - (COLS * BRICK_W + (COLS - 1) * GAP)) / 2;

  const BASE_PADDLE_W = 112;
  const PADDLE_H = 14;
  const PADDLE_Y = H - 38;
  const PADDLE_SPEED = 590;
  const BALL_R = 7;
  const BASE_SPEED = 315;
  const MAX_LIVES = 5;
  const MAX_BALLS = 6;
  const MAX_MULT = 8;

  const STORAGE_BEST = "block_breaker_best_score_v1";
  const STORAGE_MUTE = "block_breaker_muted_v1";

  const ROW_COLORS = [
    "#ef4444", "#f97316", "#f59e0b", "#22c55e",
    "#06b6d4", "#3b82f6", "#a855f7"
  ];

  // 10 handcrafted stage layouts (10 chars per row)
  // '.' empty, '1' standard, '2' 2-hit, 'E' explosive, 'X' indestructible
  const STAGE_LAYOUTS = [
    [
      "1111111111",
      "1111111111",
      "1111111111",
      "1111111111"
    ],
    [
      "1111111111",
      "1222222221",
      "1111111111",
      "1.111111.1",
      "1111111111"
    ],
    [
      "1111111111",
      "121E11E121",
      "1221111221",
      "1111221111",
      "1111111111"
    ],
    [
      "....22....",
      "...2112...",
      "..21EE12..",
      ".21111112.",
      "..112211..",
      "...1111..."
    ],
    [
      "1111111111",
      "122E22E221",
      "1111111111",
      "X11122111X",
      "1111111111",
      "1.1.11.1.1"
    ],
    [
      "1111..1111",
      "12E1..1E21",
      "1221..1221",
      "1111..1111",
      "2211..1122",
      "X111..111X"
    ],
    [
      "2121212121",
      "1212E21212",
      "2121212121",
      "12X2112X21",
      "1111111111",
      "1122112211"
    ],
    [
      "1111111111",
      "1E222222E1",
      "1211111121",
      "121E22E121",
      "1X111111X1",
      "1111221111",
      "1111111111"
    ],
    [
      "2222EE2222",
      "1111111111",
      "X11222211X",
      "1111EE1111",
      "1221111221",
      "1X112211X1",
      "1111111111"
    ],
    [
      "2E222222E2",
      "2111111112",
      "21X2EE2X12",
      "2121111212",
      "1112222111",
      "1X111111X1",
      "2111111112"
    ]
  ];

  const POWER_TYPES = [
    { id: "M", color: "#3b82f6", label: "M", weight: 28 },
    { id: "W", color: "#22c55e", label: "W", weight: 26 },
    { id: "S", color: "#06b6d4", label: "S", weight: 22 },
    { id: "+", color: "#ec4899", label: "+", weight: 12 },
    { id: "F", color: "#f97316", label: "F", weight: 12 }
  ];

  // State
  let mode = "ready"; // ready | playing | paused | stageclear | gameover
  let score = 0;
  let bestScore = Number(safeGet(STORAGE_BEST)) || 0;
  let muted = safeGet(STORAGE_MUTE) === "1";
  let stage = 1;
  let lives = 3;
  let streak = 0;
  let bricksBrokenInStage = 0;

  let paddle = {
    x: (W - BASE_PADDLE_W) / 2,
    y: PADDLE_Y,
    w: BASE_PADDLE_W,
    h: PADDLE_H
  };

  let balls = [];
  let bricks = [];
  let capsules = [];
  let particles = [];
  let toasts = [];

  let timers = { wide: 0, slow: 0, fire: 0 };
  let keys = { left: false, right: false };
  let inputMode = "mouse"; // mouse | keyboard | touch
  let lastMouseClientX = null;
  let touchActive = false;
  let touchTimer = null;
  let serveAttached = true;
  let lastTime = 0;
  let audioCtx = null;

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {}
  }

  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function setupHiDPI() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensureAudio() {
    if (muted) return;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          audioCtx = new AC();
        } catch (e) {}
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(function () {});
    }
  }

  function tone(freq, dur, type, vol) {
    if (muted || !audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(vol || 0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  // Share of the game box that is on screen (0 to 1)
  function stageVisible() {
    if (document.fullscreenElement) return 1;
    const r = stageWrap.getBoundingClientRect();
    const shown = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    return Math.max(0, shown) / Math.min(r.height, window.innerHeight);
  }

  function pauseIfPlaying() {
    if (mode === "playing") togglePause();
  }

  function updateHUD() {
    setText(hudScore, score.toLocaleString());
    setText(hudBest, bestScore.toLocaleString());
    setText(hudStage, String(stage));
    setText(hudLives, String(lives));
    const mult = Math.min(MAX_MULT, Math.max(1, streak));
    setText(hudMult, mult + "x");
    setText(btnMute, muted ? "Unmute" : "Mute");
    setText(btnPause, mode === "paused" ? "Resume" : "Pause");
  }

  function saveBest() {
    if (score > bestScore) {
      bestScore = score;
      safeSet(STORAGE_BEST, String(bestScore));
    }
  }

  function speedMultiplier() {
    const brickBoost = Math.floor(bricksBrokenInStage / 10) * 0.04;
    const stageBoost = (stage - 1) * 0.06;
    return Math.min(1.6, 1 + brickBoost + stageBoost);
  }

  function currentBallSpeed() {
    return BASE_SPEED * speedMultiplier() * (timers.slow > 0 ? 0.7 : 1);
  }

  function clampPaddle() {
    paddle.x = Math.max(0, Math.min(W - paddle.w, paddle.x));
  }

  function setPaddleFromClientX(clientX, el) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const normX = (clientX - rect.left) / rect.width;
    paddle.x = normX * W - paddle.w / 2;
    clampPaddle();
    if (serveAttached && balls.length > 0) {
      balls[0].x = paddle.x + paddle.w / 2;
    }
  }

  function buildStage(num) {
    const pattern = STAGE_LAYOUTS[(num - 1) % STAGE_LAYOUTS.length];
    bricks = [];
    bricksBrokenInStage = 0;

    for (let r = 0; r < pattern.length; r++) {
      const row = pattern[r];
      for (let c = 0; c < COLS; c++) {
        const ch = row[c];
        if (!ch || ch === ".") continue;
        const x = OFFSET_LEFT + c * (BRICK_W + GAP);
        const y = OFFSET_TOP + r * (BRICK_H + GAP);
        let hp = 1;
        let color = ROW_COLORS[r % ROW_COLORS.length];
        if (ch === "2") {
          hp = 2;
          color = "#94a3b8";
        } else if (ch === "E") {
          hp = 1;
          color = "#f59e0b";
        } else if (ch === "X") {
          hp = 999;
          color = "#475569";
        }
        bricks.push({ r, c, x, y, w: BRICK_W, h: BRICK_H, type: ch, hp, maxHp: hp, color, alive: true });
      }
    }
  }

  function resetPaddleAndServe(clearEffects) {
    if (clearEffects) {
      timers.wide = 0;
      timers.slow = 0;
      timers.fire = 0;
      capsules = [];
    }
    paddle.w = timers.wide > 0 ? BASE_PADDLE_W * 1.5 : BASE_PADDLE_W;
    paddle.x = (W - paddle.w) / 2;
    streak = 0;
    serveAttached = true;
    balls = [{
      x: paddle.x + paddle.w / 2,
      y: paddle.y - BALL_R - 1,
      vx: 0,
      vy: 0,
      r: BALL_R
    }];
  }

  function launchServe() {
    if (!serveAttached || balls.length === 0) return;
    serveAttached = false;
    const angle = (Math.random() * 0.44 - 0.22);
    const sp = currentBallSpeed();
    balls[0].vx = Math.sin(angle) * sp;
    balls[0].vy = -Math.cos(angle) * sp;
    tone(420, 0.08, "triangle", 0.05);
  }

  function showOverlay(title, sub, stats, buttonLabel) {
    overlayTitle.textContent = title;
    overlaySub.textContent = sub;
    overlayStats.textContent = stats || "";
    overlayBtn.textContent = buttonLabel;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function startNewGame() {
    ensureAudio();
    score = 0;
    stage = 1;
    lives = 3;
    particles = [];
    toasts = [];
    buildStage(stage);
    resetPaddleAndServe(true);
    mode = "playing";
    hideOverlay();
    launchServe();
    updateHUD();
  }

  function nextStage() {
    stage += 1;
    buildStage(stage);
    resetPaddleAndServe(true);
    mode = "stageclear";
    showOverlay(
      "Stage " + stage,
      "The ball is a little faster now. Click below or press Space to launch.",
      "Score: " + score.toLocaleString() + "  ·  Lives: " + lives,
      "Start Stage " + stage
    );
    tone(660, 0.14, "sine", 0.07);
    updateHUD();
  }

  function togglePause() {
    if (mode === "playing") {
      mode = "paused";
      showOverlay("Paused", "Press Space or click Resume to jump back in.", "Stage " + stage + "  ·  Score " + score.toLocaleString(), "Resume");
      updateHUD();
    } else if (mode === "paused") {
      mode = "playing";
      hideOverlay();
      updateHUD();
    }
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 55 + Math.random() * 140;
      particles.push({
        x, y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 3,
        color
      });
    }
  }

  function spawnToast(x, y, text, color) {
    toasts.push({ x, y, text, color: color || "#fbbf24", life: 0.9 });
  }

  function maybeDropCapsule(x, y) {
    if (Math.random() > 0.24) return;
    const total = POWER_TYPES.reduce(function (acc, p) { return acc + p.weight; }, 0);
    let roll = Math.random() * total;
    let pick = POWER_TYPES[0];
    for (let i = 0; i < POWER_TYPES.length; i++) {
      roll -= POWER_TYPES[i].weight;
      if (roll <= 0) {
        pick = POWER_TYPES[i];
        break;
      }
    }
    capsules.push({ x, y, w: 28, h: 16, vy: 145, type: pick });
  }

  function awardBrickPoints(b) {
    streak = Math.min(MAX_MULT, streak + 1);
    const base = b.type === "2" ? 20 : (b.type === "E" ? 15 : 10);
    const pts = base * streak;
    score += pts;
    saveBest();
    bricksBrokenInStage += 1;
    if (streak >= 3) {
      spawnToast(b.x + b.w / 2, b.y + b.h / 2, "+" + pts + " (" + streak + "x)", "#fde047");
    }
  }

  function destroyBrick(brick) {
    const queue = [brick];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur.alive || cur.type === "X") continue;
      cur.alive = false;
      cur.hp = 0;
      awardBrickPoints(cur);
      spawnParticles(cur.x + cur.w / 2, cur.y + cur.h / 2, cur.color, cur.type === "E" ? 16 : 7);
      maybeDropCapsule(cur.x + cur.w / 2, cur.y + cur.h / 2);

      if (cur.type === "E") {
        tone(180, 0.22, "sawtooth", 0.08);
        for (let i = 0; i < bricks.length; i++) {
          const nb = bricks[i];
          if (nb.alive && nb.type !== "X" && Math.abs(nb.r - cur.r) <= 1 && Math.abs(nb.c - cur.c) <= 1) {
            queue.push(nb);
          }
        }
      } else {
        tone(280 + streak * 38, 0.07, "triangle", 0.055);
      }
    }
  }

  function applyPowerUp(type) {
    tone(560, 0.12, "sine", 0.07);
    if (type.id === "M") {
      if (serveAttached) launchServe();
      const source = balls[0];
      if (!source) return;
      const sp = currentBallSpeed();
      const baseAng = Math.atan2(source.vx, -source.vy);
      const offsets = [-0.42, 0.42];
      for (let i = 0; i < offsets.length; i++) {
        if (balls.length >= MAX_BALLS) break;
        const ang = Math.max(-1.05, Math.min(1.05, baseAng + offsets[i]));
        balls.push({
          x: source.x,
          y: source.y,
          vx: Math.sin(ang) * sp,
          vy: -Math.abs(Math.cos(ang)) * sp,
          r: BALL_R
        });
      }
      spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "MULTI-BALL!", "#93c5fd");
    } else if (type.id === "W") {
      timers.wide = 12;
      const center = paddle.x + paddle.w / 2;
      paddle.w = BASE_PADDLE_W * 1.5;
      paddle.x = center - paddle.w / 2;
      clampPaddle();
      spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "WIDE PADDLE 12s", "#86efac");
    } else if (type.id === "S") {
      timers.slow = 8;
      spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "SLOW BALL 8s", "#67e8f9");
    } else if (type.id === "+") {
      if (lives < MAX_LIVES) {
        lives += 1;
        spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "+1 LIFE", "#f9a8d4");
      } else {
        score += 100;
        saveBest();
        spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "+100 BONUS", "#fde047");
      }
    } else if (type.id === "F") {
      timers.fire = 6;
      spawnToast(paddle.x + paddle.w / 2, paddle.y - 12, "FIREBALL 6s", "#fdba74");
    }
    updateHUD();
  }

  function normalizeSpeed(ball) {
    const len = Math.hypot(ball.vx, ball.vy);
    if (len < 0.001) return;
    const target = currentBallSpeed();
    ball.vx = (ball.vx / len) * target;
    ball.vy = (ball.vy / len) * target;
  }

  function update(dt) {
    // Keyboard paddle movement (seamlessly starts from current paddle.x)
    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;
    if (moveDir !== 0) {
      inputMode = "keyboard";
      paddle.x += moveDir * PADDLE_SPEED * dt;
      clampPaddle();
    }

    // Effect timers
    if (timers.wide > 0) {
      timers.wide = Math.max(0, timers.wide - dt);
      if (timers.wide === 0) {
        const center = paddle.x + paddle.w / 2;
        paddle.w = BASE_PADDLE_W;
        paddle.x = center - paddle.w / 2;
        clampPaddle();
      }
    }
    if (timers.slow > 0) timers.slow = Math.max(0, timers.slow - dt);
    if (timers.fire > 0) timers.fire = Math.max(0, timers.fire - dt);

    // Keep serve ball attached to paddle
    if (serveAttached && balls.length > 0) {
      balls[0].x = paddle.x + paddle.w / 2;
      balls[0].y = paddle.y - BALL_R - 1;
    } else {
      const steps = 2;
      const subDt = dt / steps;

      for (let s = 0; s < steps; s++) {
        for (let i = balls.length - 1; i >= 0; i--) {
          const ball = balls[i];
          normalizeSpeed(ball);
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Walls
          if (ball.x - ball.r < 0) {
            ball.x = ball.r;
            ball.vx = Math.abs(ball.vx);
            tone(220, 0.04, "sine", 0.03);
          } else if (ball.x + ball.r > W) {
            ball.x = W - ball.r;
            ball.vx = -Math.abs(ball.vx);
            tone(220, 0.04, "sine", 0.03);
          }
          if (ball.y - ball.r < 0) {
            ball.y = ball.r;
            ball.vy = Math.abs(ball.vy);
            tone(240, 0.04, "sine", 0.03);
          }

          // Paddle collision (0 deg center -> 30 deg mid -> 60 deg edge)
          if (
            ball.vy > 0 &&
            ball.y + ball.r >= paddle.y &&
            ball.y - ball.r <= paddle.y + paddle.h &&
            ball.x >= paddle.x - ball.r &&
            ball.x <= paddle.x + paddle.w + ball.r
          ) {
            const hitNorm = Math.max(-1, Math.min(1, (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2)));
            const angle = hitNorm * (60 * Math.PI / 180);
            const sp = currentBallSpeed();
            ball.vx = Math.sin(angle) * sp;
            ball.vy = -Math.cos(angle) * sp;
            ball.y = paddle.y - ball.r - 0.5;
            streak = 0;
            tone(330, 0.055, "triangle", 0.05);
          }

          // Brick collisions
          for (let j = 0; j < bricks.length; j++) {
            const b = bricks[j];
            if (!b.alive) continue;
            const nearestX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
            const nearestY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
            const dx = ball.x - nearestX;
            const dy = ball.y - nearestY;
            if (dx * dx + dy * dy <= ball.r * ball.r) {
              const piercing = timers.fire > 0 && b.type !== "X";
              if (!piercing) {
                const overlapLeft = (ball.x + ball.r) - b.x;
                const overlapRight = (b.x + b.w) - (ball.x - ball.r);
                const overlapTop = (ball.y + ball.r) - b.y;
                const overlapBottom = (b.y + b.h) - (ball.y - ball.r);
                const minX = Math.min(overlapLeft, overlapRight);
                const minY = Math.min(overlapTop, overlapBottom);
                if (minX < minY) {
                  ball.vx = overlapLeft < overlapRight ? -Math.abs(ball.vx) : Math.abs(ball.vx);
                  ball.x += overlapLeft < overlapRight ? -minX : minX;
                } else {
                  ball.vy = overlapTop < overlapBottom ? -Math.abs(ball.vy) : Math.abs(ball.vy);
                  ball.y += overlapTop < overlapBottom ? -minY : minY;
                }
              }

              if (b.type === "X") {
                tone(150, 0.05, "square", 0.03);
              } else if (piercing) {
                destroyBrick(b);
              } else {
                b.hp -= 1;
                if (b.hp <= 0) {
                  destroyBrick(b);
                } else {
                  tone(390, 0.05, "square", 0.04);
                  spawnParticles(ball.x, ball.y, "#cbd5e1", 4);
                }
              }
              if (!piercing) break;
            }
          }

          // Bottom out
          if (ball.y - ball.r > H + 12) {
            balls.splice(i, 1);
          }
        }
      }

      if (balls.length === 0) {
        lives -= 1;
        tone(120, 0.28, "sawtooth", 0.08);
        if (lives <= 0) {
          mode = "gameover";
          saveBest();
          showOverlay(
            "Game Over",
            "Your best score is saved in this browser.",
            "Score: " + score.toLocaleString() + "  ·  Best: " + bestScore.toLocaleString() + "  ·  Stage: " + stage,
            "Play Again"
          );
        } else {
          resetPaddleAndServe(true);
        }
        updateHUD();
        return;
      }
    }

    // Falling capsules
    for (let i = capsules.length - 1; i >= 0; i--) {
      const cap = capsules[i];
      cap.y += cap.vy * dt;
      if (
        cap.y + cap.h / 2 >= paddle.y &&
        cap.y - cap.h / 2 <= paddle.y + paddle.h &&
        cap.x + cap.w / 2 >= paddle.x &&
        cap.x - cap.w / 2 <= paddle.x + paddle.w
      ) {
        applyPowerUp(cap.type);
        capsules.splice(i, 1);
      } else if (cap.y - cap.h > H + 16) {
        capsules.splice(i, 1);
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Toasts
    for (let i = toasts.length - 1; i >= 0; i--) {
      const t = toasts[i];
      t.y -= 28 * dt;
      t.life -= dt;
      if (t.life <= 0) toasts.splice(i, 1);
    }

    // Check stage clear
    let remaining = 0;
    for (let i = 0; i < bricks.length; i++) {
      if (bricks[i].alive && bricks[i].type !== "X") remaining++;
    }
    if (remaining === 0) {
      nextStage();
      return;
    }

    updateHUD();
  }

  function draw() {
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, W, H);

    // Subtle grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Bricks
    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (!b.alive) continue;
      ctx.fillStyle = b.color;
      rrect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();

      if (b.type === "2") {
        ctx.strokeStyle = b.hp === 1 ? "#f8fafc" : "#e2e8f0";
        ctx.lineWidth = 2;
        ctx.stroke();
        if (b.hp === 1) {
          ctx.beginPath();
          ctx.moveTo(b.x + 18, b.y + 2);
          ctx.lineTo(b.x + 30, b.y + 11);
          ctx.lineTo(b.x + 24, b.y + 20);
          ctx.stroke();
        }
      } else if (b.type === "E") {
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = "#451a03";
        ctx.font = "bold 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("E", b.x + b.w / 2, b.y + b.h / 2 + 0.5);
      } else if (b.type === "X") {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(b.x + 6, b.y + 5, 3, 3);
        ctx.fillRect(b.x + b.w - 9, b.y + 5, 3, 3);
        ctx.fillRect(b.x + 6, b.y + b.h - 8, 3, 3);
        ctx.fillRect(b.x + b.w - 9, b.y + b.h - 8, 3, 3);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(b.x + 3, b.y + 2, b.w - 6, 4);
      }
    }

    // Capsules
    for (let i = 0; i < capsules.length; i++) {
      const cap = capsules[i];
      ctx.fillStyle = cap.type.color;
      rrect(cap.x - cap.w / 2, cap.y - cap.h / 2, cap.w, cap.h, 8);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(cap.type.label, cap.x, cap.y + 0.5);
    }

    // Paddle
    const grad = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + paddle.h);
    grad.addColorStop(0, timers.wide > 0 ? "#4ade80" : "#60a5fa");
    grad.addColorStop(1, timers.wide > 0 ? "#16a34a" : "#2563eb");
    ctx.fillStyle = grad;
    rrect(paddle.x, paddle.y, paddle.w, paddle.h, 7);
    ctx.fill();

    // Active effect timer bars under paddle
    let barY = paddle.y + paddle.h + 5;
    const bars = [
      { t: timers.wide, max: 12, color: "#22c55e" },
      { t: timers.slow, max: 8, color: "#06b6d4" },
      { t: timers.fire, max: 6, color: "#f97316" }
    ];
    for (let i = 0; i < bars.length; i++) {
      if (bars[i].t <= 0) continue;
      const bw = (bars[i].t / bars[i].max) * paddle.w;
      ctx.fillStyle = "rgba(148,163,184,0.22)";
      ctx.fillRect(paddle.x, barY, paddle.w, 3);
      ctx.fillStyle = bars[i].color;
      ctx.fillRect(paddle.x, barY, bw, 3);
      barY += 5;
    }

    // Balls
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i];
      ctx.fillStyle = timers.fire > 0 ? "#fb923c" : "#f8fafc";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
      if (timers.fire > 0) {
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Floating score toasts
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (let i = 0; i < toasts.length; i++) {
      const t = toasts[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life / 0.9));
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    // Serve hint
    if (mode === "playing" && serveAttached) {
      ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Click, tap, or press Space to launch", W / 2, H - 72);
    }
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.033);
    lastTime = now;
    if (mode === "playing") update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Synced mouse control across and slightly around the game stage
  window.addEventListener("mousemove", function (e) {
    if (touchActive || mode !== "playing") return;

    if (!document.fullscreenElement) {
      const sRect = stageWrap.getBoundingClientRect();
      if (e.clientY < sRect.top - 80 || e.clientY > sRect.bottom + 80) return;
    }

    // Let held keyboard keys stay in control without mouse jitter fighting back
    if (keys.left || keys.right) {
      lastMouseClientX = e.clientX;
      return;
    }

    const movedDist = lastMouseClientX === null ? 999 : Math.abs(e.clientX - lastMouseClientX);
    if (inputMode === "keyboard" && movedDist < 4) return;
    if (movedDist < 1) return;

    lastMouseClientX = e.clientX;
    inputMode = "mouse";
    setPaddleFromClientX(e.clientX, canvas);
  });

  // Touch & direct click steering on canvas and mobile pad
  [canvas, touchPad].forEach(function (el) {
    el.addEventListener("pointerdown", function (e) {
      ensureAudio();
      if (e.pointerType === "touch") {
        touchActive = true;
        inputMode = "touch";
        clearTimeout(touchTimer);
      } else {
        lastMouseClientX = e.clientX;
        inputMode = "mouse";
      }
      setPaddleFromClientX(e.clientX, el);
      if (mode === "playing" && serveAttached) launchServe();
    });

    el.addEventListener("touchstart", function (e) {
      touchActive = true;
      inputMode = "touch";
      clearTimeout(touchTimer);
      if (e.touches.length > 0 && mode === "playing") {
        setPaddleFromClientX(e.touches[0].clientX, el);
      }
    }, { passive: true });

    el.addEventListener("touchmove", function (e) {
      touchActive = true;
      inputMode = "touch";
      if (e.touches.length > 0 && (mode === "playing" || mode === "ready")) {
        e.preventDefault();
        setPaddleFromClientX(e.touches[0].clientX, el);
      }
    }, { passive: false });

    ["touchend", "touchcancel"].forEach(function (evName) {
      el.addEventListener(evName, function () {
        clearTimeout(touchTimer);
        touchTimer = setTimeout(function () {
          touchActive = false;
        }, 250);
      }, { passive: true });
    });
  });

  // Keyboard controls (synced seamlessly with mouse)
  window.addEventListener("keydown", function (e) {
    const tag = e.target && e.target.tagName ? e.target.tagName : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // While reading further down the page, keys must scroll as normal
    if (stageVisible() < 0.5) return;

    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (e.key === "ArrowLeft" && mode === "playing") e.preventDefault();
      keys.left = true;
      inputMode = "keyboard";
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (e.key === "ArrowRight" && mode === "playing") e.preventDefault();
      keys.right = true;
      inputMode = "keyboard";
    } else if (e.key === " " || e.key === "Enter") {
      if (tag === "A" || tag === "BUTTON") return;
      if (e.repeat) { e.preventDefault(); return; }

      if (mode === "ready" || mode === "gameover") {
        e.preventDefault();
        startNewGame();
      } else if (mode === "playing") {
        e.preventDefault();
        ensureAudio();
        if (serveAttached) {
          launchServe();
        } else {
          togglePause();
        }
      } else if (mode === "paused") {
        e.preventDefault();
        togglePause();
      } else if (mode === "stageclear") {
        e.preventDefault();
        mode = "playing";
        hideOverlay();
        launchServe();
        updateHUD();
      }
    }
  });

  window.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  // Reset held keys if browser tab loses focus
  window.addEventListener("blur", function () {
    keys.left = false;
    keys.right = false;
  });

  // Pause when the tab is hidden or the game is scrolled out of view
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pauseIfPlaying();
  });
  window.addEventListener("scroll", function () {
    if (stageVisible() < 0.25) pauseIfPlaying();
  }, { passive: true });

  // Buttons (blur after click so Space/Arrows immediately control the game)
  function bindBtn(el, handler) {
    el.addEventListener("click", function () {
      el.blur();
      handler();
    });
  }

  bindBtn(btnPlay, function () {
    if (mode === "ready" || mode === "gameover") {
      startNewGame();
    } else if (mode === "paused") {
      togglePause();
    } else if (mode === "stageclear") {
      mode = "playing";
      hideOverlay();
      launchServe();
      updateHUD();
    } else if (mode === "playing" && serveAttached) {
      ensureAudio();
      launchServe();
    }
  });

  bindBtn(overlayBtn, function () {
    ensureAudio();
    if (mode === "ready" || mode === "gameover") {
      startNewGame();
    } else if (mode === "paused") {
      togglePause();
    } else if (mode === "stageclear") {
      mode = "playing";
      hideOverlay();
      launchServe();
      updateHUD();
    }
  });

  bindBtn(btnPause, togglePause);
  bindBtn(btnRestart, startNewGame);

  bindBtn(btnMute, function () {
    muted = !muted;
    safeSet(STORAGE_MUTE, muted ? "1" : "0");
    updateHUD();
  });

  bindBtn(btnFullscreen, function () {
    if (!document.fullscreenElement) {
      if (stageWrap.requestFullscreen) stageWrap.requestFullscreen().catch(function () {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  document.addEventListener("fullscreenchange", function () {
    btnFullscreen.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
  });

  // Initialize
  setupHiDPI();
  window.addEventListener("resize", setupHiDPI);
  buildStage(stage);
  resetPaddleAndServe(true);
  updateHUD();
  requestAnimationFrame(loop);
})();
