// 雨天教室體感大作戰｜9 合 1 終極校園 AR 體感遊戲核心引擎 (60fps)
import { motionAudio } from './sfx.js';
import { POSE_CONNECTIONS } from './vision.js';
import { initExtraGameState, updateExtraGame, renderExtraGame } from './extra-games.js';

export const GAME_MODES = [
  { id: 'slice', cat: 'hand', emoji: '🗡️', name: '凌空手刀切作業', short: '切作業', desc: '揮出霓虹雙光刃斬爆考卷與三色豆、避開老師炸彈！', duration: 50, tag: '手臂爆汗' },
  { id: 'boss_jack', cat: 'cardio', emoji: '⚡', name: '開合跳集氣打魔王', short: '開合跳', desc: '標準開合跳發射黃金氣功球，輪番擊倒 3 隻雨天魔王！', duration: 60, tag: '全身燃脂' },
  { id: 'squat_dodge', cat: 'cardio', emoji: '🏀', name: '深蹲閃躲避球', short: '深蹲閃球', desc: '高球快深蹲、低球快跳、側球左右閃，順便搶金星！', duration: 50, tag: '大腿肌耐力' },
  { id: 'boxing', cat: 'hand', emoji: '🥊', name: '節拍拳擊打沙包', short: '節拍拳擊', desc: '免費版健身拳擊！看準縮圈出左右直拳打爆沙包拿 PERFECT！', duration: 50, tag: '拳擊節奏' },
  { id: 'pose_wall', cat: 'party', emoji: '🧱', name: '人體方塊穿牆擺Pose', short: '穿牆Pose', desc: '日本綜藝搞笑穿牆！舉大字 Y、深蹲鑽洞、左右閃柱、超人舉手！', duration: 55, tag: '伸展爆笑' },
  { id: 'goalkeeper', cat: 'hand', emoji: '🥅', name: '神級守門員撲球王', short: '守門員', desc: '大螢幕變身足球門！上下左右伸手飛撲四角射門球！', duration: 50, tag: '敏捷反應' },
  { id: 'sprint', cat: 'cardio', emoji: '🏃', name: '百米原地高抬腿衝刺', short: '百米衝刺', desc: '原地高抬腿狂擺手衝刺 100 公尺，噴火超車 3 位對手！', duration: 45, tag: '心肺爆發' },
  { id: 'balloon', cat: 'hand', emoji: '🎈', name: '排球拍氣球不落地', short: '拍氣球', desc: '雙手凌空一直拍飛彩色與黃金氣球不落地，低年級也玩瘋！', duration: 50, tag: '手眼協調' },
  { id: 'red_light', cat: 'party', emoji: '🚦', name: '123木頭人・老師回頭', short: '木頭人', desc: '綠燈狂跑刷分、紅燈老師回頭立刻結冰！支援多人同時站鏡頭前！', duration: 55, tag: '多人團康' }
];

export const GRADE_LEVELS = {
  low: { id: 'low', label: '🌱 低年級', speed: 0.78, bossBase: 12, spawnRate: 1.25 },
  mid: { id: 'mid', label: '🔥 中年級', speed: 1.0, bossBase: 18, spawnRate: 1.0 },
  high: { id: 'high', label: '⚡ 高年級', speed: 1.24, bossBase: 25, spawnRate: 0.78 }
};

const RAID_BOSSES = [
  { id: 'rain', emoji: '⛈️', name: '取消體育課大雷雨怪', color: '#475569', accent: '#38BDF8', line: '下雨啦！全班回教室寫自習吧！' },
  { id: 'exam', emoji: '📚', name: '堆積如山考卷大魔王', color: '#4F46E5', accent: '#FACC15', line: '開合跳不夠標準喔！再加十下！' },
  { id: 'teacher', emoji: '🕶️', name: '倔強體育老師體能考官', color: '#0284C7', accent: '#F59E0B', line: '很好！全班跟上節奏不要停！' }
];

const CANVAS_W = 720;
const CANVAS_H = 480;

export class RainyMotionArcade {
  constructor(canvas, vision, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;

    this.vision = vision;
    // hooks: { onHudUpdate, onRoundEnd }
    this.hooks = hooks;

    this.gameId = 'slice';
    this.grade = 'mid';
    this.state = 'idle'; // 'idle' | 'playing' | 'ended'
    this.paused = false;
    this.rafId = null;
    this.lastTs = 0;
    this.tick = 0;

    this.score = 0;
    this.timeLeft = 50;
    this.combo = 0;
    this.bestCombo = 0;
    this.hearts = 3;
    this.maxHearts = 3;
    this.kcal = 0;
    this.reps = 0;      // 切中數 / 開合跳次數 / 深蹲與跳閃次數
    this.bossKOs = 0;
    this.feverTimer = 0;
    this.screenShake = 0;
    this.hitFlash = 0;

    // 雙手光劍軌跡與潔淨實景開關（預設關閉雜亂骨架線，鏡頭畫面超乾淨！）
    this.showSkeleton = false;
    this.leftTrail = [];
    this.rightTrail = [];

    // 遊戲一：切作業物件
    this.sliceItems = [];
    this.sliceHalves = [];
    this.sliceSpawnTimer = 0;

    // 遊戲二：開合跳打魔王狀態
    this.bossIndex = 0;
    this.bossHp = 18;
    this.bossMaxHp = 18;
    this.bossHitFlash = 0;
    this.energyBalls = [];
    this.lastRepTs = 0;

    // 遊戲三：深蹲閃躲避球
    this.threats = [];
    this.threatTimer = 1.2;
    this.bannerMsg = '';
    this.bannerColor = '#FACC15';

    // 共用視覺粒子與飄字
    this.particles = [];
    this.floatTexts = [];
    this.rainDrops = Array.from({ length: 42 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      len: 10 + Math.random() * 14,
      sp: 260 + Math.random() * 180
    }));

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  setPaused(flag) {
    this.paused = flag;
  }

  startRound(gameId, gradeId) {
    this.gameId = gameId || this.gameId;
    this.grade = gradeId || this.grade;
    const def = GAME_MODES.find((g) => g.id === this.gameId) || GAME_MODES[0];
    const gr = GRADE_LEVELS[this.grade] || GRADE_LEVELS.mid;

    this.state = 'playing';
    this.paused = false;
    this.score = 0;
    this.timeLeft = def.duration;
    this.combo = 0;
    this.bestCombo = 0;
    this.hearts = ['squat_dodge', 'pose_wall', 'goalkeeper', 'balloon', 'red_light'].includes(this.gameId) ? 4 : 3;
    this.maxHearts = this.hearts;
    this.kcal = 0;
    this.reps = 0;
    this.bossKOs = 0;
    this.feverTimer = 0;
    this.screenShake = 0;
    this.hitFlash = 0;

    this.leftTrail = [];
    this.rightTrail = [];
    this.sliceItems = [];
    this.sliceHalves = [];
    this.sliceSpawnTimer = 0.5;

    this.bossIndex = 0;
    this.bossMaxHp = gr.bossBase;
    this.bossHp = this.bossMaxHp;
    this.bossHitFlash = 0;
    this.energyBalls = [];
    this.lastRepTs = performance.now();

    this.threats = [];
    this.threatTimer = 1.2;
    this.bannerMsg = '';
    this.particles = [];
    this.floatTexts = [];

    initExtraGameState(this, this.gameId);

    motionAudio.ensure();
    motionAudio.play('whistle');
    const startLines = {
      slice: '凌空手刀切作業，開始！小心別切到炸彈！',
      boss_jack: '開合跳集氣打魔王，雙手舉高開始跳！',
      squat_dodge: '深蹲閃躲避球，注意高球深蹲、低球起跳！',
      boxing: '節拍拳擊打沙包！看準縮圈出左右拳！',
      pose_wall: '人體方塊穿牆開始！看準提示擺出動作！',
      goalkeeper: '神級守門員準備！伸長雙手撲出足球！',
      sprint: '百米衝刺預備，原地高抬腿狂奔！',
      balloon: '拍氣球不落地！雙手把氣球通通拍起來！',
      red_light: '一二三木頭人！綠燈快跑，紅燈千萬別動！'
    };
    motionAudio.speak(startLines[this.gameId] || '開始挑戰！', true);
    this._emitHud();
  }

  stopRound() {
    this.state = 'idle';
    this._emitHud();
  }

  _endRound(reason = 'time') {
    this.state = 'ended';
    motionAudio.play('victory');
    motionAudio.speak(`時間到！太棒了，總分 ${this.score} 分！`, true);
    this._emitHud();
    if (this.hooks.onRoundEnd) {
      const def = GAME_MODES.find((g) => g.id === this.gameId) || GAME_MODES[0];
      this.hooks.onRoundEnd({
        gameId: this.gameId,
        gameName: `${def.emoji} ${def.name}`,
        grade: this.grade,
        score: this.score,
        reps: this.reps,
        bossKOs: this.bossKOs,
        bestCombo: this.bestCombo,
        kcal: +this.kcal.toFixed(1),
        reason
      });
    }
  }

  _loop(ts) {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.tick += 1;

    const pose = this.vision.update(dt);
    if (!this.paused) {
      this._updateAmbient(dt, pose);
      if (this.state === 'playing') {
        this._updatePlaying(dt, pose);
      }
    }
    this._render(pose);
    this.rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _updateAmbient(dt, pose) {
    for (const rd of this.rainDrops) {
      rd.y += rd.sp * dt;
      rd.x -= 45 * dt;
      if (rd.y > CANVAS_H) { rd.y = -20; rd.x = Math.random() * (CANVAS_W + 80); }
    }

    // 只在「🗡️ 凌空手刀切作業」關卡、且手真的有在揮動時才畫出雙刃光劍軌跡（徹底消除待機亂線！）
    const allowTrails = this.gameId === 'slice' && this.state === 'playing';
    const pushTrail = (trail, hand) => {
      if (!allowTrails || !hand.active) return;
      const hx = hand.x * CANVAS_W;
      const hy = hand.y * CANVAS_H;
      const prev = trail[trail.length - 1];
      if (!prev) {
        trail.push({ x: hx, y: hy, life: 0.18 });
        return;
      }
      const dist = Math.hypot(hx - prev.x, hy - prev.y);
      if (dist > 155) {
        trail.length = 0;
        trail.push({ x: hx, y: hy, life: 0.18 });
      } else if (dist >= 7) {
        trail.push({ x: hx, y: hy, life: 0.18 });
      }
    };

    pushTrail(this.leftTrail, pose.leftHand);
    pushTrail(this.rightTrail, pose.rightHand);

    for (const tr of [this.leftTrail, this.rightTrail]) {
      for (let i = tr.length - 1; i >= 0; i -= 1) {
        tr[i].life -= dt;
        if (tr[i].life <= 0) tr.splice(i, 1);
      }
      if (tr.length > 10) tr.splice(0, tr.length - 10);
    }
  }

  _updatePlaying(dt, pose) {
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 3);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);

    const prevSec = Math.ceil(this.timeLeft);
    this.timeLeft -= dt;
    const curSec = Math.ceil(this.timeLeft);
    if (curSec !== prevSec) {
      if (curSec === 10) motionAudio.speak('最後十秒！全力衝刺！', true);
      if (curSec <= 3 && curSec >= 1) motionAudio.play('count');
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this._endRound('time');
      return;
    }

    const gr = GRADE_LEVELS[this.grade] || GRADE_LEVELS.mid;
    if (this.gameId === 'slice') this._updateSliceGame(dt, pose);
    else if (this.gameId === 'boss_jack') this._updateBossJackGame(dt, pose);
    else if (this.gameId === 'squat_dodge') this._updateSquatDodgeGame(dt, pose);
    else updateExtraGame(this, this.gameId, dt, pose, gr);

    // 更新共用粒子與飄字
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i -= 1) {
      const f = this.floatTexts[i];
      f.y -= 42 * dt;
      f.life -= dt;
      if (f.life <= 0) this.floatTexts.splice(i, 1);
    }

    if (this.tick % 6 === 0) this._emitHud();
  }

  // =========================================================
  // 遊戲一：🗡️ 凌空手刀切作業
  // =========================================================
  _updateSliceGame(dt, pose) {
    const gr = GRADE_LEVELS[this.grade] || GRADE_LEVELS.mid;
    this.kcal += dt * 0.09;
    this.sliceSpawnTimer -= dt;
    if (this.sliceSpawnTimer <= 0) {
      const batch = Math.random() < 0.45 ? 2 : 1;
      for (let k = 0; k < batch; k += 1) {
        const rnd = Math.random();
        let type = 'hw';
        if (rnd < 0.14) type = 'bomb';
        else if (rnd < 0.24) type = 'gold';
        else if (rnd < 0.52) type = 'exam';
        else if (rnd < 0.76) type = 'veggie';

        const meta = {
          hw: { emoji: '📝', label: '暑假作業', pts: 15, color: '#38BDF8', r: 34 },
          exam: { emoji: '📄', label: '59分考卷', pts: 20, color: '#F97316', r: 34 },
          veggie: { emoji: '🥦', label: '三色豆', pts: 25, color: '#22C55E', r: 33 },
          gold: { emoji: '⭐', label: '黃金加分券', pts: 50, color: '#FACC15', r: 35 },
          bomb: { emoji: '💣', label: '老師炸彈', pts: 0, color: '#EF4444', r: 32 }
        }[type];

        const x = 90 + Math.random() * (CANVAS_W - 180);
        const targetCenter = CANVAS_W * (0.25 + Math.random() * 0.5);
        this.sliceItems.push({
          type, ...meta,
          x, y: CANVAS_H + 30,
          vx: (targetCenter - x) * 0.65,
          vy: -(490 + Math.random() * 140) * Math.sqrt(gr.speed),
          rot: 0,
          vrot: (Math.random() - 0.5) * 5
        });
      }
      this.sliceSpawnTimer = (0.72 + Math.random() * 0.55) * gr.spawnRate;
    }

    const hands = [];
    if (pose.leftHand.active) hands.push({ x: pose.leftHand.x * CANVAS_W, y: pose.leftHand.y * CANVAS_H });
    if (pose.rightHand.active) hands.push({ x: pose.rightHand.x * CANVAS_W, y: pose.rightHand.y * CANVAS_H });
    // 加入尾端光劍點讓快速揮砍也能精準命中！
    if (this.leftTrail.length >= 2) hands.push(this.leftTrail[this.leftTrail.length - 2]);
    if (this.rightTrail.length >= 2) hands.push(this.rightTrail[this.rightTrail.length - 2]);

    for (let i = this.sliceItems.length - 1; i >= 0; i -= 1) {
      const it = this.sliceItems[i];
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.vy += 470 * dt;
      it.rot += it.vrot * dt;

      if (it.y > CANVAS_H + 70 && it.vy > 0) {
        if (it.type !== 'bomb') this.combo = 0;
        this.sliceItems.splice(i, 1);
        continue;
      }

      let sliced = false;
      for (const h of hands) {
        if (Math.hypot(h.x - it.x, h.y - it.y) <= it.r + 22) {
          sliced = true;
          break;
        }
      }
      if (sliced) {
        this.sliceItems.splice(i, 1);
        if (it.type === 'bomb') {
          this.hearts -= 1;
          this.combo = 0;
          this.hitFlash = 1;
          this.screenShake = 14;
          motionAudio.play('bomb');
          this._spawnBurst(it.x, it.y, '#EF4444', 22);
          this._spawnFloat(it.x, it.y, '💥 切到老師炸彈！-1❤️', '#FCA5A5');
          if (this.hearts <= 0) {
            this._endRound('hearts');
            return;
          }
        } else {
          this.reps += 1;
          this.kcal += 0.3;
          this.combo += 1;
          if (this.combo > this.bestCombo) this.bestCombo = this.combo;
          const mult = (this.feverTimer > 0 ? 2 : 1) * (this.combo >= 5 ? 1.5 : 1);
          const gain = Math.round(it.pts * mult);
          this.score += gain;

          if (it.type === 'gold') {
            this.feverTimer = 6;
            motionAudio.play('gold');
            motionAudio.speak('黃金加分！雙倍狂熱時間！');
            this._spawnFloat(it.x, it.y, `⭐ 雙倍狂熱！+${gain}`, '#FEF08A');
          } else {
            motionAudio.play(this.combo >= 4 && this.combo % 3 === 0 ? 'combo' : 'slice');
            if (this.combo === 6) motionAudio.speak('太帥了！六連斬！');
            this._spawnFloat(it.x, it.y, `${this.combo >= 3 ? `🔥${this.combo}連斬 ` : ''}+${gain}`, it.color);
          }
          this._spawnBurst(it.x, it.y, it.color, 12);
          // 切成兩半飛開！
          [-1, 1].forEach((dir) => {
            this.sliceHalves.push({
              emoji: it.emoji, x: it.x + dir * 10, y: it.y,
              vx: dir * (110 + Math.random() * 60), vy: -120,
              rot: it.rot, vrot: dir * 8, life: 0.65
            });
          });
        }
      }
    }

    for (let i = this.sliceHalves.length - 1; i >= 0; i -= 1) {
      const h = this.sliceHalves[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy += 480 * dt;
      h.rot += h.vrot * dt;
      h.life -= dt;
      if (h.life <= 0) this.sliceHalves.splice(i, 1);
    }
  }

  // =========================================================
  // 遊戲二：⚡ 開合跳集氣打魔王
  // =========================================================
  _updateBossJackGame(dt, pose) {
    const gr = GRADE_LEVELS[this.grade] || GRADE_LEVELS.mid;
    if (this.bossHitFlash > 0) this.bossHitFlash = Math.max(0, this.bossHitFlash - dt * 5);

    if (pose.jackJustCompleted) {
      this.reps += 1;
      this.kcal += 0.45;
      const now = performance.now();
      this.combo = (now - this.lastRepTs < 2400) ? this.combo + 1 : 1;
      this.lastRepTs = now;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;

      const dmg = this.combo >= 5 ? 2 : 1;
      const gain = 25 * dmg;
      this.score += gain;
      motionAudio.play('jack_hit');

      // 從角色位置發射超帥黃金氣功躲避球飛向魔王！
      this.energyBalls.push({
        x: pose.bodyX * CANVAS_W,
        y: CANVAS_H - 90,
        tx: CANVAS_W / 2,
        ty: 135,
        t: 0,
        dmg,
        isFever: this.combo >= 5
      });

      if (this.reps % 5 === 0) {
        motionAudio.speak(`已經 ${this.reps} 下了，超標準！加油！`);
      }
    }

    for (let i = this.energyBalls.length - 1; i >= 0; i -= 1) {
      const eb = this.energyBalls[i];
      eb.t += dt * 4.2;
      if (eb.t >= 1) {
        this.energyBalls.splice(i, 1);
        this.bossHp -= eb.dmg;
        this.bossHitFlash = 1;
        this.screenShake = eb.isFever ? 10 : 6;
        this._spawnBurst(eb.tx, eb.ty, eb.isFever ? '#FACC15' : '#38BDF8', 14);
        this._spawnFloat(eb.tx + (Math.random() - 0.5) * 60, eb.ty - 15, eb.isFever ? `🔥 狂熱重擊 -${eb.dmg}！` : `💥 命中 -${eb.dmg}`, '#FEF08A');

        if (this.bossHp <= 0) {
          this.bossKOs += 1;
          this.score += 220;
          motionAudio.play('boss_ko');
          this.screenShake = 16;
          this._spawnBurst(CANVAS_W / 2, 135, '#FACC15', 30);
          const boss = RAID_BOSSES[this.bossIndex % RAID_BOSSES.length];
          motionAudio.speak(`太強了！成功擊倒${boss.name}！`, true);
          this._spawnFloat(CANVAS_W / 2, 120, `🏆 擊倒 ${boss.name}！+220分！`, '#4ADE80');

          this.bossIndex += 1;
          this.bossMaxHp = gr.bossBase + this.bossIndex * 4;
          this.bossHp = this.bossMaxHp;
        }
      }
    }
  }

  // =========================================================
  // 遊戲三：🏀 深蹲閃躲避球
  // =========================================================
  _updateSquatDodgeGame(dt, pose) {
    const gr = GRADE_LEVELS[this.grade] || GRADE_LEVELS.mid;
    this.kcal += dt * 0.14;
    this.threatTimer -= dt;

    if (this.threatTimer <= 0) {
      const rnd = Math.random();
      let kind = 'high'; // 'high'(深蹲閃!) | 'low'(起跳閃!) | 'lane'(左右閃!) | 'star'(左右接星星!)
      if (rnd < 0.34) kind = 'high';
      else if (rnd < 0.62) kind = 'low';
      else if (rnd < 0.84) kind = 'lane';
      else kind = 'star';

      const lane = Math.floor(Math.random() * 3); // 0=左, 1=中, 2=右
      this.threats.push({ kind, lane, z: 0.05, speed: (0.48 + Math.random() * 0.12) * gr.speed });
      this.threatTimer = (1.55 + Math.random() * 0.55) * gr.spawnRate;

      if (kind === 'high') {
        this.bannerMsg = '⬇️ 高空火焰大球！快深蹲！！';
        this.bannerColor = '#FB7185';
        motionAudio.speak('高球來了，快深蹲！');
      } else if (kind === 'low') {
        this.bannerMsg = '🙌 滾地閃電低球！快跳／舉高雙手！！';
        this.bannerColor = '#FACC15';
        motionAudio.speak('低球來了，跳起來！');
      } else if (kind === 'lane') {
        const laneNames = ['左邊', '中間', '右邊'];
        this.bannerMsg = `🏃 躲避球衝向【${laneNames[lane]}】，快側步閃開！`;
        this.bannerColor = '#38BDF8';
      } else {
        this.bannerMsg = '⭐ 獎勵金星飛來了！側步去接！';
        this.bannerColor = '#4ADE80';
      }
    }

    const playerLane = pose.bodyX < 0.36 ? 0 : pose.bodyX > 0.64 ? 2 : 1;

    for (let i = this.threats.length - 1; i >= 0; i -= 1) {
      const th = this.threats[i];
      th.z += th.speed * dt;

      if (th.z >= 1.0) {
        this.threats.splice(i, 1);
        const px = pose.bodyX * CANVAS_W;

        if (th.kind === 'star') {
          if (playerLane === th.lane) {
            this.score += 45;
            this.reps += 1;
            motionAudio.play('gold');
            this._spawnBurst(px, CANVAS_H * 0.55, '#FACC15', 14);
            this._spawnFloat(px, CANVAS_H * 0.45, '⭐ 接到金星！+45', '#FEF08A');
          }
          continue;
        }

        let dodged = false;
        if (th.kind === 'high') dodged = pose.squatting;
        else if (th.kind === 'low') dodged = pose.jumping || pose.handsUp;
        else if (th.kind === 'lane') dodged = playerLane !== th.lane;

        if (dodged) {
          this.reps += 1;
          this.kcal += 0.42;
          this.combo += 1;
          if (this.combo > this.bestCombo) this.bestCombo = this.combo;
          const pts = 30 + Math.min(30, this.combo * 5);
          this.score += pts;
          motionAudio.play('dodge_ok');
          const okTxt = th.kind === 'high' ? `✅ 完美深蹲！+${pts}` : th.kind === 'low' ? `✅ 帥氣跳閃！+${pts}` : `✅ 神級走位！+${pts}`;
          this._spawnFloat(px, CANVAS_H * 0.45, okTxt, '#4ADE80');
        } else {
          this.hearts -= 1;
          this.combo = 0;
          this.hitFlash = 1;
          this.screenShake = 12;
          motionAudio.play('hurt');
          this._spawnBurst(px, CANVAS_H * 0.55, '#EF4444', 16);
          this._spawnFloat(px, CANVAS_H * 0.45, '💥 被球砸到了！-1❤️', '#FCA5A5');
          if (this.hearts <= 0) {
            this._endRound('hearts');
            return;
          }
        }
      }
    }
  }

  _spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        size: 4 + Math.random() * 5,
        color,
        life: 0.28 + Math.random() * 0.35
      });
    }
  }

  _spawnFloat(x, y, text, color) {
    this.floatTexts.push({ x, y, text, color, life: 1.25 });
  }

  _emitHud() {
    if (!this.hooks.onHudUpdate) return;
    const def = GAME_MODES.find((g) => g.id === this.gameId) || GAME_MODES[0];
    this.hooks.onHudUpdate({
      state: this.state,
      gameId: this.gameId,
      gameName: `${def.emoji} ${def.name}`,
      score: this.score,
      timeLeft: Math.ceil(this.timeLeft),
      combo: this.combo,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      reps: this.reps,
      kcal: this.kcal.toFixed(1),
      bossKOs: this.bossKOs,
      fever: this.feverTimer > 0
    });
  }

  // =========================================================
  // 60fps 教室 AR 實景＋發光骨架＋3 大遊戲渲染器
  // =========================================================
  _render(pose) {
    const ctx = this.ctx;
    ctx.save();
    if (this.screenShake > 0.4) {
      ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
    }

    // 1. 背景：開啟鏡頭時顯示「左右鏡像真實教室實景 AR」，沒鏡頭時顯示「雨天台灣教室霓虹舞台」！
    if (pose.hasCamera && this.vision.video.readyState >= 2) {
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(this.vision.video, -CANVAS_W, 0, CANVAS_W, CANVAS_H);
      ctx.restore();
      ctx.fillStyle = 'rgba(11, 17, 32, 0.38)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, '#0F1B33');
      grad.addColorStop(0.65, '#172542');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // 教室窗外雨滴＋黑板光框
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 2;
      for (const rd of this.rainDrops) {
        ctx.beginPath();
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - 5, rd.y + rd.len);
        ctx.stroke();
      }
      // 教室地面透視格線
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.5;
      for (let gx = 0; gx <= CANVAS_W; gx += 72) {
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 2 + (gx - CANVAS_W / 2) * 0.45, CANVAS_H * 0.66);
        ctx.lineTo(gx, CANVAS_H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H * 0.66);
      ctx.lineTo(CANVAS_W, CANVAS_H * 0.66);
      ctx.stroke();
    }

    // 2. 繪製 AR 發光骨架（MediaPipe）或 動態虛擬體育小將角色（觸控模式！）
    this._renderPlayerAR(ctx, pose);

    // 3. 繪製各遊戲專屬內容（全部 9 款！）
    if (this.gameId === 'slice') this._renderSliceGame(ctx);
    else if (this.gameId === 'boss_jack') this._renderBossJackGame(ctx, pose);
    else if (this.gameId === 'squat_dodge') this._renderSquatDodgeGame(ctx, pose);
    else renderExtraGame(this, this.gameId, ctx, pose);

    // 4. 雙手光劍軌跡（僅在切作業關卡、有揮動時繪製左手藍刃／右手金刃！）
    if (this.gameId === 'slice') {
      this._renderKatanaTrail(ctx, this.leftTrail, '#38BDF8', '#E0F2FE');
      this._renderKatanaTrail(ctx, this.rightTrail, '#FACC15', '#FEF9C3');
    }

    // 5. 共用粒子與飄字
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.size), Math.round(p.size));
    }

    ctx.font = '900 22px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    for (const f of this.floatTexts) {
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.fillStyle = '#090D16';
      ctx.fillText(f.text, f.x + 2, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // 扣血紅光閃爍
    if (this.hitFlash > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${this.hitFlash * 0.42})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    // 狂熱金色邊框
    if (this.feverTimer > 0) {
      ctx.strokeStyle = this.tick % 10 < 5 ? '#FACC15' : '#38BDF8';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, CANVAS_W - 8, CANVAS_H - 8);
    }

    ctx.restore();
  }

  _renderPlayerAR(ctx, pose) {
    // 開啟真人鏡頭時：保持畫面超潔淨！絕不疊畫火柴人，也不亂拉畫面外關節的線條！
    if (pose.hasCamera) {
      const inFrame = (pt) => pt && (pt.visibility ?? 1) > 0.55 && pt.x > 0.01 && pt.x < 0.99 && pt.y > 0.01 && pt.y < 0.99;

      if (pose.landmarks) {
        const lm = pose.landmarks;
        // 只有老師主動點開「🦴 骨架線：開」時才繪製，且嚴格過濾出鏡／低信心關節！
        if (this.showSkeleton) {
          ctx.save();
          ctx.strokeStyle = pose.squatting ? '#4ADE80' : pose.handsUp ? '#FACC15' : 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          for (const [a, b] of POSE_CONNECTIONS) {
            if (!inFrame(lm[a]) || !inFrame(lm[b])) continue;
            ctx.beginPath();
            ctx.moveTo(lm[a].x * CANVAS_W, lm[a].y * CANVAS_H);
            ctx.lineTo(lm[b].x * CANVAS_W, lm[b].y * CANVAS_H);
            ctx.stroke();
          }
          ctx.restore();
        }
        // 只在雙手腕部畫超乾淨的發光能量環（方便切作業與舉手對位！）
        [lm[15], lm[16]].forEach((hand, i) => {
          if (!inFrame(hand)) return;
          ctx.save();
          ctx.beginPath();
          ctx.arc(hand.x * CANVAS_W, hand.y * CANVAS_H, 14, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(250, 204, 21, 0.35)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = i === 0 ? '#38BDF8' : '#FACC15';
          ctx.stroke();
          ctx.restore();
        });
      }
      return;
    }

    // 未開鏡頭（觸控／鍵盤模式）才繪製可愛動態體感小將角色！
    const cx = pose.bodyX * CANVAS_W;
    const baseY = CANVAS_H - 54;
    const jumpOff = pose.jumping ? 34 : 0;
    const squatH = pose.squatting ? 34 : 0;
    const headY = baseY - 102 - jumpOff + squatH;
    const bodyTop = headY + 24;
    const hipY = baseY - 40 - jumpOff + squatH * 0.55;

    ctx.save();
    ctx.strokeStyle = pose.squatting ? '#4ADE80' : pose.handsUp ? '#FACC15' : '#38BDF8';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, bodyTop);
    ctx.lineTo(cx, hipY);
    const legSpread = pose.handsUp ? 30 : pose.squatting ? 26 : 16;
    ctx.moveTo(cx, hipY);
    ctx.lineTo(cx - legSpread, baseY - jumpOff * 0.6);
    ctx.moveTo(cx, hipY);
    ctx.lineTo(cx + legSpread, baseY - jumpOff * 0.6);
    const handY = pose.handsUp ? headY - 22 : bodyTop + 26;
    const handSpread = pose.handsUp ? 44 : 38;
    ctx.moveTo(cx, bodyTop + 10);
    ctx.lineTo(cx - handSpread, handY);
    ctx.moveTo(cx, bodyTop + 10);
    ctx.lineTo(cx + handSpread, handY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, headY, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD6A5';
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - 20, headY - 22, 40, 10);
    ctx.restore();
  }

  _renderKatanaTrail(ctx, trail, outerCol, innerCol) {
    if (trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i += 1) {
      const d = Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
      if (d > 155) continue;
      const ratio = i / trail.length;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.strokeStyle = outerCol;
      ctx.lineWidth = 3 + ratio * 10;
      ctx.stroke();
      ctx.strokeStyle = innerCol;
      ctx.lineWidth = 1.5 + ratio * 4;
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderSliceGame(ctx) {
    for (const it of this.sliceItems) {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      ctx.beginPath();
      ctx.arc(0, 0, it.r, 0, Math.PI * 2);
      ctx.fillStyle = it.type === 'bomb' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(15, 23, 42, 0.62)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = it.color;
      ctx.stroke();
      ctx.font = '38px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.emoji, 0, 2);
      ctx.restore();
    }

    for (const h of this.sliceHalves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, h.life * 1.4);
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.font = '26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.emoji, 0, 0);
      ctx.restore();
    }
  }

  _renderBossJackGame(ctx, pose) {
    const boss = RAID_BOSSES[this.bossIndex % RAID_BOSSES.length];
    const bx = CANVAS_W / 2 + Math.sin(this.tick * 0.06) * 28;
    const by = 132 + Math.sin(this.tick * 0.1) * 8;

    // 魔王本體與血條
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, 58, 0, Math.PI * 2);
    ctx.fillStyle = this.bossHitFlash > 0 ? '#FFFFFF' : boss.color;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = boss.accent;
    ctx.stroke();
    ctx.font = '56px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(boss.emoji, bx, by + 3);
    ctx.restore();

    // 魔王名字＋超大血條（教室後排也看得一清二楚！）
    const bw = 380;
    const bx0 = CANVAS_W / 2 - bw / 2;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.8)';
    ctx.fillRect(bx0 - 10, 14, bw + 20, 48);
    ctx.fillStyle = '#FEF08A';
    ctx.font = '900 16px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${boss.name}（已擊倒 ${this.bossKOs} 隻）`, CANVAS_W / 2, 34);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(bx0, 42, bw, 14);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(bx0, 42, bw * Math.max(0, this.bossHp / Math.max(1, this.bossMaxHp)), 14);

    // 飛向魔王的黃金氣功躲避球！
    for (const eb of this.energyBalls) {
      const cx = eb.x + (eb.tx - eb.x) * eb.t;
      const cy = eb.y + (eb.ty - eb.y) * eb.t;
      ctx.beginPath();
      ctx.arc(cx, cy, eb.isFever ? 24 : 18, 0, Math.PI * 2);
      ctx.fillStyle = eb.isFever ? '#FACC15' : '#38BDF8';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 超大字動作節奏引導提示！
    const cue = pose.handsUp ? '🧍 雙手放下完成 1 下！' : '🙌 雙手舉高跳起來！！';
    ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
    ctx.fillRect(CANVAS_W / 2 - 190, CANVAS_H - 54, 380, 40);
    ctx.strokeStyle = pose.handsUp ? '#4ADE80' : '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(CANVAS_W / 2 - 190, CANVAS_H - 54, 380, 40);
    ctx.fillStyle = pose.handsUp ? '#4ADE80' : '#FEF08A';
    ctx.font = '900 20px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${cue}（${this.reps} 下）`, CANVAS_W / 2, CANVAS_H - 27);
  }

  _renderSquatDodgeGame(ctx, pose) {
    // 繪製左／中／右三道跑道警示線
    const laneXs = [CANVAS_W * 0.22, CANVAS_W * 0.5, CANVAS_W * 0.78];
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    [CANVAS_W * 0.36, CANVAS_W * 0.64].forEach((lx) => {
      ctx.beginPath();
      ctx.moveTo(lx, 75);
      ctx.lineTo(lx, CANVAS_H);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    // 繪製飛來的 3D 透視躲避球與金星
    for (const th of this.threats) {
      const scale = 0.28 + th.z * 1.15;
      const r = 34 * scale;
      let tx = CANVAS_W / 2;
      let ty = 120 + th.z * 165;

      if (th.kind === 'high') {
        tx = CANVAS_W / 2;
        ty = 120 + th.z * 90;
        // 寬幅紅色高空火焰橫掃光束
        ctx.fillStyle = `rgba(239, 68, 68, ${0.22 + th.z * 0.45})`;
        ctx.fillRect(40, ty - r * 0.7, CANVAS_W - 80, r * 1.4);
      } else if (th.kind === 'low') {
        tx = CANVAS_W / 2;
        ty = 260 + th.z * 160;
        ctx.fillStyle = `rgba(250, 204, 21, ${0.22 + th.z * 0.45})`;
        ctx.fillRect(40, ty - r * 0.6, CANVAS_W - 80, r * 1.2);
      } else {
        tx = CANVAS_W / 2 + (laneXs[th.lane] - CANVAS_W / 2) * (0.35 + th.z * 0.65);
        ty = 140 + th.z * 210;
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, r, 0, Math.PI * 2);
      ctx.fillStyle = th.kind === 'star' ? '#FACC15' : th.kind === 'high' ? '#EF4444' : th.kind === 'low' ? '#F59E0B' : '#38BDF8';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.font = `${Math.round(32 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(th.kind === 'star' ? '⭐' : th.kind === 'low' ? '⚡' : '🏀', tx, ty + 2);
      ctx.restore();
    }

    // 頂部超大動作警報橫幅（後排同學一眼看懂要深蹲還是跳！）
    if (this.bannerMsg) {
      ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
      ctx.fillRect(CANVAS_W / 2 - 250, 14, 500, 42);
      ctx.strokeStyle = this.bannerColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(CANVAS_W / 2 - 250, 14, 500, 42);
      ctx.fillStyle = this.bannerColor;
      ctx.font = '900 20px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.bannerMsg, CANVAS_W / 2, 42);
    }

    // 目前偵測姿勢狀態膠囊
    const poseLabel = pose.squatting ? '⬇️ 深蹲閃避中！' : (pose.jumping || pose.handsUp) ? '🙌 起跳閃避中！' : '🧍 站姿備戰';
    ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
    ctx.fillRect(14, CANVAS_H - 44, 178, 32);
    ctx.fillStyle = pose.squatting ? '#4ADE80' : pose.jumping ? '#FACC15' : '#E2E8F0';
    ctx.font = '900 14px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(poseLabel, 24, CANVAS_H - 23);
  }
}
