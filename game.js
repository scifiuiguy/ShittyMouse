(() => {
  const TOTAL_ROUNDS = 10;
  const MAX_SCORE = 1000;
  const PATH_SEGMENTS = 50;
  const COOKIE_KEY = "shittyMouseBestMs";
  const SCORE_COOKIE_KEY = "shittyMouseBestScore";
  const PLAY_COUNT_MIN = 1000;
  const PLAY_HINT = "DRAG THE GEM ALONG THE DOTTED LINE TO THE DROP ZONE.";
  const ANGLE_SENS = 0.14;
  const MAG_SENS = 1.05;
  const SLIDE_SENS = 1.2;
  const TOKEN_SIZE = 64;
  const TARGET_SIZE = 108;
  const EDGE_PAD = 16;

  const cursorEl = document.getElementById("cursor");
  const tokenEl = document.getElementById("token");
  const targetEl = document.getElementById("target");
  const timerEl = document.getElementById("timer");
  const scoreEl = document.getElementById("score");
  const startOverlay = document.getElementById("start-overlay");
  const completeOverlay = document.getElementById("complete-overlay");
  const startBtn = document.getElementById("start-btn");
  const retryBtn = document.getElementById("retry-btn");
  const tortureBtn = document.getElementById("torture-btn");
  const shareOverlay = document.getElementById("share-overlay");
  const shareCloseBtn = document.getElementById("share-close-btn");
  const shareStatusEl = document.getElementById("share-status");
  const creatorLinks = [...document.querySelectorAll(".created-link")];
  const shareLinks = [...document.querySelectorAll(".share-link")];
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const startOverBtn = document.getElementById("start-over-btn");
  const finalTimeEl = document.getElementById("final-time");
  const bestTimeEl = document.getElementById("best-time");
  const bestScoreEl = document.getElementById("best-score");
  const playCountEl = document.getElementById("play-count");
  const hintEl = document.getElementById("hint");
  const pathGuideEl = document.getElementById("path-guide");
  const pathLineEl = document.getElementById("path-line");
  const finalScoreEl = document.getElementById("final-score");
  const guidesEl = document.getElementById("guides");
  const guideClipRect = document.getElementById("guide-clip-rect");
  const angleArcEl = document.getElementById("angle-arc");
  const angleArrowEl = document.getElementById("angle-arrow");
  const angleLabelEl = document.getElementById("angle-label");
  const reachLabelEl = document.getElementById("reach-label");
  const anchorLineEl = document.getElementById("anchor-line");
  const magnitudeArrowEl = document.getElementById("magnitude-arrow");
  const GREY = [216, 216, 216];
  const GREEN = [46, 220, 78];
  const RED = [230, 54, 54];
  const YELLOW = [255, 214, 48];
  const PATH_GREY_PX = 12;
  const PATH_YELLOW_PX = 26;
  const PATH_RED_PX = 44;
  const ROUND_TIME_GRACE_S = 5;
  const ROUND_TIME_FLOOR_S = 15;
  const ROUND_TIME_FLOOR = 0.1;
  const STEADY_MS = 250;
  const Y_TINT_DEADZONE = 10;
  const Y_TINT_FULL = 48;
  const X_TINT_DEADZONE = 2;
  const X_TINT_FULL = 10;
  const Y_NOISE = 1.5;
  const X_NOISE = 0.28;
  const ACCUM_LEAK_S = 0.18;

  const state = {
    angleDeg: 90,
    magnitude: 0,
    cursorX: 0,
    cursorY: 0,
    playing: false,
    locked: false,
    releasedLock: false,
    captureWanted: true,
    dragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    score: 0,
    roundsCompleted: 0,
    timerRunning: false,
    startMs: 0,
    elapsedMs: 0,
    tokenX: 0,
    tokenY: 0,
    targetX: 0,
    targetY: 0,
    mouseDown: false,
    yTint: 0,
    xTint: 0,
    yDir: 0,
    xDir: 0,
    yAccum: 0,
    xAccum: 0,
    lastYMoveMs: 0,
    lastXMoveMs: 0,
    lastYActivityMs: 0,
    lastXActivityMs: 0,
    lastGuideMs: 0,
    pathX1: 0,
    pathY1: 0,
    pathX2: 0,
    pathY2: 0,
    pathTint: 0,
    pathAwarded: 0,
    roundPoints: 0,
    roundClockRunning: false,
    roundClockStartMs: 0,
  };

  function viewSize() {
    const rect = document.getElementById("app").getBoundingClientRect();
    return {
      w: rect.width || window.innerWidth,
      h: rect.height || window.innerHeight,
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function maxMagnitude(angleDeg, w, h) {
    const rad = degToRad(angleDeg);
    const ax = w / 2;
    const ay = h;
    const dx = -Math.cos(rad);
    const dy = -Math.sin(rad);
    let maxT = Infinity;

    if (dx < -1e-9) maxT = Math.min(maxT, (0 - ax) / dx);
    if (dx > 1e-9) maxT = Math.min(maxT, (w - ax) / dx);
    if (dy < -1e-9) maxT = Math.min(maxT, (0 - ay) / dy);

    return Math.max(0, maxT);
  }

  function polarPoint(angleDeg, magnitude, w, h) {
    const rad = degToRad(angleDeg);
    return {
      x: w / 2 + magnitude * -Math.cos(rad),
      y: h + magnitude * -Math.sin(rad),
    };
  }

  function syncPolarFromCursor() {
    const { w, h } = viewSize();
    const dx = state.cursorX - w / 2;
    const dy = h - state.cursorY;
    state.magnitude = Math.hypot(dx, dy);
    state.angleDeg = clamp((Math.atan2(dy, -dx) * 180) / Math.PI, 0, 180);
  }

  function applyCursor() {
    const { w, h } = viewSize();
    // Side edges never freeze the aim angle. Only the 0°/180° bottom limits do.
    state.angleDeg = clamp(state.angleDeg, 0, 180);
    const maxMag = maxMagnitude(state.angleDeg, w, h);
    state.magnitude = clamp(state.magnitude, 0, maxMag);

    const point = polarPoint(state.angleDeg, state.magnitude, w, h);
    state.cursorX = clamp(point.x, 0, w);
    state.cursorY = clamp(point.y, 0, h);
    if (state.cursorX !== point.x || state.cursorY !== point.y) {
      syncPolarFromCursor();
    }
    // The anchor is the bottom-center of the playfield, so the cursor never
    // travels below that baseline or past a 180° sweep.
    state.cursorY = Math.min(state.cursorY, h);
    state.angleDeg = clamp(state.angleDeg, 0, 180);

    placeCursorEl();
  }

  function slideDownVerticalEdge(edgeX, remainingX) {
    const { h } = viewSize();
    const slide = Math.min(Math.abs(remainingX) * SLIDE_SENS, h - state.cursorY);
    state.cursorX = edgeX;
    state.cursorY = Math.min(h, state.cursorY + slide);
    syncPolarFromCursor();
    placeCursorEl();
    return slide / SLIDE_SENS;
  }

  function applyMouseDelta(movementX, movementY) {
    const { w, h } = viewSize();
    const previousAngle = state.angleDeg;
    state.magnitude = Math.max(0, state.magnitude + -movementY * MAG_SENS);
    applyCursor();

    if (movementX !== 0) {
      const dir = Math.sign(movementX);
      let budget = Math.abs(movementX);

      while (budget > 1e-4) {
        const atBottom = state.cursorY >= h - 0.05;
        const onLeft = state.cursorX <= 0.05;
        const onRight = state.cursorX >= w - 0.05;

        // X only clamps after the cursor has reached the bottom corner.
        if (atBottom && ((dir < 0 && onLeft) || (dir > 0 && onRight))) break;
        if (atBottom && ((dir < 0 && state.angleDeg <= 0) || (dir > 0 && state.angleDeg >= 180))) break;

        if (!atBottom && ((onLeft && dir < 0) || (onRight && dir > 0))) {
          budget -= slideDownVerticalEdge(onLeft ? 0 : w, dir * budget);
          continue;
        }

        const step = Math.min(budget, 1);
        const nextAngle = clamp(state.angleDeg + dir * step * ANGLE_SENS, 0, 180);
        if (nextAngle === state.angleDeg) break;
        state.angleDeg = nextAngle;
        applyCursor();
        budget -= step;
      }
    }

    noteAngleMotion(previousAngle);
  }

  function placeCursorEl() {
    const { w, h } = viewSize();
    state.cursorX = clamp(state.cursorX, 0, w);
    state.cursorY = clamp(state.cursorY, 0, h);
    // Keep the arrow tip locked to the true cursor point. The art stays
    // unmirrored and upright, including near the right and bottom edges.
    cursorEl.style.transformOrigin = "6px 4px";
    cursorEl.style.transform = `translate(${state.cursorX - 6}px, ${state.cursorY - 4}px) scale(1, 1)`;
    cursorEl.dataset.x = String(state.cursorX);
    cursorEl.dataset.y = String(state.cursorY);
    renderGuides();
  }

  function mixColor(from, to, t) {
    return from.map((channel, i) => Math.round(channel + (to[i] - channel) * t));
  }

  function tintColor(tint) {
    if (tint >= 0) return mixColor(GREY, GREEN, tint);
    return mixColor(GREY, RED, -tint);
  }

  function rgb(color) {
    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  }

  function axisLabel(tint, axis) {
    if (tint > 0.01) return `+${axis}`;
    if (tint < -0.01) return `-${axis}`;
    return axis;
  }

  function setGuidesVisible(visible) {
    guidesEl.classList.toggle("is-visible", visible);
  }

  function addAxisAccum(current, delta) {
    if (current !== 0 && Math.sign(delta) !== Math.sign(current)) return delta;
    return current + delta;
  }

  function tintTarget(accum, deadzone, full) {
    const mag = Math.abs(accum);
    if (mag <= deadzone) return 0;
    const strength = Math.min(1, (mag - deadzone) / (full - deadzone));
    return Math.sign(accum) * strength;
  }

  function noteAxisMotion(movementY) {
    if (Math.abs(movementY) < Y_NOISE) return;
    // Mouse up increases reach, so that is +Y and lerps toward green.
    state.yAccum = addAxisAccum(state.yAccum, -movementY);
    state.lastYActivityMs = performance.now();
    const target = tintTarget(state.yAccum, Y_TINT_DEADZONE, Y_TINT_FULL);
    if (target === 0) return;
    state.yDir = Math.sign(target);
    state.lastYMoveMs = performance.now();
  }

  function noteAngleMotion(previousAngle) {
    const delta = state.angleDeg - previousAngle;
    if (Math.abs(delta) < X_NOISE) return;
    state.xAccum = addAxisAccum(state.xAccum, delta);
    state.lastXActivityMs = performance.now();
    const target = tintTarget(state.xAccum, X_TINT_DEADZONE, X_TINT_FULL);
    if (target === 0) return;
    state.xDir = Math.sign(target);
    state.lastXMoveMs = performance.now();
  }

  function updateTint(current, target, lastMoveMs, now, dt) {
    const elapsed = now - lastMoveMs;
    if (Math.abs(target) > 0.001 && elapsed < 120) {
      return current + (target - current) * Math.min(1, dt * 28);
    }
    // Hold the tint until the axis has been steady for a quarter second, then fade to grey.
    if (elapsed < STEADY_MS) return current;
    const step = dt / 0.35;
    if (current > 0) return Math.max(0, current - step);
    if (current < 0) return Math.min(0, current + step);
    return 0;
  }

  function openArrowPath(tipX, tipY, dirX, dirY, size) {
    const length = Math.hypot(dirX, dirY);
    if (length < 1e-6) return "";
    const backX = -dirX / length;
    const backY = -dirY / length;
    const diag = Math.SQRT1_2;
    const leftX = backX * diag - backY * diag;
    const leftY = backX * diag + backY * diag;
    const rightX = backX * diag + backY * diag;
    const rightY = -backX * diag + backY * diag;
    return [
      `M ${tipX + leftX * size} ${tipY + leftY * size}`,
      `L ${tipX} ${tipY}`,
      `L ${tipX + rightX * size} ${tipY + rightY * size}`,
    ].join(" ");
  }

  function renderGuides() {
    if (!state.playing) {
      setGuidesVisible(false);
      return;
    }
    const { w, h } = viewSize();
    setGuidesVisible(true);
    guidesEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
    guideClipRect.setAttribute("width", String(w));
    guideClipRect.setAttribute("height", String(h));

    const ax = w / 2;
    const ay = h;
    const yColor = rgb(tintColor(state.yTint));
    const xColor = rgb(tintColor(state.xTint));
    const magDx = state.cursorX - ax;
    const magDy = state.cursorY - ay;
    const magLen = Math.hypot(magDx, magDy);

    const magEndDist = magLen * 0.8;
    const magEndX = magLen > 0 ? ax + (magDx / magLen) * magEndDist : ax;
    const magEndY = magLen > 0 ? ay + (magDy / magLen) * magEndDist : ay;
    anchorLineEl.setAttribute("x1", String(ax));
    anchorLineEl.setAttribute("y1", String(ay));
    anchorLineEl.setAttribute("x2", String(magEndX));
    anchorLineEl.setAttribute("y2", String(magEndY));
    anchorLineEl.style.stroke = yColor;

    if (magLen < 8) {
      magnitudeArrowEl.setAttribute("d", "");
    } else {
      magnitudeArrowEl.setAttribute("d", openArrowPath(magEndX, magEndY, magDx, magDy, 12));
    }
    magnitudeArrowEl.style.stroke = yColor;

    if (magLen < 18) {
      reachLabelEl.textContent = "";
    } else {
      const along = magEndDist * 0.6;
      const px = ax + (magDx / magLen) * along;
      const py = ay + (magDy / magLen) * along;
      const ux = magDx / magLen;
      const uy = magDy / magLen;
      // The angle label sits on the arc side, so the Y label goes on the opposite side.
      reachLabelEl.setAttribute("x", String(px - uy * 26));
      reachLabelEl.setAttribute("y", String(py + ux * 26));
      reachLabelEl.textContent = axisLabel(state.yTint, "Y");
    }
    reachLabelEl.style.fill = yColor;

    // The angle arc sits at 40% of reach, halfway along the 80% magnitude line.
    const radius = Math.max(0, state.magnitude * 0.4);
    if (radius < 1 || state.angleDeg < 0.5) {
      angleArcEl.setAttribute("d", "");
      angleArrowEl.setAttribute("d", "");
      angleLabelEl.textContent = "";
    } else {
      const start = polarPoint(0, radius, w, h);
      const arcLength = radius * degToRad(state.angleDeg);
      const shyPx = 12;
      const tipAngle = arcLength > shyPx
        ? state.angleDeg - (shyPx / radius) * (180 / Math.PI)
        : state.angleDeg;
      const tip = polarPoint(Math.max(0.5, tipAngle), radius, w, h);
      angleArcEl.setAttribute(
        "d",
        `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${tip.x} ${tip.y}`
      );

      if (arcLength < 28) {
        angleArrowEl.setAttribute("d", "");
      } else {
        const tipRad = degToRad(Math.max(0.5, tipAngle));
        // Tangent of the arc as the angle increases toward the magnitude line.
        const tanX = Math.sin(tipRad);
        const tanY = -Math.cos(tipRad);
        angleArrowEl.setAttribute("d", openArrowPath(tip.x, tip.y, tanX, tanY, 12));
      }

      const label = polarPoint(state.angleDeg * 0.5, Math.max(18, radius - 22), w, h);
      // Nudge the longer X label off the arc so the stroke stays visible.
      angleLabelEl.setAttribute("x", String(label.x + 20));
      angleLabelEl.setAttribute("y", String(label.y + 16));
      angleLabelEl.textContent = `${axisLabel(state.xTint, "X")}: ${Math.round(state.angleDeg)}°`;
    }
    angleArcEl.style.stroke = xColor;
    angleArrowEl.style.stroke = xColor;
    angleLabelEl.style.fill = xColor;
  }

  function resetCursorHome() {
    const { h } = viewSize();
    state.angleDeg = 90;
    state.magnitude = h * 0.5;
    applyCursor();
  }

  function formatTime(ms) {
    const total = Math.max(0, ms);
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const hundredths = Math.floor((total % 1000) / 10);
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
  }

  function readBestMs() {
    const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_KEY}=([^;]*)`));
    if (!match) return null;
    const value = Number(decodeURIComponent(match[1]));
    return Number.isFinite(value) ? value : null;
  }

  function writeBestMs(ms) {
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365 * 5).toUTCString();
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(String(ms))}; expires=${expires}; path=/; SameSite=Lax`;
  }

  function readBestScore() {
    const match = document.cookie.match(new RegExp(`(?:^|; )${SCORE_COOKIE_KEY}=([^;]*)`));
    if (!match) return null;
    const value = Number(decodeURIComponent(match[1]));
    return Number.isFinite(value) ? value : null;
  }

  function writeBestScore(score) {
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365 * 5).toUTCString();
    document.cookie = `${SCORE_COOKIE_KEY}=${encodeURIComponent(String(score))}; expires=${expires}; path=/; SameSite=Lax`;
  }

  function formatPlayCount(count) {
    return Math.max(0, Math.floor(count)).toLocaleString("en-US");
  }

  function renderPlayCount(count) {
    if (!Number.isFinite(count) || count <= PLAY_COUNT_MIN) {
      playCountEl.hidden = true;
      playCountEl.textContent = "";
      return;
    }
    playCountEl.hidden = false;
    playCountEl.textContent = `SHITTY MOUSE HAS BEEN PLAYED ${formatPlayCount(count)} TIMES.`;
  }

  function supabaseConfig() {
    const config = window.SHITTY_MOUSE_SUPABASE || {};
    const url = String(config.url || "").replace(/\/$/, "");
    const key = String(config.publishableKey || "");
    if (!url || !key) return null;
    return { url, key };
  }

  async function callPlayCountRpc(fnName) {
    const config = supabaseConfig();
    if (!config) return null;
    const response = await fetch(`${config.url}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        apikey: config.key,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (!response.ok) return null;
    const value = await response.json();
    const count = Number(value);
    return Number.isFinite(count) ? count : null;
  }

  async function recordCompletedPlay() {
    try {
      const counted = await callPlayCountRpc("increment_play_count");
      if (counted != null) {
        renderPlayCount(counted);
        return;
      }
      renderPlayCount(await callPlayCountRpc("get_play_count"));
    } catch (_error) {
      playCountEl.hidden = true;
    }
  }

  function pointInRect(x, y, rx, ry, rw, rh) {
    return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function tokenCenter() {
    return {
      x: state.tokenX + TOKEN_SIZE / 2,
      y: state.tokenY + TOKEN_SIZE / 2,
    };
  }

  function targetCenter() {
    return {
      x: state.targetX + TARGET_SIZE / 2,
      y: state.targetY + TARGET_SIZE / 2,
    };
  }

  function lockPathFromPieces() {
    const gem = tokenCenter();
    const drop = targetCenter();
    state.pathX1 = gem.x;
    state.pathY1 = gem.y;
    state.pathX2 = drop.x;
    state.pathY2 = drop.y;
    state.pathTint = 0;
    state.pathAwarded = 0;
    state.roundPoints = 0;
    state.roundClockRunning = false;
    state.roundClockStartMs = 0;
  }

  function pathMetrics() {
    const dx = state.pathX2 - state.pathX1;
    const dy = state.pathY2 - state.pathY1;
    const lenSq = dx * dx + dy * dy;
    const gem = tokenCenter();
    if (lenSq < 1e-6) {
      return { t: 1, dist: 0 };
    }
    const t = clamp(((gem.x - state.pathX1) * dx + (gem.y - state.pathY1) * dy) / lenSq, 0, 1);
    const px = state.pathX1 + dx * t;
    const py = state.pathY1 + dy * t;
    return { t, dist: Math.hypot(gem.x - px, gem.y - py) };
  }

  function pathTintTarget(dist) {
    if (dist <= PATH_GREY_PX) return 0;
    if (dist <= PATH_YELLOW_PX) {
      return 0.5 * ((dist - PATH_GREY_PX) / (PATH_YELLOW_PX - PATH_GREY_PX));
    }
    if (dist >= PATH_RED_PX) return 1;
    return 0.5 + 0.5 * ((dist - PATH_YELLOW_PX) / (PATH_RED_PX - PATH_YELLOW_PX));
  }

  function pathColor(tint) {
    const onLine = state.dragging ? GREEN : GREY;
    if (tint <= 0.5) return mixColor(onLine, YELLOW, tint / 0.5);
    return mixColor(YELLOW, RED, (tint - 0.5) / 0.5);
  }

  function pathSegmentPoints(dist) {
    if (dist <= PATH_GREY_PX) return 2;
    if (dist <= PATH_YELLOW_PX) return 1;
    return 0;
  }

  function awardPathProgress(forceComplete) {
    if (!state.playing) return;
    const { t, dist } = pathMetrics();
    const reached = forceComplete ? PATH_SEGMENTS : Math.min(PATH_SEGMENTS, Math.floor(t * PATH_SEGMENTS));
    const points = pathSegmentPoints(dist);
    while (state.pathAwarded < reached) {
      state.roundPoints += points;
      setScore(state.score + points);
      state.pathAwarded += 1;
    }
  }

  function roundElapsedMs() {
    if (!state.roundClockRunning) return 0;
    return performance.now() - state.roundClockStartMs;
  }

  function timeMultiplier(ms) {
    const seconds = ms / 1000;
    if (seconds <= ROUND_TIME_GRACE_S) return 1;
    if (seconds >= ROUND_TIME_FLOOR_S) return ROUND_TIME_FLOOR;
    const t = (seconds - ROUND_TIME_GRACE_S) / (ROUND_TIME_FLOOR_S - ROUND_TIME_GRACE_S);
    return 1 - t * (1 - ROUND_TIME_FLOOR);
  }

  function applyRoundTimePenalty() {
    const scaled = Math.round(state.roundPoints * timeMultiplier(roundElapsedMs()));
    setScore(state.score - state.roundPoints + scaled);
    state.roundPoints = 0;
    state.roundClockRunning = false;
  }

  function setPathGuideVisible(visible) {
    pathGuideEl.classList.toggle("is-visible", visible);
  }

  function renderPathGuide() {
    if (!state.playing) {
      setPathGuideVisible(false);
      return;
    }
    const { w, h } = viewSize();
    setPathGuideVisible(true);
    pathGuideEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
    pathLineEl.setAttribute("x1", String(state.pathX1));
    pathLineEl.setAttribute("y1", String(state.pathY1));
    pathLineEl.setAttribute("x2", String(state.pathX2));
    pathLineEl.setAttribute("y2", String(state.pathY2));
    pathLineEl.style.stroke = rgb(pathColor(state.pathTint));
  }

  function spawnRound() {
    const { w, h } = viewSize();
    const minDist = h * 0.5;
    const minX = EDGE_PAD;
    const maxTokenX = w - TOKEN_SIZE - EDGE_PAD;
    const maxTargetX = w - TARGET_SIZE - EDGE_PAD;
    const minY = 110;
    const maxTokenY = h - TOKEN_SIZE - EDGE_PAD;
    const maxTargetY = h - TARGET_SIZE - EDGE_PAD;

    let placed = false;
    for (let i = 0; i < 400; i += 1) {
      const tokenX = randomRange(minX, Math.max(minX, maxTokenX));
      const tokenY = randomRange(minY, Math.max(minY, maxTokenY));
      const targetX = randomRange(minX, Math.max(minX, maxTargetX));
      const targetY = randomRange(minY, Math.max(minY, maxTargetY));
      const tokenCx = tokenX + TOKEN_SIZE / 2;
      const tokenCy = tokenY + TOKEN_SIZE / 2;
      const targetCx = targetX + TARGET_SIZE / 2;
      const targetCy = targetY + TARGET_SIZE / 2;
      const dist = Math.hypot(targetCx - tokenCx, targetCy - tokenCy);
      const overlap = rectsOverlap(tokenX, tokenY, TOKEN_SIZE, TOKEN_SIZE, targetX, targetY, TARGET_SIZE, TARGET_SIZE);
      if (dist >= minDist && !overlap) {
        state.tokenX = tokenX;
        state.tokenY = tokenY;
        state.targetX = targetX;
        state.targetY = targetY;
        placed = true;
        break;
      }
    }

    if (!placed) {
      state.tokenX = EDGE_PAD;
      state.tokenY = minY;
      state.targetX = Math.max(EDGE_PAD, w - TARGET_SIZE - EDGE_PAD);
      state.targetY = Math.max(minY, h - TARGET_SIZE - EDGE_PAD);
    }

    tokenEl.hidden = false;
    targetEl.hidden = false;
    tokenEl.classList.remove("dragging");
    targetEl.classList.remove("ready");
    renderPieces();
    lockPathFromPieces();
    renderPathGuide();
  }

  function renderPieces() {
    tokenEl.style.left = `${state.tokenX}px`;
    tokenEl.style.top = `${state.tokenY}px`;
    targetEl.style.left = `${state.targetX}px`;
    targetEl.style.top = `${state.targetY}px`;
  }

  function setScore(value) {
    state.score = clamp(value, 0, MAX_SCORE);
    scoreEl.textContent = `${state.score}/${MAX_SCORE}`;
  }

  function setTimerDisplay(ms) {
    timerEl.textContent = formatTime(ms);
  }

  function startTimerIfNeeded() {
    if (state.timerRunning) return;
    state.timerRunning = true;
    state.startMs = performance.now() - state.elapsedMs;
  }

  function currentElapsed() {
    if (!state.timerRunning) return state.elapsedMs;
    return performance.now() - state.startMs;
  }

  function tick(now) {
    if (state.timerRunning) {
      state.elapsedMs = currentElapsed();
      setTimerDisplay(state.elapsedMs);
    }
    const dt = state.lastGuideMs ? Math.min(0.05, (now - state.lastGuideMs) / 1000) : 0.016;
    state.lastGuideMs = now;
    const leak = Math.exp(-dt / ACCUM_LEAK_S);
    if (now - state.lastYActivityMs > 80) state.yAccum *= leak;
    if (now - state.lastXActivityMs > 80) state.xAccum *= leak;
    if (now - state.lastYActivityMs >= STEADY_MS) state.yAccum = 0;
    if (now - state.lastXActivityMs >= STEADY_MS) state.xAccum = 0;
    const yTarget = tintTarget(state.yAccum, Y_TINT_DEADZONE, Y_TINT_FULL);
    const xTarget = tintTarget(state.xAccum, X_TINT_DEADZONE, X_TINT_FULL);
    state.yTint = updateTint(state.yTint, yTarget, state.lastYMoveMs, now, dt);
    state.xTint = updateTint(state.xTint, xTarget, state.lastXMoveMs, now, dt);
    if (Math.abs(state.yTint) < 0.01) state.yTint = 0;
    if (Math.abs(state.xTint) < 0.01) state.xTint = 0;
    const pathTarget = state.dragging ? pathTintTarget(pathMetrics().dist) : 0;
    state.pathTint += (pathTarget - state.pathTint) * Math.min(1, dt * 10);
    if (Math.abs(state.pathTint) < 0.01) state.pathTint = 0;
    renderGuides();
    renderPathGuide();
    requestAnimationFrame(tick);
  }

  function hoverButton(el) {
    const rect = el.getBoundingClientRect();
    return pointInRect(state.cursorX, state.cursorY, rect.left, rect.top, rect.width, rect.height);
  }

  function updateButtonHover() {
    [startBtn, retryBtn, tortureBtn, shareCloseBtn, fullscreenBtn, startOverBtn].forEach((btn) => {
      btn.classList.toggle("hot", hoverButton(btn) && !btn.closest("[hidden]"));
    });
    [...creatorLinks, ...shareLinks].forEach((link) => {
      link.classList.toggle("hot", hoverButton(link) && !link.closest("[hidden]"));
    });
  }

  const SHARE_TEXT = "This game drove me insane...";

  function gameUrl() {
    return `${location.origin}${location.pathname}`;
  }

  function shareHref(network) {
    const url = encodeURIComponent(gameUrl());
    const text = encodeURIComponent(SHARE_TEXT);
    if (network === "x") return `https://x.com/intent/tweet?text=${text}&url=${url}`;
    if (network === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    if (network === "reddit") return `https://www.reddit.com/submit?url=${url}&title=${text}`;
    if (network === "hn") return `https://news.ycombinator.com/submitlink?u=${url}&t=${text}`;
    if (network === "instagram") return "https://www.instagram.com/";
    if (network === "tiktok") return "https://www.tiktok.com/";
    return gameUrl();
  }

  function refreshShareLinks() {
    shareLinks.forEach((link) => {
      link.href = shareHref(link.dataset.network);
    });
  }

  function setShareStatus(message) {
    shareStatusEl.hidden = !message;
    shareStatusEl.textContent = message || "";
  }

  function copyGameUrl() {
    const payload = `${SHARE_TEXT}\n${gameUrl()}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(payload).then(
        () => true,
        () => false
      );
    }
    return Promise.resolve(false);
  }

  function openShare() {
    refreshShareLinks();
    setShareStatus("");
    shareOverlay.hidden = false;
  }

  function closeShare() {
    shareOverlay.hidden = true;
    setShareStatus("");
  }

  function openExternal(url) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function activateShareLink(link) {
    const network = link.dataset.network;
    if (network === "instagram" || network === "tiktok") {
      copyGameUrl().then((copied) => {
        setShareStatus(
          copied
            ? `LINK COPIED. PASTE IT ON ${network === "instagram" ? "INSTAGRAM" : "TIKTOK"}.`
            : `COPY THIS: ${SHARE_TEXT} ${gameUrl()}`
        );
      });
    }
    openExternal(link.href);
  }

  function hoveredLink(links) {
    return links.find((link) => hoverButton(link) && !link.closest("[hidden]"));
  }

  function tryStartDrag() {
    if (!state.playing || completeOverlay.hidden === false) return;
    if (pointInRect(state.cursorX, state.cursorY, state.tokenX, state.tokenY, TOKEN_SIZE, TOKEN_SIZE)) {
      state.dragging = true;
      state.dragOffsetX = state.cursorX - state.tokenX;
      state.dragOffsetY = state.cursorY - state.tokenY;
      tokenEl.classList.add("dragging");
      startTimerIfNeeded();
      if (!state.roundClockRunning) {
        state.roundClockRunning = true;
        state.roundClockStartMs = performance.now();
      }
    }
  }

  function moveDrag() {
    if (!state.dragging) return;
    const { w, h } = viewSize();
    state.tokenX = clamp(state.cursorX - state.dragOffsetX, 0, w - TOKEN_SIZE);
    state.tokenY = clamp(state.cursorY - state.dragOffsetY, 0, h - TOKEN_SIZE);
    renderPieces();
    awardPathProgress(false);
    const over = rectsOverlap(
      state.tokenX,
      state.tokenY,
      TOKEN_SIZE,
      TOKEN_SIZE,
      state.targetX,
      state.targetY,
      TARGET_SIZE,
      TARGET_SIZE
    );
    targetEl.classList.toggle("ready", over);
  }

  function endDrag() {
    if (!state.dragging) return;
    state.dragging = false;
    tokenEl.classList.remove("dragging");
    const success = rectsOverlap(
      state.tokenX,
      state.tokenY,
      TOKEN_SIZE,
      TOKEN_SIZE,
      state.targetX,
      state.targetY,
      TARGET_SIZE,
      TARGET_SIZE
    );
    targetEl.classList.remove("ready");
    if (success) {
      awardPathProgress(true);
      applyRoundTimePenalty();
      state.roundsCompleted += 1;
      if (state.roundsCompleted >= TOTAL_ROUNDS) {
        finishGame();
      } else {
        spawnRound();
      }
    }
  }

  function shittyMappingOn() {
    return state.playing && startOverlay.hidden && completeOverlay.hidden;
  }

  function useDialogMouse() {
    state.captureWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    setGuidesVisible(false);
  }

  function finishGame() {
    state.playing = false;
    state.timerRunning = false;
    state.elapsedMs = currentElapsed();
    setTimerDisplay(state.elapsedMs);
    tokenEl.hidden = true;
    targetEl.hidden = true;
    setPathGuideVisible(false);

    const previousBest = readBestMs();
    const best = previousBest == null ? state.elapsedMs : Math.min(previousBest, state.elapsedMs);
    writeBestMs(best);

    const previousBestScore = readBestScore();
    const bestScore = previousBestScore == null ? state.score : Math.max(previousBestScore, state.score);
    writeBestScore(bestScore);

    finalScoreEl.textContent = `${state.score}/${MAX_SCORE}`;
    finalTimeEl.textContent = formatTime(state.elapsedMs);
    bestScoreEl.textContent = `${bestScore}/${MAX_SCORE}`;
    bestTimeEl.textContent = formatTime(best);
    playCountEl.hidden = true;
    playCountEl.textContent = "";
    completeOverlay.hidden = false;
    closeShare();
    hintEl.hidden = true;
    useDialogMouse();
    recordCompletedPlay();
  }

  function showReady() {
    state.playing = false;
    state.dragging = false;
    state.timerRunning = false;
    state.elapsedMs = 0;
    state.roundsCompleted = 0;
    state.roundClockRunning = false;
    tokenEl.classList.remove("dragging");
    targetEl.classList.remove("ready");
    tokenEl.hidden = true;
    targetEl.hidden = true;
    setPathGuideVisible(false);
    setGuidesVisible(false);
    setScore(0);
    setTimerDisplay(0);
    completeOverlay.hidden = true;
    closeShare();
    startOverlay.hidden = false;
    useDialogMouse();
    refreshHint();
  }

  function beginGame() {
    completeOverlay.hidden = true;
    closeShare();
    startOverlay.hidden = true;
    state.playing = true;
    state.releasedLock = false;
    state.captureWanted = true;
    refreshHint();
    state.dragging = false;
    state.timerRunning = false;
    state.elapsedMs = 0;
    state.roundsCompleted = 0;
    setScore(0);
    setTimerDisplay(0);
    resetCursorHome();
    spawnRound();
    lockPointer();
  }

  function isPointerLocked() {
    return Boolean(document.pointerLockElement);
  }

  function refreshHint() {
    state.locked = isPointerLocked();
    if (!completeOverlay.hidden) {
      hintEl.hidden = true;
      return;
    }
    hintEl.hidden = false;
    if (!startOverlay.hidden || !state.playing || state.locked) {
      hintEl.textContent = PLAY_HINT;
      return;
    }
    hintEl.textContent = state.releasedLock
      ? "MOUSE RELEASED · CLICK TO CAPTURE"
      : "CLICK TO CAPTURE THE MOUSE";
  }

  function lockPointer() {
    if (!shittyMappingOn() || !state.captureWanted || isPointerLocked()) return;
    let request;
    try {
      request = document.body.requestPointerLock();
    } catch (err) {
      refreshHint();
      return;
    }
    if (request && typeof request.then === "function") {
      request.then(
        () => {},
        () => {
          refreshHint();
        }
      );
    }
  }

  function releasePointer() {
    state.captureWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  function onMouseMove(event) {
    if (shittyMappingOn() && state.locked) {
      // Mouse up is +Y reach: extend the ray farther from the bottom anchor.
      noteAxisMotion(event.movementY);
      applyMouseDelta(event.movementX, event.movementY);
      moveDrag();
      updateButtonHover();
      return;
    }
    if (state.locked) {
      const { w, h } = viewSize();
      state.cursorX = clamp(state.cursorX + event.movementX, 0, w);
      state.cursorY = clamp(state.cursorY + event.movementY, 0, h);
    } else {
      state.cursorX = event.clientX;
      state.cursorY = event.clientY;
    }
    placeCursorEl();
    updateButtonHover();
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    state.mouseDown = true;

    if (!startOverlay.hidden) {
      if (hoverButton(startBtn)) beginGame();
      return;
    }

    if (!shareOverlay.hidden) {
      if (hoverButton(shareCloseBtn)) {
        closeShare();
        return;
      }
      const shareLink = hoveredLink(shareLinks);
      if (shareLink) activateShareLink(shareLink);
      return;
    }

    if (!completeOverlay.hidden) {
      if (hoverButton(retryBtn)) {
        beginGame();
        return;
      }
      if (hoverButton(tortureBtn)) {
        openShare();
        return;
      }
      const creatorLink = hoveredLink(creatorLinks);
      if (creatorLink) openExternal(creatorLink.href);
      return;
    }

    if (!state.locked) {
      if (state.playing) {
        state.captureWanted = true;
        lockPointer();
      }
      return;
    }

    if (hoverButton(fullscreenBtn)) {
      toggleFullscreen();
      return;
    }

    if (hoverButton(startOverBtn)) {
      showReady();
      return;
    }

    tryStartDrag();
  }

  function onMouseUp(event) {
    if (event.button !== 0) return;
    state.mouseDown = false;
    endDrag();
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mousedown", onMouseDown);
  document.addEventListener("mouseup", onMouseUp);
  document.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!shareOverlay.hidden) closeShare();
      releasePointer();
    }
  });

  window.addEventListener("focus", () => {
    state.captureWanted = true;
    lockPointer();
  });
  window.addEventListener("blur", () => {
    releasePointer();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releasePointer();
    else if (document.hasFocus()) {
      state.captureWanted = true;
      lockPointer();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    if (state.captureWanted && document.hasFocus()) lockPointer();
  });

  document.addEventListener("pointerlockchange", () => {
    const wasLocked = state.locked;
    state.locked = isPointerLocked();
    if (state.locked) {
      state.releasedLock = false;
      if (shittyMappingOn()) applyCursor();
    } else if (wasLocked && state.playing) {
      state.releasedLock = true;
      state.dragging = false;
      tokenEl.classList.remove("dragging");
    }
    refreshHint();
  });
  document.addEventListener("pointerlockerror", () => {
    refreshHint();
  });

  window.addEventListener("resize", () => {
    if (shittyMappingOn()) applyCursor();
    else placeCursorEl();
    renderGuides();
    if (state.playing) {
      const { w, h } = viewSize();
      state.tokenX = clamp(state.tokenX, 0, w - TOKEN_SIZE);
      state.tokenY = clamp(state.tokenY, 0, h - TOKEN_SIZE);
      state.targetX = clamp(state.targetX, 0, w - TARGET_SIZE);
      state.targetY = clamp(state.targetY, 0, h - TARGET_SIZE);
      renderPieces();
      if (!state.dragging) lockPathFromPieces();
      renderPathGuide();
    }
  });

  startBtn.addEventListener("click", (event) => {
    event.preventDefault();
  });
  retryBtn.addEventListener("click", (event) => {
    event.preventDefault();
  });
  tortureBtn.addEventListener("click", (event) => {
    event.preventDefault();
  });
  shareCloseBtn.addEventListener("click", (event) => {
    event.preventDefault();
  });
  [...shareLinks, ...creatorLinks].forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
    });
  });
  fullscreenBtn.addEventListener("click", (event) => {
    event.preventDefault();
    if (!state.locked) toggleFullscreen();
  });
  startOverBtn.addEventListener("click", (event) => {
    event.preventDefault();
    if (!state.locked) showReady();
  });

  refreshShareLinks();
  useDialogMouse();
  {
    const { w, h } = viewSize();
    state.cursorX = w / 2;
    state.cursorY = h / 2;
    placeCursorEl();
  }
  setScore(0);
  setTimerDisplay(0);
  requestAnimationFrame(tick);
})();
