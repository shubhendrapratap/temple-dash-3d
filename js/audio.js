(function (global) {
  'use strict';

  const TD = (global.TempleDash = global.TempleDash || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.coinPitchStep = 0;
      this.lastCoinTime = 0;
      try {
        this.muted = localStorage.getItem('td_muted') === '1';
      } catch (e) {}
    }

    unlock() {
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      try {
        localStorage.setItem('td_muted', this.muted ? '1' : '0');
      } catch (e) {}
      return this.muted;
    }

    _tone(freq, endFreq, dur, type, vol, delay) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.14, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    _noise(dur, filterFreq, vol, type) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const bufSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = type || 'bandpass';
      filter.frequency.setValueAtTime(filterFreq || 600, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    coin() {
      const now = performance.now();
      if (now - this.lastCoinTime < 450) {
        this.coinPitchStep = Math.min(this.coinPitchStep + 1, 9);
      } else {
        this.coinPitchStep = 0;
      }
      this.lastCoinTime = now;
      const base = 740 * Math.pow(1.06, this.coinPitchStep);
      this._tone(base, base * 1.15, 0.08, 'triangle', 0.14, 0);
      this._tone(base * 1.5, base * 1.55, 0.14, 'sine', 0.11, 0.045);
    }

    step() {
      this._noise(0.045, 220 + Math.random() * 80, 0.04, 'lowpass');
    }

    swipe() {
      this._noise(0.08, 950, 0.06, 'bandpass');
      this._tone(240, 390, 0.07, 'sine', 0.05, 0);
    }

    jump() {
      this._tone(180, 480, 0.16, 'triangle', 0.12, 0);
      this._noise(0.08, 600, 0.05, 'bandpass');
    }

    slide() {
      this._noise(0.22, 420, 0.09, 'lowpass');
      this._tone(220, 90, 0.16, 'sawtooth', 0.04, 0);
    }

    land() {
      this._tone(120, 52, 0.09, 'sine', 0.11, 0);
      this._noise(0.06, 200, 0.05, 'lowpass');
    }

    powerup() {
      this._tone(440, 440, 0.12, 'triangle', 0.12, 0);
      this._tone(554, 554, 0.14, 'triangle', 0.12, 0.06);
      this._tone(659, 659, 0.16, 'triangle', 0.13, 0.12);
      this._tone(880, 920, 0.28, 'sine', 0.14, 0.18);
    }

    shieldBreak() {
      this._tone(900, 260, 0.22, 'sawtooth', 0.12, 0);
      this._noise(0.18, 1800, 0.11, 'highpass');
    }

    smash() {
      this._tone(150, 45, 0.18, 'square', 0.11, 0);
      this._noise(0.14, 520, 0.12, 'bandpass');
    }

    stumble() {
      this._tone(160, 62, 0.22, 'sawtooth', 0.16, 0);
      this._noise(0.16, 360, 0.14, 'lowpass');
      // Distant guardian growl
      this._tone(95, 58, 0.36, 'sawtooth', 0.08, 0.08);
    }

    gameOver() {
      this._tone(260, 65, 0.42, 'sawtooth', 0.16, 0);
      this._tone(130, 42, 0.55, 'triangle', 0.18, 0.08);
      this._noise(0.32, 280, 0.14, 'lowpass');
    }

    drumBeat() {
      this._tone(92, 46, 0.11, 'sine', 0.055, 0);
    }

    click() {
      this._tone(560, 720, 0.05, 'triangle', 0.08, 0);
    }

    checkpoint() {
      this._tone(523.25, 523.25, 0.14, 'triangle', 0.13, 0);
      this._tone(659.25, 659.25, 0.16, 'triangle', 0.13, 0.07);
      this._tone(783.99, 783.99, 0.18, 'triangle', 0.14, 0.14);
      this._tone(1046.5, 1080, 0.34, 'sine', 0.16, 0.21);
    }

    respawn() {
      this._tone(392, 523.25, 0.14, 'triangle', 0.12, 0);
      this._tone(523.25, 783.99, 0.22, 'sine', 0.14, 0.08);
      this._noise(0.14, 1200, 0.05, 'bandpass');
    }
  }

  TD.SoundEngine = SoundEngine;
})(window);
