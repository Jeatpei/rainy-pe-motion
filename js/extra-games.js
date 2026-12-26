// 雨天教室體感大作戰｜6 款全新體感變化遊戲擴充引擎！
// 4) 🥊 boxing     — 節拍拳擊打沙包（Switch 健身拳擊風！）
// 5) 🧱 pose_wall  — 人體俄羅斯方塊・穿牆擺 Pose！
// 6) 🥅 goalkeeper — 神級守門員撲球王！
// 7) 🏃 sprint     — 百米原地高抬腿衝刺大隊接力！
// 8) 🎈 balloon    — 排球拍氣球不落地！
// 9) 🚦 red_light  — 123 木頭人・老師回頭了（可多人同時在鏡頭前玩！）

import { motionAudio } from './sfx.js';

const W = 720;
const H = 480;

const WALL_POSES = [
  {
    id: 'Y_UP', emoji: '🙌', label: '雙手舉高大字 Y！', color: '#FACC15',
    check: (p) => p.handsUp || p.jumping || (p.leftHandHigh && p.rightHandHigh)
  },
  {
    id: 'CAVE', emoji: '⬇️', label: '深蹲鑽過矮山洞！', color: '#4ADE80',
    check: (p) => p.squatting
  },
  {
    id: 'LEFT', emoji: '👈', label: '快往左邊閃柱子！', color: '#38BDF8',
    check: (p) => p.bodyX < 0.44
  },
  {
    id: 'RIGHT', emoji: '👉', label: '快往右邊閃柱子！', color: '#FB7185',
    check: (p) => p.bodyX > 0.56
  },
  {
    id: 'SUPER', emoji: '🦸', label: '單手高舉超人姿勢！', color: '#C084FC',
    check: (p) => p.leftHandHigh || p.rightHandHigh || p.handsUp
  }
];

const GOAL_CORNERS = [
  { id: 0, name: '左上角', x: 165, y: 150 },
  { id: 1, name: '右上角', x: 555, y: 150 },
  { id: 2, name: '左下角', x: 185, y: 315 },
  { id: 3, name: '右下角', x: 535, y: 315 }
];

export function initExtraGameState(arcade, gameId) {
  arcade.ex = {
    // 🥊 拳擊
    targets: [],
    spawnTimer: 0.55,
    // 🧱 穿牆
    wall: null,
    wallCooldown: 0.7,
    // 🥅 守門員
    shots: [],
    shotTimer: 0.8,
    gloveFlash: 0,
    // 🏃 百米衝刺
    distM: 0,
    speedMs: 0,
    rivals: [
      { name: '紅隊小宇', emoji: '🧢', dist: 0, basePace: 6.4, color: '#EF4444' },
      { name: '綠隊晴晴', emoji: '🎀', dist: 0, basePace: 7.1, color: '#22C55E' },
      { name: '紫隊阿傑', emoji: '⚡', dist: 0, basePace: 7.8, color: '#A855F7' }
    ],
    // 🎈 拍氣球
    balloons: [],
    balloonAddTimer: 8,
    // 🚦 123 木頭人
    lightState: 'green', // 'green' | 'yellow' | 'red'
    lightTimer: 3.4,
    redGrace: 0,
    caughtCooldown: 0,
    freezeScoreAcc: 0
  };

  if (gameId === 'balloon') {
    for (let i = 0; i < 2; i += 1) {
      arcade.ex.balloons.push(_makeBalloon(i === 0 ? 220 : 500, 120 + i * 30, false));
    }
  }
}

function _makeBalloon(x, y, isGold) {
  const cols = ['#EF4444', '#38BDF8', '#22C55E', '#EC4899'];
  return {
    x: x ?? (120 + Math.random() * (W - 240)),
    y: y ?? 80,
    vx: (Math.random() - 0.5) * 90,
    vy: 20,
    r: isGold ? 32 : 38,
    isGold,
    color: isGold ? '#FACC15' : cols[Math.floor(Math.random() * cols.length)],
    hitCool: 0
  };
}

function _getHandsPx(pose) {
  const arr = [];
  if (pose.leftHand.active) arr.push({ side: 'L', x: pose.leftHand.x * W, y: pose.leftHand.y * H });
  if (pose.rightHand.active) arr.push({ side: 'R', x: pose.rightHand.x * W, y: pose.rightHand.y * H });
  // 無鏡頭模式也把身體手部位置納入判定，鍵盤按鈕一樣能暢玩！
  if (!arr.length) {
    const cx = pose.bodyX * W;
    const hy = pose.handsUp ? 175 : pose.squatting ? 340 : 265;
    arr.push({ side: 'L', x: cx - 55, y: hy });
    arr.push({ side: 'R', x: cx + 55, y: hy });
  }
  return arr;
}

// =========================================================
// UPDATE 分派器
// =========================================================
export function updateExtraGame(arcade, gameId, dt, pose, gr) {
  if (gameId === 'boxing') return _updBoxing(arcade, dt, pose, gr);
  if (gameId === 'pose_wall') return _updPoseWall(arcade, dt, pose, gr);
  if (gameId === 'goalkeeper') return _updGoalkeeper(arcade, dt, pose, gr);
  if (gameId === 'sprint') return _updSprint(arcade, dt, pose, gr);
  if (gameId === 'balloon') return _updBalloon(arcade, dt, pose, gr);
  if (gameId === 'red_light') return _updRedLight(arcade, dt, pose, gr);
}

// 4) 🥊 節拍拳擊打沙包
function _updBoxing(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  arcade.kcal += dt * 0.16;
  ex.spawnTimer -= dt;
  if (ex.spawnTimer <= 0) {
    const isLeft = Math.random() < 0.5;
    const isHigh = Math.random() < 0.6;
    ex.targets.push({
      side: isLeft ? 'L' : 'R',
      x: isLeft ? (145 + Math.random() * 110) : (465 + Math.random() * 110),
      y: isHigh ? (150 + Math.random() * 70) : (260 + Math.random() * 65),
      r: 44,
      ring: 2.35, // 2.35 -> 1.0 時為 PERFECT！
      speed: 0.72 * gr.speed,
      color: isLeft ? '#38BDF8' : '#FACC15',
      label: isLeft ? '🥊 左拳' : '🥊 右拳'
    });
    ex.spawnTimer = (0.78 + Math.random() * 0.35) * gr.spawnRate;
  }

  const hands = _getHandsPx(pose);
  const leftKey = arcade.vision.sim.keys.has('ArrowLeft') || arcade.vision.sim.keys.has('KeyA');
  const rightKey = arcade.vision.sim.keys.has('ArrowRight') || arcade.vision.sim.keys.has('KeyD');

  for (let i = ex.targets.length - 1; i >= 0; i -= 1) {
    const t = ex.targets[i];
    t.ring -= t.speed * dt;

    let hit = false;
    for (const h of hands) {
      if (Math.hypot(h.x - t.x, h.y - t.y) <= t.r + 32) {
        hit = true;
        break;
      }
    }
    if (!hit && t.ring <= 1.55) {
      if (t.side === 'L' && leftKey) hit = true;
      if (t.side === 'R' && rightKey) hit = true;
    }

    if (hit) {
      ex.targets.splice(i, 1);
      const perfect = Math.abs(t.ring - 1.05) <= 0.38;
      arcade.reps += 1;
      arcade.kcal += 0.35;
      arcade.combo += 1;
      if (arcade.combo > arcade.bestCombo) arcade.bestCombo = arcade.combo;
      const pts = (perfect ? 40 : 25) + Math.min(25, arcade.combo * 3);
      arcade.score += pts;
      arcade.screenShake = perfect ? 8 : 5;
      motionAudio.play(perfect ? 'combo' : 'jack_hit');
      arcade._spawnBurst(t.x, t.y, t.color, perfect ? 16 : 10);
      arcade._spawnFloat(t.x, t.y - 10, perfect ? `💥 PERFECT! +${pts}` : `🥊 GOOD! +${pts}`, t.color);
      if (arcade.combo === 8) motionAudio.speak('超猛連拳！節奏超準！');
      continue;
    }

    if (t.ring <= 0.45) {
      ex.targets.splice(i, 1);
      arcade.combo = 0;
      arcade._spawnFloat(t.x, t.y, 'MISS', '#94A3B8');
    }
  }
}

// 5) 🧱 人體俄羅斯方塊・穿牆擺 Pose
function _updPoseWall(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  arcade.kcal += dt * 0.12;
  if (!ex.wall) {
    ex.wallCooldown -= dt;
    if (ex.wallCooldown <= 0) {
      const def = WALL_POSES[Math.floor(Math.random() * WALL_POSES.length)];
      ex.wall = { def, z: 0.08, speed: 0.29 * gr.speed };
      motionAudio.speak(def.label);
    }
    return;
  }

  ex.wall.z += ex.wall.speed * dt;
  if (ex.wall.z >= 1.0) {
    const matched = ex.wall.def.check(pose);
    const label = ex.wall.def.label;
    ex.wall = null;
    ex.wallCooldown = 0.75 * gr.spawnRate;

    if (matched) {
      arcade.reps += 1;
      arcade.kcal += 0.45;
      arcade.combo += 1;
      if (arcade.combo > arcade.bestCombo) arcade.bestCombo = arcade.combo;
      const pts = 55 + Math.min(40, arcade.combo * 10);
      arcade.score += pts;
      motionAudio.play('gold');
      arcade._spawnBurst(W / 2, H / 2, '#4ADE80', 20);
      arcade._spawnFloat(W / 2, H / 2 - 20, `🎉 完美穿牆！+${pts}`, '#4ADE80');
    } else {
      arcade.hearts -= 1;
      arcade.combo = 0;
      arcade.hitFlash = 1;
      arcade.screenShake = 12;
      motionAudio.play('hurt');
      arcade._spawnBurst(W / 2, H / 2, '#EF4444', 18);
      arcade._spawnFloat(W / 2, H / 2 - 20, `💦 撞到牆壁啦！（${label}）`, '#FCA5A5');
      if (arcade.hearts <= 0) arcade._endRound('hearts');
    }
  }
}

// 6) 🥅 神級守門員撲球王
function _updGoalkeeper(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  arcade.kcal += dt * 0.14;
  if (ex.gloveFlash > 0) ex.gloveFlash = Math.max(0, ex.gloveFlash - dt * 4);
  ex.shotTimer -= dt;
  if (ex.shotTimer <= 0) {
    const corner = GOAL_CORNERS[Math.floor(Math.random() * GOAL_CORNERS.length)];
    ex.shots.push({
      corner,
      z: 0.05,
      speed: (0.5 + Math.random() * 0.14) * gr.speed,
      rot: 0
    });
    ex.shotTimer = (1.35 + Math.random() * 0.45) * gr.spawnRate;
  }

  const hands = _getHandsPx(pose);
  for (let i = ex.shots.length - 1; i >= 0; i -= 1) {
    const s = ex.shots[i];
    s.z += s.speed * dt;
    s.rot += dt * 10;

    // 抵達球門線附近（z >= 0.72）即判定撲救！
    if (s.z >= 0.72) {
      let saved = false;
      for (const h of hands) {
        if (Math.hypot(h.x - s.corner.x, h.y - s.corner.y) <= 86) {
          saved = true;
          break;
        }
      }
      if (saved) {
        ex.shots.splice(i, 1);
        arcade.reps += 1;
        arcade.kcal += 0.38;
        arcade.combo += 1;
        if (arcade.combo > arcade.bestCombo) arcade.bestCombo = arcade.combo;
        const pts = 35 + Math.min(35, arcade.combo * 5);
        arcade.score += pts;
        ex.gloveFlash = 1;
        arcade.screenShake = 7;
        motionAudio.play(arcade.combo >= 4 ? 'combo' : 'dodge_ok');
        arcade._spawnBurst(s.corner.x, s.corner.y, '#FACC15', 16);
        arcade._spawnFloat(s.corner.x, s.corner.y - 16, `🧤 神級撲救！+${pts}`, '#FEF08A');
        if (arcade.combo === 5) motionAudio.speak('五連撲救！黃金手套守門員！');
        continue;
      }
    }

    if (s.z >= 1.05) {
      ex.shots.splice(i, 1);
      arcade.hearts -= 1;
      arcade.combo = 0;
      arcade.hitFlash = 1;
      arcade.screenShake = 11;
      motionAudio.play('hurt');
      arcade._spawnBurst(s.corner.x, s.corner.y, '#EF4444', 16);
      arcade._spawnFloat(s.corner.x, s.corner.y, '⚽ 被破門啦！-1❤️', '#FCA5A5');
      if (arcade.hearts <= 0) arcade._endRound('hearts');
    }
  }
}

// 7) 🏃 百米原地高抬腿衝刺
function _updSprint(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  const burst = pose.jackJustCompleted ? 1.0 : pose.motionEnergy;
  const targetSpd = Math.min(13.5, 1.2 + burst * 12.2);
  ex.speedMs += (targetSpd - ex.speedMs) * Math.min(1, dt * 6);
  if (pose.jackJustCompleted || pose.motionEnergy > 0.35) {
    arcade.reps += pose.jackJustCompleted ? 1 : (arcade.tick % 10 === 0 ? 1 : 0);
  }

  ex.distM += ex.speedMs * dt;
  arcade.kcal += ex.speedMs * dt * 0.14;
  arcade.score = Math.round(ex.distM * 5);
  arcade.combo = ex.speedMs >= 9.2 ? Math.max(arcade.combo, 5) : 0;

  ex.rivals.forEach((rv) => {
    rv.dist += rv.basePace * gr.speed * (0.9 + Math.sin(arcade.tick * 0.04 + rv.basePace) * 0.12) * dt;
  });

  if (ex.distM >= 100) {
    const rank = 1 + ex.rivals.filter((r) => r.dist >= 100).length;
    const rankBonus = [300, 180, 100, 50][Math.min(3, rank - 1)];
    arcade.score += rankBonus;
    arcade._spawnFloat(W / 2, H / 2, `🏁 第 ${rank} 名衝過百米終點！+${rankBonus}`, '#FACC15');
    arcade._endRound('sprint_finish');
  }
}

// 8) 🎈 排球拍氣球不落地
function _updBalloon(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  arcade.kcal += dt * 0.11;
  ex.balloonAddTimer -= dt;
  if (ex.balloonAddTimer <= 0 && ex.balloons.length < 4) {
    ex.balloons.push(_makeBalloon(null, 65, ex.balloons.length === 2));
    ex.balloonAddTimer = 11 * gr.spawnRate;
    motionAudio.speak('氣球變多了！快拍起來！');
  }

  const hands = _getHandsPx(pose);
  for (let i = ex.balloons.length - 1; i >= 0; i -= 1) {
    const b = ex.balloons[i];
    if (b.hitCool > 0) b.hitCool -= dt;
    b.vy += 175 * gr.speed * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < b.r + 16) { b.x = b.r + 16; b.vx = Math.abs(b.vx); }
    if (b.x > W - b.r - 16) { b.x = W - b.r - 16; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r + 12) { b.y = b.r + 12; b.vy = Math.abs(b.vy) * 0.5; }

    // 雙手（或頭頂／點擊）把氣球往上拍！
    if (b.hitCool <= 0) {
      let bounced = false;
      for (const h of hands) {
        if (Math.hypot(h.x - b.x, h.y - b.y) <= b.r + 32) {
          b.vy = -(280 + Math.random() * 65);
          b.vx = (b.x - h.x) * 3.2 + (Math.random() - 0.5) * 80;
          b.hitCool = 0.26;
          bounced = true;
          break;
        }
      }
      if (bounced) {
        arcade.reps += 1;
        arcade.kcal += 0.25;
        arcade.combo += 1;
        if (arcade.combo > arcade.bestCombo) arcade.bestCombo = arcade.combo;
        const pts = b.isGold ? 35 : 15;
        arcade.score += pts;
        motionAudio.play(b.isGold ? 'gold' : 'dodge_ok');
        arcade._spawnBurst(b.x, b.y, b.color, 10);
        arcade._spawnFloat(b.x, b.y - 20, b.isGold ? `⭐ 黃金氣球！+${pts}` : `🎈 好球！+${pts}`, b.color);
      }
    }

    if (b.y > H - b.r + 8) {
      arcade.hearts -= 1;
      arcade.combo = 0;
      arcade.hitFlash = 1;
      arcade.screenShake = 10;
      motionAudio.play('hurt');
      arcade._spawnBurst(b.x, H - 20, b.color, 14);
      arcade._spawnFloat(b.x, H - 50, '💥 氣球落地了！-1❤️', '#FCA5A5');
      ex.balloons[i] = _makeBalloon(null, 75, b.isGold);
      if (arcade.hearts <= 0) {
        arcade._endRound('hearts');
        return;
      }
    }
  }
}

// 9) 🚦 123 木頭人・老師回頭了！（支援全班多人同時站鏡頭前！）
function _updRedLight(arcade, dt, pose, gr) {
  const ex = arcade.ex;
  if (ex.caughtCooldown > 0) ex.caughtCooldown -= dt;
  ex.lightTimer -= dt;

  if (ex.lightState === 'green') {
    if (pose.motionEnergy > 0.22 || pose.jackJustCompleted) {
      const gain = (pose.motionEnergy * 55 + (pose.jackJustCompleted ? 16 : 0)) * dt * 2.4;
      ex.freezeScoreAcc += gain;
      arcade.kcal += dt * 0.22;
      if (ex.freezeScoreAcc >= 10) {
        const pts = Math.floor(ex.freezeScoreAcc);
        ex.freezeScoreAcc -= pts;
        arcade.score += pts;
        arcade.reps += 1;
      }
    }
    if (ex.lightTimer <= 0) {
      ex.lightState = 'yellow';
      ex.lightTimer = Math.max(0.65, 1.0 / gr.speed);
      motionAudio.play('count');
      motionAudio.speak('一二三，木頭人！', true);
    }
  } else if (ex.lightState === 'yellow') {
    if (ex.lightTimer <= 0) {
      ex.lightState = 'red';
      ex.lightTimer = 2.2 + Math.random() * 1.4;
      ex.redGrace = 0.35; // 給小朋友 0.35 秒煞車反應時間！
      motionAudio.play('whistle');
    }
  } else if (ex.lightState === 'red') {
    if (ex.redGrace > 0) {
      ex.redGrace -= dt;
    } else if (pose.motionEnergy > 0.38 && ex.caughtCooldown <= 0) {
      ex.caughtCooldown = 1.1;
      arcade.hearts -= 1;
      arcade.combo = 0;
      arcade.hitFlash = 1;
      arcade.screenShake = 12;
      motionAudio.play('bomb');
      motionAudio.speak('抓到你在動啦！');
      arcade._spawnFloat(W / 2, H / 2, '👀 老師抓到你在動！-1❤️', '#FCA5A5');
      if (arcade.hearts <= 0) {
        arcade._endRound('hearts');
        return;
      }
    }
    if (ex.lightTimer <= 0) {
      arcade.combo += 1;
      if (arcade.combo > arcade.bestCombo) arcade.bestCombo = arcade.combo;
      arcade.score += 60;
      motionAudio.play('gold');
      arcade._spawnFloat(W / 2, H / 2 - 20, '🗿 完美木頭人雕像！+60', '#4ADE80');
      ex.lightState = 'green';
      ex.lightTimer = 2.8 + Math.random() * 1.6;
      motionAudio.speak('綠燈！快跑！');
    }
  }
}

// =========================================================
// RENDER 分派器（全部採教室後排也一眼看清的高對比大字設計！）
// =========================================================
export function renderExtraGame(arcade, gameId, ctx, pose) {
  if (!arcade.ex) return;
  if (gameId === 'boxing') _renBoxing(arcade, ctx);
  else if (gameId === 'pose_wall') _renPoseWall(arcade, ctx, pose);
  else if (gameId === 'goalkeeper') _renGoalkeeper(arcade, ctx);
  else if (gameId === 'sprint') _renSprint(arcade, ctx);
  else if (gameId === 'balloon') _renBalloon(arcade, ctx);
  else if (gameId === 'red_light') _renRedLight(arcade, ctx, pose);
}

function _renBoxing(arcade, ctx) {
  for (const t of arcade.ex.targets) {
    // 縮小中的節拍外圈
    ctx.save();
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * Math.max(0.8, t.ring), 0, Math.PI * 2);
    ctx.strokeStyle = Math.abs(t.ring - 1.05) <= 0.35 ? '#4ADE80' : t.color;
    ctx.lineWidth = 4;
    ctx.stroke();

    // 沙包靶心
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = t.color;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 18px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.label, t.x, t.y);
    ctx.restore();
  }
}

function _renPoseWall(arcade, ctx, pose) {
  const w = arcade.ex.wall;
  if (!w) return;
  const matched = w.def.check(pose);
  const scale = 0.35 + w.z * 0.65;
  const boxW = 540 * scale;
  const boxH = 290 * scale;
  const x0 = W / 2 - boxW / 2;
  const y0 = H / 2 - boxH / 2 + 10;

  ctx.save();
  ctx.fillStyle = matched ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.28)';
  ctx.fillRect(x0, y0, boxW, boxH);
  ctx.strokeStyle = matched ? '#4ADE80' : w.def.color;
  ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, boxW, boxH);

  ctx.font = `${Math.round(62 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(w.def.emoji, W / 2, H / 2 - 10);

  // 頂部超大姿勢目標提示框
  ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
  ctx.fillRect(W / 2 - 240, 14, 480, 48);
  ctx.strokeStyle = matched ? '#4ADE80' : w.def.color;
  ctx.lineWidth = 3;
  ctx.strokeRect(W / 2 - 240, 14, 480, 48);
  ctx.fillStyle = matched ? '#4ADE80' : w.def.color;
  ctx.font = '900 22px "Noto Sans TC", sans-serif';
  ctx.fillText(matched ? `✅ 姿勢完美！準備穿牆！` : `${w.def.emoji} ${w.def.label}`, W / 2, 38);
  ctx.restore();
}

function _renGoalkeeper(arcade, ctx) {
  // 巨大足球球門框與球網
  ctx.save();
  ctx.strokeStyle = arcade.ex.gloveFlash > 0 ? '#FACC15' : 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 8;
  ctx.strokeRect(85, 76, W - 170, H - 110);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
  ctx.lineWidth = 1.5;
  for (let gx = 135; gx < W - 85; gx += 50) {
    ctx.beginPath(); ctx.moveTo(gx, 76); ctx.lineTo(gx, H - 34); ctx.stroke();
  }
  for (let gy = 126; gy < H - 34; gy += 50) {
    ctx.beginPath(); ctx.moveTo(85, gy); ctx.lineTo(W - 85, gy); ctx.stroke();
  }

  for (const s of arcade.ex.shots) {
    // 閃爍落點準星
    ctx.beginPath();
    ctx.arc(s.corner.x, s.corner.y, 48, 0, Math.PI * 2);
    ctx.strokeStyle = arcade.tick % 10 < 5 ? '#EF4444' : '#FACC15';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 飛來的 3D 放大足球
    const bx = W / 2 + (s.corner.x - W / 2) * s.z;
    const by = H - 30 + (s.corner.y - (H - 30)) * s.z;
    const br = 14 + s.z * 26;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(s.rot);
    ctx.font = `${Math.round(br * 1.9)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚽', 0, 2);
    ctx.restore();
  }
  ctx.restore();
}

function _renSprint(arcade, ctx) {
  const ex = arcade.ex;
  const trackY = 120;
  const trackH = 260;

  ctx.save();
  // 藍色 PU 百米賽道卡片（半透明疊在實景上，看得到自己狂跑！）
  ctx.fillStyle = 'rgba(29, 78, 216, 0.78)';
  ctx.fillRect(36, trackY, W - 72, trackH);
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, trackY, W - 72, trackH);

  // 分道線與 100m 終點棋盤線
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i += 1) {
    const ly = trackY + (trackH / 4) * i;
    ctx.beginPath(); ctx.moveTo(36, ly); ctx.lineTo(W - 36, ly); ctx.stroke();
  }
  const finishX = W - 76;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(finishX, trackY, 10, trackH);

  // 繪製 4 位百米選手（第 1 道為你！）
  const lanes = [
    { name: '🔥 你', emoji: '🏃', dist: ex.distM, color: '#FACC15' },
    ...ex.rivals
  ];
  lanes.forEach((rn, idx) => {
    const ly = trackY + (trackH / 4) * idx + trackH / 8;
    const rx = 74 + Math.min(1, rn.dist / 100) * (finishX - 74);
    ctx.fillStyle = rn.color;
    ctx.beginPath();
    ctx.arc(rx, ly, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rn.emoji, rx, ly + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 13px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${rn.name} (${Math.min(100, Math.round(rn.dist))}m)`, 48, ly - 18);
  });

  // 底部速度儀表條
  const pct = Math.min(1, ex.speedMs / 13);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
  ctx.fillRect(110, H - 64, W - 220, 42);
  ctx.fillStyle = pct > 0.68 ? '#FACC15' : '#38BDF8';
  ctx.fillRect(116, H - 58, (W - 232) * pct, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 18px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pct > 0.68 ? `🔥 音速狂奔 ${ex.speedMs.toFixed(1)} m/s！` : `🏃 原地高抬腿狂跑！(${Math.round(ex.distM)} / 100m)`, W / 2, H - 38);
  ctx.restore();
}

function _renBalloon(arcade, ctx) {
  for (const b of arcade.ex.balloons) {
    ctx.save();
    // 氣球線
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + b.r);
    ctx.lineTo(b.x + Math.sin(arcade.tick * 0.1 + b.x) * 8, b.y + b.r + 32);
    ctx.stroke();

    // 氣球本體
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.font = '32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.isGold ? '⭐' : '🎈', b.x, b.y + 2);
    ctx.restore();
  }
}

function _renRedLight(arcade, ctx, pose) {
  const ex = arcade.ex;
  const st = ex.lightState;
  const col = st === 'green' ? '#22C55E' : st === 'yellow' ? '#FACC15' : '#EF4444';
  const msg = st === 'green'
    ? '🟢 綠燈！快原地狂跑＆揮手刷分！！'
    : st === 'yellow'
      ? '🟡 一二三… 老師快轉頭啦！！'
      : '🔴 紅燈！全班木頭人不要動！！';

  ctx.save();
  // 大螢幕頂部紅綠燈超大警報
  ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
  ctx.fillRect(W / 2 - 270, 14, 540, 52);
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  ctx.strokeRect(W / 2 - 270, 14, 540, 52);
  ctx.fillStyle = col;
  ctx.font = '900 22px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(msg, W / 2, 47);

  // 中央大型體育老師監視圖示
  ctx.beginPath();
  ctx.arc(W / 2, 145, 56, 0, Math.PI * 2);
  ctx.fillStyle = st === 'red' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(34, 197, 94, 0.25)';
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.font = '56px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(st === 'red' ? '🕶️' : st === 'yellow' ? '👀' : '🚶', W / 2, 148);

  // 底部即時動態偵測條（小朋友一看就知道自己有沒有抖動！）
  const barW = 360;
  const bx = W / 2 - barW / 2;
  ctx.fillStyle = 'rgba(9, 13, 22, 0.84)';
  ctx.fillRect(bx, H - 56, barW, 38);
  ctx.fillStyle = (st === 'red' && pose.motionEnergy > 0.35) ? '#EF4444' : '#38BDF8';
  ctx.fillRect(bx + 6, H - 50, (barW - 12) * Math.min(1, pose.motionEnergy), 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 15px "Noto Sans TC", sans-serif';
  ctx.fillText(st === 'red' ? `🗿 靜止偵測（超過線就抓包！）` : `⚡ 動作爆發能量：${Math.round(pose.motionEnergy * 100)}%`, W / 2, H - 37);
  ctx.restore();
}
