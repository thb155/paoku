window.SweetDash = window.SweetDash || {};

(function (SD) {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.sfxEnabled = true;
      this.bgmEnabled = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.coinStreak = 0;
      this.lastCoinTime = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setConfig(sfx, bgm) {
      this.sfxEnabled = sfx;
      this.bgmEnabled = bgm;
      if (!bgm) {
        this.stopBgm();
      }
    }

    playTone(freq, duration, type = 'sine', volume = 0.14, slideTo = null, delay = 0) {
      if (!this.sfxEnabled) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playCoin() {
      const now = performance.now();
      if (now - this.lastCoinTime < 450) {
        this.coinStreak = Math.min(this.coinStreak + 1, 8);
      } else {
        this.coinStreak = 0;
      }
      this.lastCoinTime = now;
      // Pentatonic rising sparkle notes
      const scale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
      const base = scale[this.coinStreak] || 880;
      this.playTone(base, 0.12, 'triangle', 0.13, base * 1.15);
    }

    playJump() {
      this.playTone(300, 0.15, 'sine', 0.14, 640);
    }

    playRoll() {
      this.playTone(340, 0.13, 'triangle', 0.12, 140);
    }

    playLane() {
      this.playTone(420, 0.06, 'sine', 0.08, 540);
    }

    playPowerup() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this.playTone(n, 0.16, 'triangle', 0.14, null, i * 0.055);
      });
    }

    playShieldOn() {
      this.playTone(440, 0.18, 'sine', 0.15, 880);
      this.playTone(660, 0.22, 'triangle', 0.1, 1320, 0.06);
    }

    playShieldBreak() {
      this.playTone(520, 0.22, 'sawtooth', 0.12, 160);
      this.playTone(300, 0.25, 'triangle', 0.14, 110, 0.05);
    }

    playCrash() {
      this.playTone(220, 0.26, 'sawtooth', 0.14, 70);
      this.playTone(150, 0.3, 'square', 0.09, 55, 0.06);
    }

    playRecord() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        this.playTone(n, 0.22, 'triangle', 0.14, null, i * 0.08);
      });
    }

    playClick() {
      this.playTone(620, 0.06, 'sine', 0.09, 760);
    }

    startBgm() {
      if (!this.bgmEnabled || this.bgmTimer) return;
      this.init();
      if (!this.ctx) return;

      // Cheerful cute pastel melody loop (C major / A minor pop progression)
      const melody = [
        523.25, 659.25, 783.99, 659.25,
        587.33, 698.46, 880.00, 698.46,
        659.25, 783.99, 1046.5, 783.99,
        587.33, 659.25, 783.99, 0
      ];
      const bass = [
        261.63, 0, 261.63, 0,
        220.00, 0, 220.00, 0,
        174.61, 0, 174.61, 0,
        196.00, 0, 196.00, 0
      ];

      this.bgmTimer = setInterval(() => {
        if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.bgmStep % melody.length;
        const m = melody[idx];
        const b = bass[idx];
        const now = this.ctx.currentTime;

        if (m > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(m, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.042, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.21);
        }

        if (b > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(b, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.038, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.3);
        }

        this.bgmStep++;
      }, 210);
    }

    stopBgm() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  SD.sound = new SoundEngine();
})(window.SweetDash);
