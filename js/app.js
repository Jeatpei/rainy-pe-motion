// 雨天教室體感大作戰｜主控介面、鏡頭切換、身高校正、全班輪流接力榜與觸控綁定

import { motionAudio } from './sfx.js';
import { MotionVisionTracker } from './vision.js';
import { GAME_MODES, GRADE_LEVELS, RainyMotionArcade } from './games.js';

const STORAGE_KEY = 'rainy_pe_motion_v1';

function loadStore() {
  const defaults = {
    totalKcal: 0,
    totalReps: 0,
    lastPlayer: '第 1 組',
    leaderboard: [
      { name: '503 小宇', gameName: '🗡️ 凌空手刀切作業', reps: 24, kcal: 8.4, score: 540 },
      { name: '601 晴晴', gameName: '⚡ 開合跳集氣打魔王', reps: 32, kcal: 14.4, score: 1120 }
    ]
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw);
    return {
      ...defaults,
      ...p,
      leaderboard: Array.isArray(p.leaderboard) ? p.leaderboard : defaults.leaderboard
    };
  } catch {
    return defaults;
  }
}

const store = loadStore();
function saveStore() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const els = {
  video: $('#cam-video'),
  canvas: $('#ar-canvas'),
  stageOverlay: $('#stage-overlay'),
  visionDot: $('#vision-dot'),
  visionStatusLbl: $('#vision-status-lbl'),
  btnToggleCam: $('#btn-toggle-cam'),
  btnOverlayCam: $('#btn-overlay-cam'),
  btnCalibrate: $('#btn-calibrate'),
  btnToggleSkel: $('#btn-toggle-skel'),
  btnOpenLb: $('#btn-open-lb'),
  btnToggleAudio: $('#btn-toggle-audio'),

  // HUD
  hudGameLbl: $('#hud-game-lbl'),
  hudTimeVal: $('#hud-time-val'),
  hudScoreVal: $('#hud-score-val'),
  hudRepsVal: $('#hud-reps-val'),
  hudLifeVal: $('#hud-life-val'),

  // Controls
  btnStartRound: $('#btn-start-round'),
  startModeLbl: $('#start-mode-lbl'),
  btnStopRound: $('#btn-stop-round'),
  btnSimJack: $('#btn-sim-jack'),
  playerNameInput: $('#player-name-input'),
  modeList: $('#mode-list'),
  statTotalKcal: $('#stat-total-kcal'),
  statTotalReps: $('#stat-total-reps'),

  // Modals
  lbModal: $('#lb-modal'),
  lbTbody: $('#lb-tbody'),
  btnCloseLb: $('#btn-close-lb'),
  btnClearLb: $('#btn-clear-lb'),

  resultModal: $('#result-modal'),
  resTitle: $('#res-title'),
  resSummary: $('#res-summary'),
  btnResAgain: $('#btn-res-again'),
  btnResNextGame: $('#btn-res-next-game'),
  btnResLb: $('#btn-res-lb'),

  toast: $('#toast')
};

let toastTimer = null;
function showToast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2800);
}

let selectedGameId = 'slice';
let selectedGrade = 'mid';
let selectedCat = 'all';

// =========================================================
// 初始化三引擎體感追蹤器 ＋ 60fps AR 遊戲引擎
// =========================================================
const vision = new MotionVisionTracker(els.video, ({ mode, label, hasCamera }) => {
  els.visionStatusLbl.textContent = label;
  els.visionDot.classList.toggle('live', hasCamera);
  els.btnToggleCam.textContent = hasCamera ? '⏹️ 關閉鏡頭' : '🎥 開啟鏡頭體感';
  els.btnToggleCam.className = `btn btn-sm ${hasCamera ? 'btn-crimson' : 'btn-emerald'}`;
  if (mode === 'mediapipe') showToast('🦴 AI 33點全身骨架已上線！站起來揮手、深蹲、開合跳吧！');
});

const arcade = new RainyMotionArcade(els.canvas, vision, {
  onHudUpdate: (hud) => renderHud(hud),
  onRoundEnd: (res) => {
    const playerName = els.playerNameInput.value.trim() || '熱血挑戰者';
    store.lastPlayer = playerName;
    store.totalKcal = +(store.totalKcal + res.kcal).toFixed(1);
    store.totalReps += res.reps;
    store.leaderboard.push({
      name: playerName,
      gameName: res.gameName,
      reps: res.reps,
      kcal: res.kcal,
      score: res.score
    });
    store.leaderboard = store.leaderboard.sort((a, b) => b.score - a.score).slice(0, 15);
    saveStore();
    renderClassStats();

    els.resTitle.textContent = `🏆 ${playerName} 爆汗完賽！`;
    els.resSummary.innerHTML =
      `關卡：<strong>${res.gameName}</strong>（${GRADE_LEVELS[res.grade]?.label || ''}）<br>` +
      `本輪總分 <strong style="color:var(--gold);font-size:1.2rem;">${res.score} 分</strong>・完成動作 <strong>${res.reps} 次</strong>・預估燃脂 <strong style="color:var(--emerald);">${res.kcal} kcal</strong>` +
      (res.bossKOs > 0 ? `<br>💥 成功擊倒雨天魔王 <strong>${res.bossKOs} 隻</strong>！` : '') +
      `<br><span style="color:var(--sky);font-size:0.8rem;">✅ 已自動登錄全班接力排行榜，快換下一位同學上台！</span>`;
    els.resultModal.classList.add('open');
  }
});

// =========================================================
// UI 渲染
// =========================================================
function renderClassStats() {
  els.statTotalKcal.textContent = `${store.totalKcal.toFixed(1)} kcal`;
  els.statTotalReps.textContent = `${store.totalReps} 次`;
}

function renderHud(hud) {
  els.hudGameLbl.textContent = hud.gameName;
  els.hudTimeVal.textContent = `倒數 ${hud.timeLeft}s`;
  els.hudTimeVal.style.color = hud.timeLeft <= 10 ? '#FB7185' : '#FACC15';
  els.hudScoreVal.textContent = `${hud.score} 分`;
  els.hudRepsVal.textContent = `${hud.reps} 次（${hud.combo}x）`;
  const heartStr = hud.gameId === 'boss_jack'
    ? `💀KO ${hud.bossKOs}`
    : (hud.gameId === 'sprint' || hud.gameId === 'boxing')
      ? `🔥燃脂`
      : '❤️'.repeat(Math.max(0, hud.hearts));
  els.hudLifeVal.textContent = `${heartStr}・${hud.kcal}kcal`;
}

function renderModeList() {
  els.modeList.innerHTML = '';
  const list = selectedCat === 'all' ? GAME_MODES : GAME_MODES.filter((m) => m.cat === selectedCat);
  list.forEach((m) => {
    const active = selectedGameId === m.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mode-card${active ? ' active' : ''}`;
    btn.dataset.gameId = m.id;
    btn.innerHTML = `
      <div style="min-width:0;">
        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
          <span style="font-size:1.15rem;">${m.emoji}</span>
          <strong style="font-size:0.88rem;">${m.name}</strong>
          <span class="tag-chip">${m.tag}</span>
        </div>
        <div style="font-size:0.72rem;color:var(--ink-muted);margin-top:2px;">${m.desc}</div>
      </div>
      <span class="btn btn-sm ${active ? 'btn-gold' : 'btn-sky'}">開玩</span>
    `;
    btn.addEventListener('click', () => {
      selectedGameId = m.id;
      els.startModeLbl.textContent = m.short;
      renderModeList();
      startCurrentGame();
    });
    els.modeList.appendChild(btn);
  });
}

function renderLeaderboard() {
  const medals = ['🥇', '🥈', '🥉'];
  const list = [...store.leaderboard].sort((a, b) => b.score - a.score).slice(0, 15);
  if (!list.length) {
    els.lbTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--ink-muted);">目前還沒有紀錄，快叫第一位同學上台暖身！</td></tr>';
    return;
  }
  els.lbTbody.innerHTML = list.map((row, idx) => `
    <tr>
      <td style="font-weight:900;">${medals[idx] || `#${idx + 1}`}</td>
      <td style="font-weight:900;">${escapeHtml(row.name)}</td>
      <td>${escapeHtml(row.gameName)}</td>
      <td style="font-family:var(--font-num);color:var(--emerald);font-weight:800;">${row.reps}次・${Number(row.kcal).toFixed(1)}kcal</td>
      <td style="font-family:var(--font-num);color:var(--gold);font-weight:900;">${row.score}</td>
    </tr>
  `).join('');
}

function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function startCurrentGame() {
  els.stageOverlay.hidden = true;
  els.resultModal.classList.remove('open');
  arcade.startRound(selectedGameId, selectedGrade);
}

// =========================================================
// 事件綁定（鏡頭、1秒校正、觸控滑動切作業、鍵盤與按鈕）
// =========================================================
function bindEvents() {
  els.playerNameInput.value = store.lastPlayer || '第 1 組';

  const toggleCam = async () => {
    if (vision.pose.hasCamera) {
      vision.disableCamera();
      showToast('已關閉前鏡頭，切換回大螢幕觸控／鍵盤模式');
    } else {
      const res = await vision.enableCamera();
      if (res.ok) {
        showToast('🎥 鏡頭啟動成功！站定後可按「📏 1秒身高校正」更準確！');
      } else {
        showToast('💡 偵測不到鏡頭或未授權，放心！直接用手滑螢幕或下方按鈕照樣暢玩！');
      }
    }
  };
  els.btnToggleCam.addEventListener('click', toggleCam);
  els.btnOverlayCam.addEventListener('click', toggleCam);

  els.btnCalibrate.addEventListener('click', () => {
    vision.calibrateStanding();
    motionAudio.play('dodge_ok');
    showToast('📏 身高校正完成！深蹲與開合跳基準線已為這位同學量身鎖定！');
  });

  els.btnToggleSkel.addEventListener('click', () => {
    arcade.showSkeleton = !arcade.showSkeleton;
    els.btnToggleSkel.innerHTML = `🦴 <span class="hide-sm">骨架線：${arcade.showSkeleton ? '開' : '關'}</span>`;
    showToast(arcade.showSkeleton ? '🦴 已開啟 AR 發光骨架線（僅顯示畫面內高準度關節）' : '✨ 已切換為潔淨實景模式（鏡頭畫面無雜亂線條！）');
  });

  els.btnStartRound.addEventListener('click', startCurrentGame);
  els.btnResAgain.addEventListener('click', startCurrentGame);
  els.btnResNextGame.addEventListener('click', () => {
    const idx = GAME_MODES.findIndex((g) => g.id === selectedGameId);
    const next = GAME_MODES[(idx + 1) % GAME_MODES.length];
    selectedGameId = next.id;
    els.startModeLbl.textContent = next.short;
    renderModeList();
    startCurrentGame();
  });
  els.btnStopRound.addEventListener('click', () => {
    if (arcade.state === 'playing') {
      arcade._endRound('manual');
    } else {
      els.stageOverlay.hidden = false;
    }
  });

  // 年級體能強度切換
  $$('[data-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGrade = btn.dataset.grade;
      $$('[data-grade]').forEach((b) => b.classList.toggle('active', b === btn));
      showToast(`🎚️ 已切換難度：${GRADE_LEVELS[selectedGrade].label}`);
    });
  });

  // 9 合 1 遊戲分類頁籤
  $$('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCat = btn.dataset.cat;
      $$('[data-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      renderModeList();
    });
  });

  // 音效與語音教練三段開關
  let audioMode = 0;
  els.btnToggleAudio.addEventListener('click', () => {
    audioMode = (audioMode + 1) % 3;
    if (audioMode === 0) {
      motionAudio.setMuted(false);
      motionAudio.setVoiceEnabled(true);
      els.btnToggleAudio.textContent = '🔊';
      showToast('🔊 已開啟體感音效 ＋ 中文語音教練加油！');
    } else if (audioMode === 1) {
      motionAudio.setMuted(false);
      motionAudio.setVoiceEnabled(false);
      els.btnToggleAudio.textContent = '🔔';
      showToast('🔔 僅保留體感打擊音效（關閉語音播報）');
    } else {
      motionAudio.setMuted(true);
      els.btnToggleAudio.textContent = '🔇';
      showToast('🔇 已靜音');
    }
  });

  // 排行榜彈窗
  const openLb = () => {
    arcade.setPaused(true);
    renderLeaderboard();
    els.lbModal.classList.add('open');
  };
  els.btnOpenLb.addEventListener('click', openLb);
  els.btnResLb.addEventListener('click', () => {
    els.resultModal.classList.remove('open');
    openLb();
  });
  els.btnCloseLb.addEventListener('click', () => {
    els.lbModal.classList.remove('open');
    arcade.setPaused(false);
  });
  els.btnClearLb.addEventListener('click', () => {
    store.leaderboard = [];
    store.totalKcal = 0;
    store.totalReps = 0;
    saveStore();
    renderClassStats();
    renderLeaderboard();
    showToast('🗑️ 今日榜單已清空，歡迎下一個班級挑戰！');
  });

  // 大螢幕觸控／滑鼠直接揮砍切作業＆移動！
  const updatePointer = (e) => {
    const rect = els.canvas.getBoundingClientRect();
    vision.sim.pointerX = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    vision.sim.pointerY = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    vision.sim.pointerActiveTimer = 0.45;
  };
  els.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    vision.sim.pointerDown = true;
    updatePointer(e);
  });
  els.canvas.addEventListener('pointermove', updatePointer);
  const endPointer = () => { vision.sim.pointerDown = false; };
  els.canvas.addEventListener('pointerup', endPointer);
  els.canvas.addEventListener('pointercancel', endPointer);
  els.canvas.addEventListener('pointerleave', endPointer);

  // 下方觸控體感輔助按鈕（深蹲長按、左右跨步、一鍵開合跳！）
  els.btnSimJack.addEventListener('click', () => {
    vision.triggerSimJack();
    motionAudio.play('jack_up');
  });

  $$('[data-sim-key]').forEach((btn) => {
    const code = btn.dataset.simKey;
    const down = (e) => {
      e.preventDefault();
      vision.sim.keys.add(code);
      btn.classList.add('pressed');
    };
    const up = () => {
      vision.sim.keys.delete(code);
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    vision.sim.keys.add(e.code);
    if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) {
      vision.triggerSimJack();
    }
  });
  window.addEventListener('keyup', (e) => {
    vision.sim.keys.delete(e.code);
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

renderModeList();
renderClassStats();
bindEvents();
