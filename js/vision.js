// 三引擎教室零硬體體感核心：
// 1) AI 33點全身骨架模式（Google MediaPipe PoseLandmarker，100% 本機瀏覽器運算不上傳！）
// 2) 離線光流動態偵測模式（就算教室斷網或擋 CDN，開鏡頭依然能揮手切作業＆開合跳！）
// 3) 觸控大螢幕／滑鼠／鍵盤體感模擬模式（沒接鏡頭也能直接上台用手滑大螢幕狂玩！）

const MEDIAPIPE_VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const POSE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// MediaPipe 33 點全身關鍵骨架連線表（繪製炫炮 AR 發光火柴人！）
export const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]
];

export class MotionVisionTracker {
  constructor(videoEl, onStatusChange) {
    this.video = videoEl;
    this.onStatusChange = onStatusChange || (() => {});

    this.mode = 'touch'; // 'touch' | 'optical' | 'mediapipe'
    this.stream = null;
    this.poseLandmarker = null;
    this.lastVideoTime = -1;

    // 離線光流偵測用迷你緩衝畫布（40x30 超低負載 60fps！）
    this.optW = 40;
    this.optH = 30;
    this.optCanvas = document.createElement('canvas');
    this.optCanvas.width = this.optW;
    this.optCanvas.height = this.optH;
    this.optCtx = this.optCanvas.getContext('2d', { willReadFrequently: true });
    this.prevGray = null;

    // 1 秒身高校正基準線（自動適應國小一年級～六年級各種身高！）
    this.standShoulderY = 0.42;
    this.standHeadY = 0.25;
    this.calibrated = false;

    // 開合跳狀態機（手舉高 -> 手放下 = 完整 1 下！）
    this.jackPhase = 'down'; // 'down' | 'up'
    this.lastJackTs = 0;

    // 統一對外輸出的標準化體感狀態（所有座標皆為 0..1 鏡像螢幕座標！）
    this.pose = {
      hasCamera: false,
      engineLabel: '👆 觸控／鍵盤模式',
      landmarks: null, // 若為 MediaPipe 則含 33 點（已水平鏡像）
      leftHand: { x: 0.3, y: 0.55, vx: 0, vy: 0, active: false },
      rightHand: { x: 0.7, y: 0.55, vx: 0, vy: 0, active: false },
      bodyX: 0.5,
      bodyY: 0.45,
      handsUp: false,
      leftHandHigh: false,
      rightHandHigh: false,
      squatting: false,
      jumping: false,
      jackJustCompleted: false,
      motionEnergy: 0
    };

    // 觸控／滑鼠／鍵盤模擬輸入緩衝
    this.sim = {
      pointerX: 0.5,
      pointerY: 0.5,
      pointerDown: false,
      pointerActiveTimer: 0,
      keys: new Set(),
      simJackPulse: 0,
      simJumpPulse: 0,
      simEnergyPulse: 0,
      pendingSimJack: false
    };
  }

  async enableCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._setStatus('touch', '👆 此裝置無鏡頭，使用觸控／鍵盤模式');
      return { ok: false, reason: 'no_media_devices' };
    }
    try {
      this._setStatus('optical', '🎥 正在啟動教室前鏡頭...');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      this.video.srcObject = this.stream;
      await this.video.play();
      this.pose.hasCamera = true;
      this.prevGray = null;
      this._setStatus('optical', '⚡ 鏡頭已開啟（光流體感就緒，正在載入 AI 全身骨架...）');

      // 背景非同步嘗試載入 MediaPipe 33 點 AI 骨架（成功則升級為 AI 精準模式，失敗則無縫維持離線光流模式！）
      this._loadMediaPipeAsync();
      return { ok: true };
    } catch (err) {
      this.pose.hasCamera = false;
      this._setStatus('touch', '👆 未授權鏡頭，切換為大螢幕觸控／鍵盤模式');
      return { ok: false, reason: err?.name || 'denied' };
    }
  }

  async _loadMediaPipeAsync() {
    if (this.poseLandmarker) {
      this.mode = 'mediapipe';
      this._setStatus('mediapipe', '🦴 AI 33點全身骨架追蹤中（本機零上傳）');
      return;
    }
    try {
      const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000));
      const mod = await Promise.race([import(MEDIAPIPE_VISION_URL), timeoutPromise]);
      const { FilesetResolver, PoseLandmarker } = mod;
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1
      });
      if (this.pose.hasCamera) {
        this.mode = 'mediapipe';
        this._setStatus('mediapipe', '🦴 AI 33點全身骨架追蹤中（本機零上傳）');
      }
    } catch {
      if (this.pose.hasCamera) {
        this.mode = 'optical';
        this._setStatus('optical', '⚡ 離線光流鏡頭體感中（免網路也能揮手＆跳！）');
      }
    }
  }

  disableCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) this.video.srcObject = null;
    this.pose.hasCamera = false;
    this.pose.landmarks = null;
    this._setStatus('touch', '👆 大螢幕觸控／鍵盤模式');
  }

  // 1 秒身高校正：記住目前站立時的肩膀／頭部高度！
  calibrateStanding() {
    if (this.pose.landmarks) {
      const lm = this.pose.landmarks;
      const shY = ((lm[11]?.y || 0.42) + (lm[12]?.y || 0.42)) / 2;
      const hdY = lm[0]?.y || 0.25;
      this.standShoulderY = Math.max(0.22, Math.min(0.68, shY));
      this.standHeadY = Math.max(0.1, Math.min(0.55, hdY));
      this.calibrated = true;
      return true;
    }
    this.standShoulderY = 0.42;
    this.standHeadY = 0.25;
    this.calibrated = true;
    return true;
  }

  // 觸控／鍵盤一鍵觸發開合跳、原地衝刺或跳躍（沒鏡頭時超好玩！）
  triggerSimJack() {
    this.sim.simJackPulse = 0.26;
    this.sim.simJumpPulse = 0.38;
    this.sim.simEnergyPulse = 0.48;
    this.sim.pendingSimJack = true;
  }

  _setStatus(mode, label) {
    this.mode = mode;
    this.pose.engineLabel = label;
    this.onStatusChange({ mode, label, hasCamera: this.pose.hasCamera });
  }

  update(dt) {
    this.pose.jackJustCompleted = this.sim.pendingSimJack;
    this.sim.pendingSimJack = false;

    if (this.sim.pointerActiveTimer > 0) this.sim.pointerActiveTimer = Math.max(0, this.sim.pointerActiveTimer - dt);
    if (this.sim.simJackPulse > 0) this.sim.simJackPulse = Math.max(0, this.sim.simJackPulse - dt);
    if (this.sim.simJumpPulse > 0) this.sim.simJumpPulse = Math.max(0, this.sim.simJumpPulse - dt);
    if (this.sim.simEnergyPulse > 0) this.sim.simEnergyPulse = Math.max(0, this.sim.simEnergyPulse - dt);

    if (this.pose.hasCamera && this.video.readyState >= 2) {
      if (this.mode === 'mediapipe' && this.poseLandmarker) {
        this._updateMediaPipe(dt);
      } else {
        this._updateOpticalFlow(dt);
      }
    } else {
      this._updateTouchSimulator(dt);
    }

    // 即使開了鏡頭，也允許老師／學生同時用觸控滑動或鍵盤輔助測試！
    if (this.pose.hasCamera && (this.sim.pointerDown || this.sim.keys.size > 0 || this.sim.simJackPulse > 0 || this.sim.simEnergyPulse > 0)) {
      this._mergeSimOverride(dt);
    }

    return this.pose;
  }

  _updateMediaPipe(dt) {
    const nowMs = performance.now();
    if (this.video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.video.currentTime;

    let res;
    try {
      res = this.poseLandmarker.detectForVideo(this.video, nowMs);
    } catch {
      this._updateOpticalFlow(dt);
      return;
    }

    const raw = res?.landmarks?.[0];
    if (!raw || raw.length < 25) {
      this.pose.landmarks = null;
      return;
    }

    const lm = raw.map((pt) => ({ x: 1 - pt.x, y: pt.y, z: pt.z, visibility: pt.visibility ?? 1 }));
    this.pose.landmarks = lm;

    const smooth = (prev, next, alpha = 0.45) => prev + (next - prev) * alpha;
    const lw = lm[15];
    const rw = lm[16];
    const ls = lm[11];
    const rs = lm[12];
    const nose = lm[0];

    const prevLX = this.pose.leftHand.x;
    const prevLY = this.pose.leftHand.y;
    const prevRX = this.pose.rightHand.x;
    const prevRY = this.pose.rightHand.y;

    this.pose.leftHand.x = smooth(prevLX, lw.x, 0.52);
    this.pose.leftHand.y = smooth(prevLY, lw.y, 0.52);
    this.pose.leftHand.vx = (this.pose.leftHand.x - prevLX) / Math.max(0.01, dt);
    this.pose.leftHand.vy = (this.pose.leftHand.y - prevLY) / Math.max(0.01, dt);
    this.pose.leftHand.active = (lw.visibility ?? 1) > 0.35;

    this.pose.rightHand.x = smooth(prevRX, rw.x, 0.52);
    this.pose.rightHand.y = smooth(prevRY, rw.y, 0.52);
    this.pose.rightHand.vx = (this.pose.rightHand.x - prevRX) / Math.max(0.01, dt);
    this.pose.rightHand.vy = (this.pose.rightHand.y - prevRY) / Math.max(0.01, dt);
    this.pose.rightHand.active = (rw.visibility ?? 1) > 0.35;

    const shoulderX = (ls.x + rs.x) / 2;
    const shoulderY = (ls.y + rs.y) / 2;
    this.pose.bodyX = smooth(this.pose.bodyX, Math.max(0.08, Math.min(0.92, shoulderX)), 0.38);
    this.pose.bodyY = smooth(this.pose.bodyY, shoulderY, 0.38);

    if (!this.calibrated && shoulderY > 0.22 && shoulderY < 0.62) {
      this.standShoulderY = smooth(this.standShoulderY, shoulderY, 0.015);
      this.standHeadY = smooth(this.standHeadY, nose.y, 0.015);
    }

    const leftHigh = lw.y < shoulderY - 0.03;
    const rightHigh = rw.y < shoulderY - 0.03;
    const bothUp = leftHigh && rightHigh;
    const bothDown = lw.y > shoulderY + 0.04 && rw.y > shoulderY + 0.04;
    this.pose.leftHandHigh = leftHigh;
    this.pose.rightHandHigh = rightHigh;
    this.pose.handsUp = bothUp;

    const t = performance.now();
    if (bothUp && this.jackPhase === 'down') {
      this.jackPhase = 'up';
    } else if (bothDown && this.jackPhase === 'up' && t - this.lastJackTs > 260) {
      this.jackPhase = 'down';
      this.lastJackTs = t;
      this.pose.jackJustCompleted = true;
    }

    this.pose.squatting = shoulderY > this.standShoulderY + 0.105 || nose.y > this.standHeadY + 0.13;
    this.pose.jumping = shoulderY < this.standShoulderY - 0.07 || bothUp;
    const rawEnergy = (Math.hypot(this.pose.leftHand.vx, this.pose.leftHand.vy) + Math.hypot(this.pose.rightHand.vx, this.pose.rightHand.vy)) * 0.22;
    this.pose.motionEnergy = smooth(this.pose.motionEnergy, Math.min(1, rawEnergy), 0.35);
  }

  _updateOpticalFlow(dt) {
    const w = this.optW;
    const h = this.optH;
    this.optCtx.save();
    this.optCtx.scale(-1, 1);
    this.optCtx.drawImage(this.video, -w, 0, w, h);
    this.optCtx.restore();

    const data = this.optCtx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      gray[i] = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
    }

    if (!this.prevGray) {
      this.prevGray = gray;
      return;
    }

    let sumLX = 0; let sumLY = 0; let cntL = 0;
    let sumRX = 0; let sumRY = 0; let cntR = 0;
    let topMotion = 0; let botMotion = 0; let totalMotion = 0;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const diff = Math.abs(gray[y * w + x] - this.prevGray[y * w + x]);
        if (diff > 32) {
          totalMotion += 1;
          if (y < h * 0.42) topMotion += 1;
          if (y > h * 0.58) botMotion += 1;
          if (x < w / 2) {
            sumLX += x / w; sumLY += y / h; cntL += 1;
          } else {
            sumRX += x / w; sumRY += y / h; cntR += 1;
          }
        }
      }
    }
    this.prevGray = gray;

    const prevLX = this.pose.leftHand.x;
    const prevLY = this.pose.leftHand.y;
    const prevRX = this.pose.rightHand.x;
    const prevRY = this.pose.rightHand.y;

    if (cntL >= 8) {
      this.pose.leftHand.x += (sumLX / cntL - prevLX) * 0.48;
      this.pose.leftHand.y += (sumLY / cntL - prevLY) * 0.48;
      this.pose.leftHand.active = true;
    } else {
      this.pose.leftHand.active = false;
    }
    if (cntR >= 8) {
      this.pose.rightHand.x += (sumRX / cntR - prevRX) * 0.48;
      this.pose.rightHand.y += (sumRY / cntR - prevRY) * 0.48;
      this.pose.rightHand.active = true;
    } else {
      this.pose.rightHand.active = false;
    }

    this.pose.leftHand.vx = (this.pose.leftHand.x - prevLX) / Math.max(0.01, dt);
    this.pose.leftHand.vy = (this.pose.leftHand.y - prevLY) / Math.max(0.01, dt);
    this.pose.rightHand.vx = (this.pose.rightHand.x - prevRX) / Math.max(0.01, dt);
    this.pose.rightHand.vy = (this.pose.rightHand.y - prevRY) / Math.max(0.01, dt);

    if (cntL + cntR >= 8) {
      const cx = (sumLX + sumRX) / (cntL + cntR);
      this.pose.bodyX += (cx - this.pose.bodyX) * 0.25;
    }

    const t = performance.now();
    const highBurst = topMotion > 18;
    this.pose.handsUp = highBurst;
    this.pose.leftHandHigh = this.pose.leftHand.active && this.pose.leftHand.y < 0.4;
    this.pose.rightHandHigh = this.pose.rightHand.active && this.pose.rightHand.y < 0.4;
    if (highBurst && this.jackPhase === 'down') {
      this.jackPhase = 'up';
    } else if (!highBurst && this.jackPhase === 'up' && t - this.lastJackTs > 360) {
      this.jackPhase = 'down';
      this.lastJackTs = t;
      this.pose.jackJustCompleted = true;
    }

    this.pose.squatting = botMotion > topMotion * 1.8 && botMotion > 12;
    this.pose.jumping = highBurst;
    const targetE = Math.min(1, totalMotion / 75);
    this.pose.motionEnergy += (targetE - this.pose.motionEnergy) * 0.4;
  }

  _updateTouchSimulator(dt) {
    const keys = this.sim.keys;
    let dx = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;

    if (dx !== 0) {
      this.pose.bodyX = Math.max(0.1, Math.min(0.9, this.pose.bodyX + dx * dt * 1.1));
    } else if (this.sim.pointerDown || this.sim.pointerActiveTimer > 0) {
      this.pose.bodyX += (this.sim.pointerX - this.pose.bodyX) * Math.min(1, dt * 12);
    }

    const prevRX = this.pose.rightHand.x;
    const prevRY = this.pose.rightHand.y;
    if (this.sim.pointerDown || this.sim.pointerActiveTimer > 0) {
      this.pose.rightHand.x = this.sim.pointerX;
      this.pose.rightHand.y = this.sim.pointerY;
      this.pose.rightHand.active = true;
      this.pose.leftHand.x = Math.max(0.05, Math.min(0.95, this.sim.pointerX - 0.06));
      this.pose.leftHand.y = Math.max(0.05, Math.min(0.95, this.sim.pointerY + 0.02));
      this.pose.leftHand.active = true;
    } else {
      this.pose.rightHand.x = this.pose.bodyX + 0.1;
      this.pose.rightHand.y = this.sim.simJackPulse > 0 ? 0.18 : 0.56;
      this.pose.leftHand.x = this.pose.bodyX - 0.1;
      this.pose.leftHand.y = this.sim.simJackPulse > 0 ? 0.18 : 0.56;
      this.pose.rightHand.active = false;
      this.pose.leftHand.active = false;
    }

    this.pose.rightHand.vx = (this.pose.rightHand.x - prevRX) / Math.max(0.01, dt);
    this.pose.rightHand.vy = (this.pose.rightHand.y - prevRY) / Math.max(0.01, dt);
    this.pose.leftHand.vx = this.pose.rightHand.vx;
    this.pose.leftHand.vy = this.pose.rightHand.vy;

    this.pose.squatting = keys.has('ArrowDown') || keys.has('KeyS') || keys.has('SquatBtn');
    this.pose.handsUp = this.sim.simJackPulse > 0 || keys.has('ArrowUp') || keys.has('KeyW');
    this.pose.leftHandHigh = this.pose.handsUp || (this.pose.leftHand.active && this.pose.leftHand.y < 0.38);
    this.pose.rightHandHigh = this.pose.handsUp || (this.pose.rightHand.active && this.pose.rightHand.y < 0.38);
    this.pose.jumping = this.sim.simJumpPulse > 0 || keys.has('ArrowUp') || keys.has('KeyW');
    this.pose.bodyY = this.pose.squatting ? 0.68 : this.pose.jumping ? 0.28 : 0.45;

    const handSpd = Math.hypot(this.pose.rightHand.vx, this.pose.rightHand.vy) * 0.25;
    const simActive = (this.sim.simEnergyPulse > 0 ? 0.92 : 0) + (dx !== 0 ? 0.65 : 0) + Math.min(0.85, handSpd);
    this.pose.motionEnergy += (Math.min(1, simActive) - this.pose.motionEnergy) * Math.min(1, dt * 10);
  }

  _mergeSimOverride(dt) {
    if (this.sim.pointerDown) {
      this.pose.rightHand.x = this.sim.pointerX;
      this.pose.rightHand.y = this.sim.pointerY;
      this.pose.rightHand.active = true;
    }
    if (this.sim.keys.has('ArrowDown') || this.sim.keys.has('KeyS') || this.sim.keys.has('SquatBtn')) {
      this.pose.squatting = true;
    }
    if (this.sim.simJumpPulse > 0 || this.sim.keys.has('ArrowUp') || this.sim.keys.has('KeyW')) {
      this.pose.jumping = true;
      this.pose.handsUp = true;
    }
    if (this.sim.keys.has('ArrowLeft') || this.sim.keys.has('KeyA')) {
      this.pose.bodyX = Math.max(0.1, this.pose.bodyX - dt * 1.0);
    }
    if (this.sim.keys.has('ArrowRight') || this.sim.keys.has('KeyD')) {
      this.pose.bodyX = Math.min(0.9, this.pose.bodyX + dt * 1.0);
    }
  }
}
