/**
 * UI & Audio manager for Planetary Slingshot: Cosmic Journey.
 */

const STORAGE_KEY = 'planetary_slingshot_progress_v1';

export class SoundFX {
  constructor() {
    this.muted = false;
    this.musicVolume = 0.35;
    this.sfxVolume = 0.7;
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicTimer = null;
    this.musicMode = null;
    this.engineOsc = null;
    this.engineGain = null;
  }

  _ensureCtx() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted ? 0 : this.musicVolume;
      this.sfxGain.gain.value = this.muted ? 0 : this.sfxVolume;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMusicVolume(val) {
    this.musicVolume = Math.max(0, Math.min(1, val));
    if (this.musicGain && !this.muted) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.05);
    }
  }

  setSfxVolume(val) {
    this.sfxVolume = Math.max(0, Math.min(1, val));
    if (this.sfxGain && !this.muted) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(this.muted ? 0 : this.musicVolume, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, now, 0.04);
    }
    return this.muted;
  }

  startMusic(mode = 'menu') {
    if (this.musicMode === mode && this.musicTimer) return;
    this.stopMusic();
    this._ensureCtx();
    if (!this.ctx) return;

    this.musicMode = mode;
    const notes =
      mode === 'menu'
        ? [220, 261.63, 329.63, 392, 329.63, 261.63] // Calm A-minor cosmic pad
        : [196, 246.94, 293.66, 392, 329.63, 246.94]; // Focused G-major/minor pulse
    let step = 0;

    const playStep = () => {
      if (!this.ctx || this.musicMode !== mode) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[step % notes.length], now);
      step += 1;

      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.linearRampToValueAtTime(0.14, now + 0.15);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);

      osc.connect(noteGain);
      noteGain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.15);
    };

    playStep();
    this.musicTimer = setInterval(playStep, mode === 'menu' ? 950 : 750);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicMode = null;
  }

  startEngine() {
    this._ensureCtx();
    if (!this.ctx || this.engineOsc) return;
    const now = this.ctx.currentTime;
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = 'triangle';
    this.engineOsc.frequency.setValueAtTime(75, now);
    this.engineGain.gain.setValueAtTime(0.05, now);
    this.engineOsc.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start(now);
  }

  stopEngine() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.engineOsc = null;
      this.engineGain = null;
    }
  }

  playTone(freq, duration, type = 'sine', volume = 0.16, slideTo = null) {
    if (this.muted) return;
    this._ensureCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  launch() {
    this.playTone(220, 0.22, 'triangle', 0.14, 520);
  }

  star() {
    this.playTone(660, 0.14, 'sine', 0.12, 990);
  }

  crash() {
    this.playTone(150, 0.28, 'sawtooth', 0.14, 48);
  }

  win() {
    this.playTone(440, 0.18, 'sine', 0.12, 554);
    setTimeout(() => this.playTone(554, 0.18, 'sine', 0.12, 659), 110);
    setTimeout(() => this.playTone(659, 0.3, 'sine', 0.14, 880), 220);
  }
}

export class UIManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.progress = this._loadProgress();

    this.hud = document.getElementById('hud');
    this.aimHint = document.getElementById('aim-hint');
    this.hudLevel = document.getElementById('hud-level');
    this.hudLevelName = document.getElementById('hud-level-name');
    this.hudScore = document.getElementById('hud-score');
    this.hudTimer = document.getElementById('hud-timer');
    this.hudPower = document.getElementById('hud-power');
    this.hudShots = document.getElementById('hud-shots');
    this.hudStars = document.getElementById('hud-stars');

    this.menuOverlay = document.getElementById('menu-overlay');
    this.levelsOverlay = document.getElementById('levels-overlay');
    this.levelsGrid = document.getElementById('levels-grid');
    this.resultOverlay = document.getElementById('result-overlay');
    this.howToPlayOverlay = document.getElementById('how-to-play-overlay');
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.exitOverlay = document.getElementById('exit-overlay');

    this.settingSound = document.getElementById('setting-sound');
    this.settingMusicVol = document.getElementById('setting-music-vol');
    this.settingSfxVol = document.getElementById('setting-sfx-vol');
    this.settingTrajectory = document.getElementById('setting-trajectory');

    this.resultBadge = document.getElementById('result-badge');
    this.resultTitle = document.getElementById('result-title');
    this.resultStars = document.getElementById('result-stars');
    this.resultDesc = document.getElementById('result-desc');
    this.resultStats = document.getElementById('result-stats');
    this.statScore = document.getElementById('stat-score');
    this.statTime = document.getElementById('stat-time');
    this.statAttempts = document.getElementById('stat-attempts');
    this.statBeacons = document.getElementById('stat-beacons');
    this.statRating = document.getElementById('stat-rating');
    this.btnNextLevel = document.getElementById('btn-next-level');
    this.btnRetryLevel = document.getElementById('btn-retry-level');
    this.btnSound = document.getElementById('btn-sound');

    this._bindEvents();
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  saveLevelResult(levelId, stars, score = 0) {
    const prev = this.progress[levelId] || { stars: 0, bestScore: 0, completed: false };
    const prevStars = typeof prev === 'number' ? prev : prev.stars || 0;
    const prevScore = typeof prev === 'number' ? 0 : prev.bestScore || 0;

    this.progress[levelId] = {
      stars: Math.max(prevStars, stars),
      bestScore: Math.max(prevScore, score),
      completed: true,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      // Ignore storage quota errors
    }
  }

  _bindEvents() {
    document.getElementById('btn-play').addEventListener('click', () => {
      this.hideAllOverlays();
      this.callbacks.onStartGame();
    });

    document.getElementById('btn-menu-levels').addEventListener('click', () => {
      this.showLevelSelect();
    });

    document.getElementById('btn-levels').addEventListener('click', () => {
      this.showLevelSelect();
    });

    document.getElementById('btn-close-levels').addEventListener('click', () => {
      this.levelsOverlay.classList.add('hidden');
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      this.callbacks.onResetLevel();
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      this.callbacks.onTogglePause();
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      this.callbacks.onTogglePause();
    });

    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      this.pauseOverlay.classList.add('hidden');
      this.callbacks.onResetLevel();
    });

    document.getElementById('btn-pause-menu').addEventListener('click', () => {
      this.hideAllOverlays();
      this.showHUD(false);
      this.showAimHint(false);
      this.menuOverlay.classList.remove('hidden');
      this.callbacks.onReturnToMenu();
    });

    document.getElementById('btn-retry-level').addEventListener('click', () => {
      this.resultOverlay.classList.add('hidden');
      this.callbacks.onResetLevel();
    });

    this.btnNextLevel.addEventListener('click', () => {
      this.resultOverlay.classList.add('hidden');
      this.callbacks.onNextLevel();
    });

    document.getElementById('btn-result-menu').addEventListener('click', () => {
      this.hideAllOverlays();
      this.showHUD(false);
      this.showAimHint(false);
      this.menuOverlay.classList.remove('hidden');
      this.callbacks.onReturnToMenu();
    });

    this.btnSound.addEventListener('click', () => {
      const muted = this.callbacks.onToggleSound();
      this.btnSound.textContent = muted ? '🔇' : '🔊';
      this.settingSound.checked = !muted;
    });

    document.getElementById('btn-how-to-play').addEventListener('click', () => {
      this.howToPlayOverlay.classList.remove('hidden');
    });

    document.getElementById('btn-close-how-to-play').addEventListener('click', () => {
      this.howToPlayOverlay.classList.add('hidden');
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      this.settingsOverlay.classList.remove('hidden');
    });

    document.getElementById('btn-close-settings').addEventListener('click', () => {
      this.settingsOverlay.classList.add('hidden');
    });

    this.settingSound.addEventListener('change', () => {
      const muted = this.callbacks.onToggleSound();
      this.btnSound.textContent = muted ? '🔇' : '🔊';
    });

    this.settingMusicVol.addEventListener('input', (e) => {
      this.callbacks.onMusicVolume(parseFloat(e.target.value));
    });

    this.settingSfxVol.addEventListener('input', (e) => {
      this.callbacks.onSfxVolume(parseFloat(e.target.value));
    });

    this.settingTrajectory.addEventListener('change', (e) => {
      this.callbacks.onToggleTrajectory(e.target.checked);
    });

    document.getElementById('btn-clear-progress').addEventListener('click', () => {
      this.progress = {};
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      this.settingsOverlay.classList.add('hidden');
    });

    document.getElementById('btn-exit').addEventListener('click', () => {
      this.exitOverlay.classList.remove('hidden');
    });

    document.getElementById('btn-return-menu').addEventListener('click', () => {
      this.exitOverlay.classList.add('hidden');
    });
  }

  showHUD(visible) {
    this.hud.classList.toggle('hidden', !visible);
  }

  showAimHint(visible) {
    this.aimHint.classList.toggle('hidden', !visible);
  }

  updateHUD(
    levelIndex,
    totalLevels,
    levelName,
    shots,
    collectedStars,
    totalStars = 3,
    score = 0,
    timeLeft = 60,
    powerPct = null
  ) {
    this.hudLevel.textContent = `${levelIndex + 1} / ${totalLevels}`;
    this.hudLevelName.textContent = levelName;
    this.hudScore.textContent = String(score);
    this.hudTimer.textContent = `${Math.ceil(Math.max(0, timeLeft))}s`;
    this.hudPower.textContent = powerPct !== null ? `${powerPct}%` : '--';
    this.hudShots.textContent = String(shots);
    this.hudStars.textContent = `${collectedStars} / ${totalStars}`;
  }

  showPause(visible) {
    this.pauseOverlay.classList.toggle('hidden', !visible);
  }

  hideAllOverlays() {
    this.menuOverlay.classList.add('hidden');
    this.levelsOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
    this.howToPlayOverlay.classList.add('hidden');
    this.settingsOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.exitOverlay.classList.add('hidden');
  }

  renderLevelSelect(levels) {
    this.levelsGrid.innerHTML = '';
    // Show the two playable featured levels (or all levels) with unlock progression
    levels.slice(0, 2).forEach((lvl, idx) => {
      const entry = this.progress[lvl.id];
      const earned = typeof entry === 'number' ? entry : entry?.stars || 0;
      const bestScore = typeof entry === 'number' ? 0 : entry?.bestScore || 0;
      const completed = typeof entry === 'number' ? entry > 0 : Boolean(entry?.completed);

      const prevEntry = idx > 0 ? this.progress[levels[idx - 1].id] : null;
      const prevCompleted =
        idx === 0 ||
        (typeof prevEntry === 'number' ? prevEntry > 0 : Boolean(prevEntry?.completed));
      const unlocked = prevCompleted;

      const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
      const statusLabel = completed ? 'COMPLETED' : unlocked ? 'UNLOCKED' : 'LOCKED';
      const primaryColor = lvl.bodies[0]?.color || '#4cc9f0';

      const card = document.createElement('div');
      card.className = `level-card ${unlocked ? '' : 'level-card-locked'}`;
      card.innerHTML = `
        <div class="level-preview" style="--planet-color: ${primaryColor}">
          <div class="preview-orbit"></div>
          <div class="preview-planet"></div>
          <div class="preview-beacon"></div>
          ${unlocked ? '' : '<div class="preview-lock">🔒</div>'}
        </div>
        <div class="level-card-top">
          <span class="level-card-num">SECTOR ${idx + 1}</span>
          <span class="level-difficulty">${lvl.difficulty || 'Standard'}</span>
        </div>
        <div class="level-card-name">${lvl.name}</div>
        <p class="level-card-desc">${lvl.description}</p>
        <div class="level-card-footer">
          <span class="level-card-stars">${starStr}</span>
          <span class="level-card-score">${bestScore > 0 ? `BEST: ${bestScore}` : statusLabel}</span>
        </div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          this.hideAllOverlays();
          this.callbacks.onSelectLevel(idx);
        });
      }
      this.levelsGrid.appendChild(card);
    });
  }

  showLevelSelect() {
    this.callbacks.onRequestLevelsList();
    this.levelsOverlay.classList.remove('hidden');
  }

  showResult({
    won,
    stars,
    hasNext,
    reason,
    score = 0,
    completionTime = 0,
    attempts = 0,
    beacons = 0,
    totalBeacons = 0,
    rating = 'A-RANK',
  }) {
    if (won) {
      this.resultBadge.textContent = 'SECTOR CLEARED';
      this.resultTitle.textContent = 'Mission Complete!';
      this.resultStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.resultDesc.textContent = reason || 'Smooth gravitational slingshot.';
      this.statScore.textContent = String(score);
      this.statTime.textContent = `${completionTime.toFixed(1)}s`;
      this.statAttempts.textContent = String(attempts);
      this.statBeacons.textContent = `${beacons} / ${totalBeacons}`;
      this.statRating.textContent = rating;
      this.resultStats.classList.remove('hidden');
      this.btnNextLevel.classList.toggle('hidden', !hasNext);
      this.btnRetryLevel.textContent = '↺ Replay';
    } else {
      this.resultBadge.textContent = 'GAME OVER';
      this.resultTitle.textContent = 'Signal Disconnected';
      this.resultStars.textContent = '☆☆☆';
      this.resultDesc.textContent = reason || 'Your spacecraft was lost in deep space.';
      this.resultStats.classList.add('hidden');
      this.btnNextLevel.classList.add('hidden');
      this.btnRetryLevel.textContent = '↺ Retry';
    }
    this.resultOverlay.classList.remove('hidden');
  }
}
