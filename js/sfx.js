// 8-bit 體感街機音效引擎 ＋ 台灣體育老師中文語音教練（免外部音檔、離線秒響！）

class MotionAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voiceEnabled = true;
    this.lastSpeakTs = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = flag;
    if (flag && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  setVoiceEnabled(flag) {
    this.voiceEnabled = flag;
  }

  // 台灣中文語音加油教練（自動節流避免吵雜疊音！）
  speak(text, force = false) {
    if (this.muted || !this.voiceEnabled || !window.speechSynthesis) return;
    const now = performance.now();
    if (!force && now - this.lastSpeakTs < 2400) return;
    this.lastSpeakTs = now;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-TW';
      u.rate = 1.18;
      u.pitch = 1.08;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  _tone(freq, dur, type = 'square', vol = 0.09, delay = 0, slideTo = null) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  play(name) {
    if (this.muted) return;
    switch (name) {
      case 'slice':
        this._tone(780, 0.09, 'sawtooth', 0.08, 0, 1480);
        this._tone(520, 0.07, 'triangle', 0.07, 0.02, 1020);
        break;
      case 'combo':
        this._tone(659, 0.08, 'square', 0.08, 0);
        this._tone(880, 0.09, 'square', 0.09, 0.05);
        this._tone(1318, 0.14, 'triangle', 0.1, 0.1);
        break;
      case 'gold':
        this._tone(1046, 0.08, 'square', 0.09, 0);
        this._tone(1568, 0.16, 'triangle', 0.1, 0.07);
        break;
      case 'bomb':
        this._tone(180, 0.34, 'sawtooth', 0.14, 0, 42);
        this._tone(95, 0.36, 'square', 0.1, 0.04, 34);
        break;
      case 'jack_up':
        this._tone(440, 0.07, 'triangle', 0.08, 0, 660);
        break;
      case 'jack_hit':
        this._tone(523, 0.08, 'square', 0.09, 0, 880);
        this._tone(220, 0.14, 'sawtooth', 0.09, 0.06, 90);
        break;
      case 'boss_ko':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(f, 0.15, 'square', 0.1, i * 0.08));
        break;
      case 'dodge_ok':
        this._tone(587, 0.08, 'triangle', 0.08, 0, 988);
        break;
      case 'hurt':
        this._tone(210, 0.22, 'sawtooth', 0.12, 0, 75);
        break;
      case 'whistle':
        this._tone(2450, 0.16, 'sine', 0.08, 0, 2720);
        this._tone(2680, 0.24, 'sine', 0.08, 0.18, 2500);
        break;
      case 'victory':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this._tone(f, 0.14, 'square', 0.09, i * 0.085));
        break;
      case 'count':
        this._tone(480, 0.12, 'square', 0.08);
        break;
      default:
        break;
    }
  }
}

export const motionAudio = new MotionAudioEngine();
