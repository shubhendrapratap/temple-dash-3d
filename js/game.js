(function (global) {
  'use strict';

  const TD = (global.TempleDash = global.TempleDash || {});

  const SKINS = [
    {
      id: 'explorer',
      name: 'Explorer',
      cost: 0,
      shirt: [0.82, 0.56, 0.24],
      pants: [0.24, 0.22, 0.18],
      skin: [0.86, 0.65, 0.48],
      hat: [0.36, 0.22, 0.1],
      pack: [0.56, 0.36, 0.16],
      accent: [0.95, 0.78, 0.28],
      css: ['#d18f3d', '#5c381a', '#f2c747']
    },
    {
      id: 'jade',
      name: 'Jade Runner',
      cost: 150,
      shirt: [0.16, 0.72, 0.52],
      pants: [0.12, 0.2, 0.22],
      skin: [0.84, 0.64, 0.48],
      hat: [0.1, 0.42, 0.32],
      pack: [0.86, 0.68, 0.22],
      accent: [0.42, 1.0, 0.76],
      css: ['#29b885', '#1a6b52', '#6bffc2']
    },
    {
      id: 'sunking',
      name: 'Sun King',
      cost: 350,
      shirt: [0.95, 0.74, 0.18],
      pants: [0.68, 0.2, 0.14],
      skin: [0.76, 0.52, 0.36],
      hat: [1.0, 0.86, 0.32],
      pack: [0.74, 0.16, 0.14],
      accent: [1.0, 0.96, 0.62],
      css: ['#f2bd2e', '#ad3324', '#fff59e']
    },
    {
      id: 'shadow',
      name: 'Shadow Rogue',
      cost: 600,
      shirt: [0.22, 0.2, 0.32],
      pants: [0.1, 0.1, 0.15],
      skin: [0.82, 0.66, 0.54],
      hat: [0.12, 0.11, 0.19],
      pack: [0.35, 0.82, 1.0],
      accent: [0.42, 0.88, 1.0],
      css: ['#383352', '#1f1c30', '#6be0ff']
    }
  ];

  const UPGRADE_DEFS = [
    { key: 'magnet', name: 'Coin Magnet Duration', baseCost: 120, stepCost: 120, maxLevel: 5 },
    { key: 'shield', name: 'Ancient Shield Duration', baseCost: 150, stepCost: 150, maxLevel: 5 },
    { key: 'boost', name: 'Sun Dash Duration', baseCost: 180, stepCost: 180, maxLevel: 5 }
  ];

  const SAVE_KEY = 'temple_dash_save_v1';

  function loadSave() {
    const def = {
      bestScore: 0,
      bestDist: 0,
      totalCoins: 0,
      selectedSkin: 'explorer',
      ownedSkins: ['explorer'],
      upgrades: { magnet: 1, shield: 1, boost: 1 },
      runsPlayed: 0
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestDist: Number(parsed.bestDist) || 0,
        totalCoins: Number(parsed.totalCoins) || 0,
        selectedSkin: parsed.selectedSkin || 'explorer',
        ownedSkins: Array.isArray(parsed.ownedSkins) ? parsed.ownedSkins : ['explorer'],
        upgrades: Object.assign({ magnet: 1, shield: 1, boost: 1 }, parsed.upgrades || {}),
        runsPlayed: Number(parsed.runsPlayed) || 0
      };
    } catch (e) {
      return def;
    }
  }

  function saveData(data) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  const SETTINGS_KEY = 'temple_dash_settings_v1';

  function loadSettings() {
    const def = { targetFps: 120, showFps: false };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        targetFps: [0, 60, 90, 120].includes(Number(p.targetFps)) ? Number(p.targetFps) : 120,
        showFps: Boolean(p.showFps)
      };
    } catch (e) {
      return def;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch (e) {}
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  const START_SPEED = 12.0;
  const MAX_SPEED = 39.0;
  const SPEED_PER_METER = 0.018;

  function calcBaseSpeed(dist) {
    return Math.min(MAX_SPEED, START_SPEED + Math.max(0, dist) * SPEED_PER_METER);
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('gl-canvas');
      this.eng = new TD.Engine3D(this.canvas);
      if (!this.eng.supported) {
        document.getElementById('webgl-error').classList.remove('hidden');
        return;
      }

      this.sound = new TD.SoundEngine();
      this.world = new TD.World();
      this.account = new TD.AccountManager();
      this.save = this.account.loadActiveSave();
      this.settings = loadSettings();
      this.authMode = 'signup';
      this.settingsReturnScreen = 'title';
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.measuredFps = 0;
      this.lastRenderTime = performance.now();

      // DOM elements
      this.el = {
        vignette: document.getElementById('vignette'),
        flash: document.getElementById('flash-overlay'),
        fpsBadge: document.getElementById('fps-badge'),
        hud: document.getElementById('hud'),
        score: document.getElementById('hud-score'),
        dist: document.getElementById('hud-dist'),
        mult: document.getElementById('hud-mult'),
        speed: document.getElementById('hud-speed'),
        cp: document.getElementById('hud-cp'),
        coins: document.getElementById('hud-coins'),
        puBars: document.getElementById('powerup-bars'),
        toast: document.getElementById('floating-toast'),
        biomeBanner: document.getElementById('biome-banner'),
        swipeHint: document.getElementById('swipe-hint'),
        muteIcon: document.getElementById('mute-icon'),

        screenTitle: document.getElementById('screen-title'),
        titleAccountPill: document.getElementById('title-account-pill'),
        titleBest: document.getElementById('title-best'),
        titleCoins: document.getElementById('title-coins'),
        titleDist: document.getElementById('title-dist'),
        btnTitleMute: document.getElementById('btn-title-mute'),

        screenPause: document.getElementById('screen-pause'),
        pauseScore: document.getElementById('pause-score'),
        pauseDist: document.getElementById('pause-dist'),
        pauseCoins: document.getElementById('pause-coins'),

        screenGameOver: document.getElementById('screen-gameover'),
        goBadge: document.getElementById('go-badge'),
        goTitle: document.getElementById('go-title'),
        goNewBest: document.getElementById('go-new-best'),
        goScore: document.getElementById('go-score'),
        goDist: document.getElementById('go-dist'),
        goCoins: document.getElementById('go-coins'),
        goBest: document.getElementById('go-best'),
        btnRespawnCp: document.getElementById('btn-respawn-cp'),

        screenShop: document.getElementById('screen-shop'),
        shopCoins: document.getElementById('shop-coins'),
        shopSkins: document.getElementById('shop-skins'),
        shopUpgrades: document.getElementById('shop-upgrades'),

        screenSettings: document.getElementById('screen-settings'),
        settingsFpsLive: document.getElementById('settings-fps-live'),
        fpsSelector: document.getElementById('fps-selector'),
        btnToggleFps: document.getElementById('btn-toggle-fps'),
        btnSettingsMute: document.getElementById('btn-settings-mute'),
        acctSignedIn: document.getElementById('acct-signed-in'),
        acctDisplayName: document.getElementById('acct-display-name'),
        acctModeLabel: document.getElementById('acct-mode-label'),
        acctAuthForm: document.getElementById('acct-auth-form'),
        tabSignup: document.getElementById('tab-signup'),
        tabLogin: document.getElementById('tab-login'),
        inpUsername: document.getElementById('inp-username'),
        inpEmail: document.getElementById('inp-email'),
        inpPassword: document.getElementById('inp-password'),
        btnAuthSubmit: document.getElementById('btn-auth-submit'),
        acctMsg: document.getElementById('acct-msg'),
        inpCloudUrl: document.getElementById('inp-cloud-url'),
        inpCloudKey: document.getElementById('inp-cloud-key')
      };

      // Game state: 'title' | 'playing' | 'paused' | 'gameover'
      this.state = 'title';
      this.shopReturnScreen = 'title';
      this.time = 0;
      this.lastFrame = performance.now();

      // Player state
      this.resetRunState();
      this.syncTitleUI();
      this.syncSettingsUI();
      this.updateMuteUI();
      this.bindEvents();

      this.raf = requestAnimationFrame((t) => this.loop(t));
    }

    getSkin() {
      return SKINS.find(s => s.id === this.save.selectedSkin) || SKINS[0];
    }

    resetRunState() {
      this.world.reset(0);
      this.lane = 0;
      this.px = 0;
      this.py = 0;
      this.vy = 0;
      this.lean = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.slideTimer = 0;
      this.slideCooldown = 0;
      this.speed = START_SPEED;
      this.baseSpeed = START_SPEED;
      this.distance = 0;
      this.bonusScore = 0;
      this.runCoins = 0;
      this.bankedCoins = 0;
      this.runCounted = false;
      this.lastCheckpoint = null;
      this.multiplier = 1;
      this.comboCount = 0;
      this.comboTimer = 0;

      this.stumbleTimer = 0;
      this.guardianDist = 11.0; // behind camera when safe so runner is 100% clear!
      this.guardianTimer = 0; // how long danger lasts after stumble
      this.hitStop = 0;
      this.shake = 0;
      this.fallTimer = 0;
      this.fallingInGap = false;
      this.failReason = 'caught';
      this.invulnTimer = 0;

      this.powerups = {
        magnet: 0,
        shield: 0,
        boost: 0
      };
      this.puMax = {
        magnet: 9,
        shield: 12,
        boost: 4.5
      };

      this.runPhase = 0;
      this.stepAccum = 0;
      this.drumAccum = 0;
      this.toastTimer = 0;
      this.biomeTimer = 0;
      this.swipeHintTimer = this.save.runsPlayed < 3 ? 5.5 : 0;
      this.camRoll = 0;
      this.fovBoost = 0;
    }

    getPowerupDuration(type) {
      const lvl = clamp((this.save.upgrades && this.save.upgrades[type]) || 1, 1, 5);
      if (type === 'magnet') return 7 + lvl * 2.2;
      if (type === 'shield') return 9 + lvl * 2.5;
      return 3.2 + lvl * 0.85;
    }

    showToast(text) {
      this.el.toast.textContent = text;
      this.el.toast.classList.remove('hidden');
      // Force CSS animation restart cleanly
      this.el.toast.style.animation = 'none';
      void this.el.toast.offsetWidth;
      this.el.toast.style.animation = '';
      this.toastTimer = 0.95;
    }

    showBiomeBanner(name) {
      this.el.biomeBanner.textContent = name;
      this.el.biomeBanner.classList.remove('hidden');
      this.biomeTimer = 2.8;
    }

    flashScreen(color, opacity) {
      this.el.flash.style.background = color || '#fff4d2';
      this.el.flash.style.opacity = String(opacity || 0.45);
      setTimeout(() => {
        this.el.flash.style.opacity = '0';
      }, 90);
    }

    startRun() {
      this.sound.unlock();
      this.sound.click();
      this.resetRunState();
      this.state = 'playing';
      this.el.screenTitle.classList.add('hidden');
      this.el.screenPause.classList.add('hidden');
      this.el.screenGameOver.classList.add('hidden');
      this.el.screenShop.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.el.vignette.className = '';
      if (this.swipeHintTimer > 0) this.el.swipeHint.classList.remove('hidden');
      else this.el.swipeHint.classList.add('hidden');
      this.showBiomeBanner('SUNLIT JUNGLE RUINS');
      this.updateHUD();
    }

    togglePause() {
      if (this.state === 'playing') {
        this.sound.click();
        this.state = 'paused';
        this.el.pauseScore.textContent = this.getTotalScore().toLocaleString();
        this.el.pauseDist.textContent = Math.floor(this.distance) + 'm';
        this.el.pauseCoins.textContent = String(this.runCoins);
        this.el.screenPause.classList.remove('hidden');
      } else if (this.state === 'paused') {
        this.sound.click();
        this.state = 'playing';
        this.lastFrame = performance.now();
        this.el.screenPause.classList.add('hidden');
      }
    }

    goToMenu() {
      this.sound.click();
      this.state = 'title';
      this.resetRunState();
      this.el.hud.classList.add('hidden');
      this.el.screenPause.classList.add('hidden');
      this.el.screenGameOver.classList.add('hidden');
      this.el.screenShop.classList.add('hidden');
      this.el.screenTitle.classList.remove('hidden');
      this.el.vignette.className = '';
      this.syncTitleUI();
    }

    openShop(fromScreen) {
      this.sound.click();
      this.shopReturnScreen = fromScreen || 'title';
      this.el.screenTitle.classList.add('hidden');
      this.el.screenGameOver.classList.add('hidden');
      this.el.screenShop.classList.remove('hidden');
      this.renderShop();
    }

    closeShop() {
      this.sound.click();
      this.el.screenShop.classList.add('hidden');
      if (this.shopReturnScreen === 'gameover') {
        this.el.screenGameOver.classList.remove('hidden');
      } else {
        this.syncTitleUI();
        this.el.screenTitle.classList.remove('hidden');
      }
    }

    renderShop() {
      this.el.shopCoins.textContent = this.save.totalCoins.toLocaleString();

      // Skins
      this.el.shopSkins.innerHTML = '';
      SKINS.forEach(skin => {
        const owned = this.save.ownedSkins.indexOf(skin.id) >= 0;
        const selected = this.save.selectedSkin === skin.id;
        const card = document.createElement('div');
        card.className = 'skin-card' + (selected ? ' selected' : '');
        card.innerHTML = `
          <div class="skin-swatch" style="background: linear-gradient(135deg, ${skin.css[0]}, ${skin.css[1]})">
            <span class="swatch-dot" style="background:${skin.css[2]}"></span>
          </div>
          <div class="skin-name">${skin.name}</div>
          <div class="skin-btn">${selected ? 'EQUIPPED' : owned ? 'EQUIP' : '● ' + skin.cost}</div>
        `;
        card.addEventListener('click', () => {
          this.sound.unlock();
          if (owned) {
            this.save.selectedSkin = skin.id;
            this.persistSave();
            this.sound.click();
            this.renderShop();
          } else if (this.save.totalCoins >= skin.cost) {
            this.save.totalCoins -= skin.cost;
            this.save.ownedSkins.push(skin.id);
            this.save.selectedSkin = skin.id;
            this.persistSave();
            this.sound.powerup();
            this.renderShop();
          } else {
            this.sound.stumble();
          }
        });
        this.el.shopSkins.appendChild(card);
      });

      // Upgrades
      this.el.shopUpgrades.innerHTML = '';
      UPGRADE_DEFS.forEach(up => {
        const lvl = clamp(this.save.upgrades[up.key] || 1, 1, up.maxLevel);
        const maxed = lvl >= up.maxLevel;
        const cost = up.baseCost + (lvl - 1) * up.stepCost;
        const row = document.createElement('div');
        row.className = 'upgrade-row';
        let pips = '';
        for (let i = 1; i <= up.maxLevel; i++) {
          pips += `<span class="upgrade-pip ${i <= lvl ? 'filled' : ''}"></span>`;
        }
        row.innerHTML = `
          <div class="upgrade-info">
            <div class="upgrade-name">${up.name}</div>
            <div class="upgrade-pips">${pips}</div>
          </div>
          <button class="upgrade-buy" type="button" ${maxed || this.save.totalCoins < cost ? 'disabled' : ''}>
            ${maxed ? 'MAX' : cost + ' ◉'}
          </button>
        `;
        const btn = row.querySelector('button');
        btn.addEventListener('click', () => {
          if (maxed || this.save.totalCoins < cost) return;
          this.sound.unlock();
          this.save.totalCoins -= cost;
          this.save.upgrades[up.key] = lvl + 1;
          this.persistSave();
          this.sound.powerup();
          this.renderShop();
        });
        this.el.shopUpgrades.appendChild(row);
      });
    }

    persistSave() {
      this.account.persistSave(this.save);
    }

    openSettings(fromScreen) {
      this.sound.click();
      this.settingsReturnScreen = fromScreen || 'title';
      this.el.screenTitle.classList.add('hidden');
      this.el.screenPause.classList.add('hidden');
      this.el.screenSettings.classList.remove('hidden');
      this.el.acctMsg.classList.add('hidden');
      this.syncSettingsUI();
    }

    closeSettings() {
      this.sound.click();
      this.el.screenSettings.classList.add('hidden');
      if (this.settingsReturnScreen === 'pause') {
        this.el.screenPause.classList.remove('hidden');
      } else {
        this.syncTitleUI();
        this.el.screenTitle.classList.remove('hidden');
      }
    }

    syncSettingsUI() {
      // FPS mode buttons
      const target = this.settings.targetFps;
      this.el.fpsSelector.querySelectorAll('.fps-opt').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.fps) === target);
      });
      this.el.btnToggleFps.textContent = this.settings.showFps ? 'ON' : 'OFF';
      this.el.btnToggleFps.classList.toggle('on', this.settings.showFps);
      this.el.fpsBadge.classList.toggle('hidden', !this.settings.showFps);
      this.el.settingsFpsLive.textContent = target === 0 ? 'AUTO' : target + ' FPS';

      // Sound toggle inside settings
      const soundOn = !this.sound.muted;
      this.el.btnSettingsMute.textContent = soundOn ? 'ON' : 'OFF';
      this.el.btnSettingsMute.classList.toggle('on', soundOn);

      // Account state
      const signedIn = this.account.isSignedIn();
      this.el.acctSignedIn.classList.toggle('hidden', !signedIn);
      this.el.acctAuthForm.classList.toggle('hidden', signedIn);
      if (signedIn) {
        this.el.acctDisplayName.textContent = this.account.getDisplayName();
        const mode = this.account.getMode();
        this.el.acctModeLabel.textContent = mode === 'cloud'
          ? 'Cloud synced (' + (this.account.getEmail() || 'Supabase') + ')'
          : 'Saved locally on this device';
      }

      // Auth tab state
      const isSignup = this.authMode === 'signup';
      this.el.tabSignup.classList.toggle('active', isSignup);
      this.el.tabLogin.classList.toggle('active', !isSignup);
      this.el.inpUsername.placeholder = isSignup ? 'Username (3–20 chars)' : 'Username or Email';
      this.el.inpEmail.classList.toggle('hidden', !isSignup);
      this.el.btnAuthSubmit.textContent = isSignup ? 'CREATE ACCOUNT' : 'LOG IN';

      // Cloud config prefill
      const cfg = this.account.getCloudConfig();
      this.el.inpCloudUrl.value = cfg.url;
      this.el.inpCloudKey.value = cfg.anonKey;
    }

    showAccountMsg(msg, isError) {
      this.el.acctMsg.textContent = msg;
      this.el.acctMsg.classList.remove('hidden');
      this.el.acctMsg.classList.toggle('err', Boolean(isError));
    }

    syncTitleUI() {
      this.el.titleBest.textContent = this.save.bestScore.toLocaleString();
      this.el.titleCoins.textContent = this.save.totalCoins.toLocaleString();
      this.el.titleDist.textContent = this.save.bestDist + 'm';
      const label = this.account.isSignedIn()
        ? (this.account.getMode() === 'cloud' ? '☁ ' : '● ') + this.account.getDisplayName()
        : 'Guest Explorer';
      this.el.titleAccountPill.textContent = label;
    }

    updateMuteUI() {
      const m = this.sound.muted;
      this.el.muteIcon.textContent = m ? '✕' : '♪';
      this.el.btnTitleMute.textContent = m ? 'SOUND: OFF' : 'SOUND: ON';
      if (this.el.btnSettingsMute) {
        this.el.btnSettingsMute.textContent = m ? 'OFF' : 'ON';
        this.el.btnSettingsMute.classList.toggle('on', !m);
      }
    }

    getTotalScore() {
      return Math.floor(this.distance * 10 + this.bonusScore);
    }

    // Input actions
    moveLane(dir) {
      if (this.state !== 'playing' || this.fallingInGap) return;
      const next = clamp(this.lane + dir, -1, 1);
      if (next !== this.lane) {
        this.lane = next;
        this.lean = dir * 0.42;
        this.sound.swipe();
        this.world.emitParticles(this.px, Math.max(0.1, this.py + 0.15), 0.1, 4, [0.85, 0.72, 0.5], 2.2, 2.5, 0.35);
      } else {
        // Minor nudge wall bump feel
        this.lean = dir * 0.22;
      }
    }

    triggerJump() {
      if (this.state !== 'playing' || this.fallingInGap) return;
      this.jumpBuffer = 0.14;
    }

    triggerSlide() {
      if (this.state !== 'playing' || this.fallingInGap) return;
      if (!this.isGrounded) {
        // Fast-fall slam straight into a crisp slide!
        this.vy = Math.min(this.vy, -24);
      }
      this.slideTimer = 0.62;
      this.sound.slide();
      this.world.emitParticles(this.px, 0.15, 0.3, 6, [0.9, 0.78, 0.55], 2.6, 3.0, 0.38);
    }

    triggerStumble(obs) {
      if (this.powerups.shield > 0) {
        this.powerups.shield = 0;
        this.invulnTimer = 0.9;
        this.shake = 0.4;
        this.hitStop = 0.05;
        this.sound.shieldBreak();
        this.flashScreen('#66ffd0', 0.45);
        this.world.emitParticles(this.px, 1.3, 0, 22, [0.3, 1, 0.72], 8, 9, 0.65);
        this.showToast('SHIELD SAVED!');
        if (obs) {
          obs.smashed = true;
          obs.vy = 10;
          obs.vx = (obs.lane || 0.4) * 8;
        }
        return;
      }

      if (this.guardianTimer > 0) {
        // Second stumble while Guardian is right behind = caught!
        this.endGame('caught');
        return;
      }

      // First stumble — dramatic Temple Run warning!
      this.guardianTimer = 7.2;
      this.stumbleTimer = 0.45;
      this.invulnTimer = 0.75;
      this.hitStop = 0.065;
      this.shake = 0.55;
      this.speed = Math.max(START_SPEED * 0.85, this.speed * 0.84);
      this.sound.stumble();
      this.flashScreen('#ff4030', 0.38);
      this.world.emitParticles(this.px, 1.1, -0.3, 16, [1, 0.55, 0.25], 6, 7, 0.5);
      this.showToast('WATCH OUT!');
    }

    respawnAtCheckpoint() {
      if (!this.lastCheckpoint) {
        this.startRun();
        return;
      }
      const cp = this.lastCheckpoint;
      this.sound.unlock();
      this.sound.respawn();
      this.world.reset(cp.dist);

      this.lane = 0;
      this.px = 0;
      this.py = 0;
      this.vy = 0;
      this.lean = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.slideTimer = 0;
      this.stumbleTimer = 0;
      this.fallingInGap = false;
      this.guardianTimer = 0;
      this.guardianDist = 11.0;
      this.invulnTimer = 2.6;
      this.hitStop = 0;
      this.shake = 0;
      this.powerups = { magnet: 0, shield: 0, boost: 0 };

      this.distance = cp.dist;
      this.bonusScore = cp.bonusScore;
      this.runCoins = cp.coins;
      this.multiplier = 1;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.baseSpeed = calcBaseSpeed(cp.dist);
      this.speed = this.baseSpeed;
      this.camRoll = 0;
      this.fovBoost = (this.speed - START_SPEED) * 0.24;

      this.state = 'playing';
      this.lastFrame = performance.now();
      this.el.screenGameOver.classList.add('hidden');
      this.el.screenPause.classList.add('hidden');
      this.el.screenShop.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.el.vignette.className = 'shield';
      this.flashScreen('#58ffba', 0.4);
      this.world.emitParticles(0, 1.1, 0, 20, [0.35, 1.0, 0.72], 6.5, 7.5, 0.6);
      this.showToast(`CP ${cp.num} • ${Math.floor(cp.dist)}m`);
      this.updateHUD();
    }

    endGame(reason) {
      if (this.state === 'gameover') return;
      this.state = 'gameover';
      this.failReason = reason;
      this.shake = 0.7;
      this.sound.gameOver();
      this.flashScreen(reason === 'fall' ? '#120804' : '#ff2e24', 0.58);
      this.el.hud.classList.add('hidden');
      this.el.vignette.className = 'danger';

      const finalScore = this.getTotalScore();
      const finalDist = Math.floor(this.distance);
      const isNewBest = finalScore > this.save.bestScore;
      if (isNewBest) this.save.bestScore = finalScore;
      if (finalDist > this.save.bestDist) this.save.bestDist = finalDist;
      const coinDelta = this.runCoins - this.bankedCoins;
      if (coinDelta > 0) {
        this.save.totalCoins += coinDelta;
        this.bankedCoins = this.runCoins;
      }
      if (!this.runCounted) {
        this.save.runsPlayed = (this.save.runsPlayed || 0) + 1;
        this.runCounted = true;
      }
      this.persistSave();

      this.el.goBadge.textContent = reason === 'fall' ? 'FELL INTO THE CHASM' : 'CAUGHT BY THE GUARDIAN';
      this.el.goTitle.textContent = isNewBest ? 'EPIC RUN!' : 'RUN OVER';
      this.el.goNewBest.classList.toggle('hidden', !isNewBest);
      this.el.goScore.textContent = finalScore.toLocaleString();
      this.el.goDist.textContent = finalDist + 'm';
      this.el.goCoins.textContent = '+' + this.runCoins;
      this.el.goBest.textContent = this.save.bestScore.toLocaleString();

      if (this.el.btnRespawnCp) {
        if (this.lastCheckpoint) {
          this.el.btnRespawnCp.textContent = `CHECKPOINT ${this.lastCheckpoint.num} (${Math.floor(this.lastCheckpoint.dist)}m)`;
          this.el.btnRespawnCp.classList.remove('hidden');
        } else {
          this.el.btnRespawnCp.classList.add('hidden');
        }
      }

      setTimeout(() => {
        if (this.state === 'gameover') {
          this.el.screenGameOver.classList.remove('hidden');
        }
      }, 420);
    }

    update(dt) {
      this.time += dt;

      // Ambient title-screen attract run!
      if (this.state === 'title') {
        const demoSpeed = 14;
        this.distance += demoSpeed * dt * 0.25;
        this.runPhase += dt * demoSpeed * 0.65;
        this.world.update(dt, demoSpeed * dt, 0, this.time);
        // Gentle idle swaying so the hero feels alive
        this.px = Math.sin(this.time * 0.55) * 1.1;
        this.lean = Math.cos(this.time * 0.55) * 0.08;
        this.py = 0;
        return;
      }

      if (this.state === 'paused') return;

      if (this.state === 'gameover') {
        this.shake = Math.max(0, this.shake - dt * 1.8);
        if (this.fallingInGap) this.py -= 20 * dt;
        else this.guardianDist = lerp(this.guardianDist, 1.5, dt * 8);
        this.world.update(dt, 0, this.distance, this.time);
        return;
      }

      // Hit-stop freeze frame for juicy impacts
      if (this.hitStop > 0) {
        this.hitStop -= dt;
        return;
      }

      // Hide UI hints/timers
      if (this.swipeHintTimer > 0) {
        this.swipeHintTimer -= dt;
        if (this.swipeHintTimer <= 0) this.el.swipeHint.classList.add('hidden');
      }
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.el.toast.classList.add('hidden');
      }
      if (this.biomeTimer > 0) {
        this.biomeTimer -= dt;
        if (this.biomeTimer <= 0) this.el.biomeBanner.classList.add('hidden');
      }

      // Progressive speed curve (slow approachable start, steadily ramps into a high-speed temple rush!)
      this.baseSpeed = calcBaseSpeed(this.distance);
      const targetSpeed = this.powerups.boost > 0 ? this.baseSpeed * 1.58 : this.baseSpeed;
      this.speed = lerp(this.speed, targetSpeed, dt * (this.powerups.boost > 0 ? 5.5 : 1.4));

      const advanceZ = this.speed * dt;
      this.distance += advanceZ * 0.55;

      // Power-up countdowns
      for (const key of ['magnet', 'shield', 'boost']) {
        if (this.powerups[key] > 0) {
          this.powerups[key] = Math.max(0, this.powerups[key] - dt);
        }
      }

      // Score combo multiplier
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.comboCount = 0;
          this.multiplier = 1;
        }
      }

      // Timers
      if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
      if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      this.shake = Math.max(0, this.shake - dt * 2.2);

      // Guardian chase proximity logic (stays behind camera when safe so runner is unobstructed!)
      if (this.guardianTimer > 0) {
        this.guardianTimer = Math.max(0, this.guardianTimer - dt);
        this.guardianDist = lerp(this.guardianDist, 2.75, dt * 6);
      } else {
        this.guardianDist = lerp(this.guardianDist, 11.0, dt * 2.2);
      }

      // Horizontal lane movement (snappy spring-like interpolation!)
      const targetX = this.lane * this.world.LANE_WIDTH;
      this.px = lerp(this.px, targetX, Math.min(1, dt * 16.5));
      this.lean = lerp(this.lean, 0, Math.min(1, dt * 10));
      this.camRoll = lerp(this.camRoll, (this.px - targetX) * 0.025, Math.min(1, dt * 9));
      this.fovBoost = lerp(this.fovBoost, (this.powerups.boost > 0 ? 11 : 0) + (this.speed - START_SPEED) * 0.24, dt * 4);

      // Vertical physics (jump with coyote-time & jump buffering!)
      const overGap = this.world.isOverGap(0);
      if (this.isGrounded && !overGap) {
        this.coyoteTimer = 0.11;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpBuffer > 0 && this.coyoteTimer > 0 && !this.fallingInGap) {
        this.vy = 14.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBuffer = 0;
        this.slideTimer = 0;
        this.sound.jump();
        this.world.emitParticles(this.px, 0.1, 0, 8, [0.92, 0.8, 0.56], 2.8, 3.2, 0.42);
      }

      const wasGrounded = this.isGrounded;
      if (!this.isGrounded || overGap || this.fallingInGap) {
        this.vy -= 36.5 * dt;
        this.py += this.vy * dt;
      }

      // Ground landing or chasm fall check
      if (!this.fallingInGap) {
        if (overGap && this.powerups.boost > 0 && this.py <= 0.1) {
          // Sun Dash soars right over chasms!
          this.py = 0.1;
          this.vy = 0;
          this.isGrounded = true;
        } else if (overGap && this.py < -0.15) {
          this.fallingInGap = true;
          this.isGrounded = false;
        } else if (!overGap && this.py <= 0) {
          this.py = 0;
          this.vy = 0;
          if (!wasGrounded) {
            this.isGrounded = true;
            this.sound.land();
            this.world.emitParticles(this.px, 0.08, 0, 7, [0.85, 0.72, 0.5], 2.2, 3.0, 0.35);
          }
        }
      } else {
        if (this.py < -6.5) {
          this.endGame('fall');
          return;
        }
      }

      // Running cycle, footsteps & ambient temple drum pulse
      this.runPhase += dt * this.speed * (this.powerups.boost > 0 ? 0.95 : 0.72);
      if (this.isGrounded && this.slideTimer <= 0 && !this.fallingInGap) {
        this.stepAccum += dt * (this.speed / 16.0);
        if (this.stepAccum >= 0.25) {
          this.stepAccum = 0;
          this.sound.step();
          if (Math.random() < 0.65) {
            this.world.emitParticles(this.px, 0.05, 0.2, 1, [0.82, 0.7, 0.5], 1.2, 1.4, 0.32);
          }
        }
      }
      if (this.powerups.boost > 0) {
        this.world.emitParticles(this.px, this.py + 1.0, 0.3, 2, [1, 0.75, 0.22], 2.0, 2.2, 0.3);
      }

      // Subtle rhythmic temple drum pulse
      this.drumAccum += dt * (this.guardianTimer > 0 ? 1.55 : 1.0);
      if (this.drumAccum >= 0.52) {
        this.drumAccum = 0;
        this.sound.drumBeat();
      }

      // Advance world & check biome transitions + checkpoints
      this.world.update(
        dt,
        advanceZ,
        this.distance,
        this.time,
        (biomeName) => {
          this.showBiomeBanner(biomeName);
        },
        (cpNum, cpDist) => {
          this.bonusScore += 100;
          const snapDist = Math.max(cpDist, Math.floor(this.distance));
          this.lastCheckpoint = {
            num: cpNum,
            dist: snapDist,
            bonusScore: this.bonusScore,
            coins: this.runCoins
          };
          this.sound.checkpoint();
          this.flashScreen('#58ffba', 0.36);
          this.world.emitParticles(this.px, this.py + 1.4, 0, 22, [0.28, 1.0, 0.7], 7.5, 8.0, 0.65);
          this.showToast(`CHECKPOINT ${cpNum}! +100`);
        }
      );
      this.world.env.torchPos[0] = this.px;
      this.world.env.torchPos[1] = this.py + 2.4;
      this.world.env.torchPos[2] = -0.8;

      // Collect coins (with optional magnet pull!)
      const magnetOn = this.powerups.magnet > 0;
      for (let i = 0; i < this.world.coins.length; i++) {
        const c = this.world.coins[i];
        if (c.collected) continue;
        if (magnetOn && c.z > -16 && c.z < 2.5) {
          c.x = lerp(c.x, this.px, Math.min(1, dt * 15));
          c.y = lerp(c.y, this.py + 1.15, Math.min(1, dt * 15));
          c.z = lerp(c.z, 0, Math.min(1, dt * 11));
        }
        const dx = Math.abs(c.x - this.px);
        const dz = Math.abs(c.z);
        const dy = Math.abs(c.y - (this.py + (this.slideTimer > 0 ? 0.65 : 1.15)));
        if (dx < 1.12 && dz < 1.15 && dy < 1.25) {
          c.collected = true;
          this.runCoins++;
          this.comboCount++;
          this.comboTimer = 2.6;
          this.multiplier = Math.min(5, 1 + Math.floor(this.comboCount / 10));
          this.bonusScore += 15 * this.multiplier;
          this.sound.coin();
          this.world.emitParticles(c.x, c.y, c.z, 6, [1, 0.88, 0.3], 4.5, 4.5, 0.36);
        }
      }

      // Collect power-ups
      for (let i = 0; i < this.world.powerups.length; i++) {
        const p = this.world.powerups[i];
        if (p.collected) continue;
        if (Math.abs(p.x - this.px) < 1.25 && Math.abs(p.z) < 1.3 && Math.abs(p.y - (this.py + 1.15)) < 1.6) {
          p.collected = true;
          const dur = this.getPowerupDuration(p.type);
          this.powerups[p.type] = dur;
          this.puMax[p.type] = dur;
          this.bonusScore += 100;
          this.sound.powerup();
          const col = p.type === 'magnet' ? [0.3, 0.85, 1] : p.type === 'shield' ? [0.3, 1, 0.7] : [1, 0.8, 0.2];
          this.flashScreen(p.type === 'magnet' ? '#48c9ff' : p.type === 'shield' ? '#3de09c' : '#ffcf48', 0.32);
          this.world.emitParticles(p.x, p.y, p.z, 18, col, 7, 7, 0.55);
          this.showToast(p.type === 'magnet' ? 'COIN MAGNET!' : p.type === 'shield' ? 'ANCIENT SHIELD!' : 'SUN DASH!');
        }
      }

      // Obstacle collisions
      const isSliding = this.slideTimer > 0;
      const pHeight = isSliding ? 0.85 : 2.0;
      const pHalfW = 0.42;

      for (let i = 0; i < this.world.obstacles.length; i++) {
        const o = this.world.obstacles[i];
        if (o.hit || o.smashed) continue;
        if (Math.abs(o.z) > 0.75) continue;

        const dx = Math.abs(o.x - this.px);
        if (dx > 1.0 + pHalfW) continue;

        // If Sun Dash boost is active, SMASH right through obstacles for bonus points!
        if (this.powerups.boost > 0) {
          o.smashed = true;
          o.vy = 11 + Math.random() * 4;
          o.vx = (o.x >= this.px ? 1 : -1) * (9 + Math.random() * 5);
          this.bonusScore += 75;
          this.shake = 0.28;
          this.sound.smash();
          this.world.emitParticles(o.x, 1.3, o.z, 14, [1, 0.75, 0.28], 8, 8, 0.5);
          continue;
        }

        if (this.invulnTimer > 0) continue;

        if (o.type === 'low') {
          // Safe if jumping high enough over the hurdle
          if (this.py > 0.95) continue;
          o.hit = true;
          this.triggerStumble(o);
        } else if (o.type === 'high') {
          // Safe if sliding underneath OR jumping wildly over top
          if (isSliding || this.py > 2.65) continue;
          o.hit = true;
          this.triggerStumble(o);
        } else {
          // Full solid wall — side graze causes stumble, direct head-on causes catch (or shield break)!
          if (dx > 0.9) {
            o.hit = true;
            this.lane = this.px < o.x ? Math.max(-1, o.lane - 1) : Math.min(1, o.lane + 1);
            this.triggerStumble(o);
          } else {
            o.hit = true;
            if (this.powerups.shield > 0) {
              this.triggerStumble(o);
            } else {
              this.endGame('caught');
              return;
            }
          }
        }
      }

      // Vignette & speed-lines status classes
      let vig = '';
      if (this.powerups.boost > 0) vig = 'boost';
      else if (this.guardianTimer > 0) vig = 'danger';
      else if (this.powerups.shield > 0) vig = 'shield';
      this.el.vignette.className = vig;

      const speedLines = document.getElementById('speed-lines');
      if (speedLines) {
        speedLines.classList.toggle('active', this.powerups.boost > 0 || this.speed > 31);
      }

      this.updateHUD();
    }

    updateHUD() {
      this.el.score.textContent = this.getTotalScore().toLocaleString();
      this.el.dist.textContent = Math.floor(this.distance);
      this.el.mult.textContent = 'x' + this.multiplier;
      if (this.el.speed) {
        this.el.speed.textContent = (this.speed / START_SPEED).toFixed(1) + 'x';
      }
      if (this.el.cp) {
        if (this.lastCheckpoint) {
          this.el.cp.textContent = 'CP ' + this.lastCheckpoint.num;
          this.el.cp.classList.remove('hidden');
        } else {
          this.el.cp.classList.add('hidden');
        }
      }
      this.el.coins.textContent = String(this.runCoins);

      // Active power-up bars
      let html = '';
      const labels = { magnet: 'MAGNET', shield: 'SHIELD', boost: 'SUN DASH' };
      for (const key of ['boost', 'shield', 'magnet']) {
        const rem = this.powerups[key];
        if (rem > 0) {
          const pct = clamp((rem / (this.puMax[key] || 1)) * 100, 0, 100);
          html += `
            <div class="pu-bar pu-${key}">
              <div class="pu-head"><span>${labels[key]}</span><span>${rem.toFixed(1)}s</span></div>
              <div class="pu-track"><div class="pu-fill" style="width:${pct}%"></div></div>
            </div>`;
        }
      }
      this.el.puBars.innerHTML = html;
    }

    renderRunner(eng) {
      const sk = this.getSkin();
      const x = this.px;
      const y = this.py;
      const sliding = this.slideTimer > 0 && this.state === 'playing';
      const air = !this.isGrounded && !this.fallingInGap;
      const ph = this.runPhase;
      const swing = air ? 0.65 : sliding ? 0.15 : Math.sin(ph) * 0.95;
      const bob = sliding ? 0 : air ? 0.08 : Math.abs(Math.cos(ph)) * 0.13;
      const stumbleWob = this.stumbleTimer > 0 ? Math.sin(this.time * 42) * 0.22 : 0;

      // Ground contact shadow (shrinks slightly as you jump higher)
      if (!this.world.isOverGap(0) || this.powerups.boost > 0) {
        const shScale = clamp(1.35 - y * 0.16, 0.55, 1.35);
        eng.drawShadow(x, 0, 0, shScale, shScale * 0.95, clamp(0.88 - y * 0.14, 0.2, 0.88));
      }

      const tiltZ = -this.lean * 0.65 + stumbleWob;
      const pitchX = sliding ? -1.18 : air ? 0.22 : 0.18;
      const baseY = y + bob + (sliding ? 0.42 : 0.95);

      // Torso
      eng.drawMesh('box', 'white', x, baseY + 0.25, 0, pitchX, 0, tiltZ, 0.62, 0.78, 0.36, { color: [sk.shirt[0], sk.shirt[1], sk.shirt[2], 1] });
      // Explorer scarf / belt accent
      eng.drawMesh('box', 'white', x, baseY - 0.1, 0, pitchX, 0, tiltZ, 0.65, 0.16, 0.39, { color: [sk.accent[0], sk.accent[1], sk.accent[2], 1] });
      // Backpack (faces the player nicely!)
      eng.drawMesh('box', 'white', x, baseY + 0.28, 0.26, pitchX, 0, tiltZ, 0.46, 0.56, 0.24, { color: [sk.pack[0], sk.pack[1], sk.pack[2], 1] });
      // Head
      const hy = sliding ? baseY + 0.45 : baseY + 0.86;
      const hz = sliding ? 0.38 : -0.06;
      eng.drawMesh('sphere', 'white', x, hy, hz, 0, 0, tiltZ, 0.48, 0.5, 0.48, { color: [sk.skin[0], sk.skin[1], sk.skin[2], 1] });
      // Explorer hat / crown with gold band
      eng.drawMesh('cyl', 'white', x, hy + 0.21, hz, -0.08, 0, tiltZ, 0.82, 0.08, 0.82, { color: [sk.hat[0], sk.hat[1], sk.hat[2], 1] });
      eng.drawMesh('cyl', 'white', x, hy + 0.33, hz, -0.08, 0, tiltZ, 0.48, 0.25, 0.48, { color: [sk.hat[0], sk.hat[1], sk.hat[2], 1] });
      eng.drawMesh('cyl', 'white', x, hy + 0.25, hz, -0.08, 0, tiltZ, 0.5, 0.06, 0.5, { color: [sk.accent[0], sk.accent[1], sk.accent[2], 1], spec: 64 });

      // Flowing animated expedition scarf waving in the wind!
      if (!sliding) {
        const scarfColor = [sk.accent[0], sk.accent[1], sk.accent[2], 1];
        for (let seg = 1; seg <= 3; seg++) {
          const flutter = Math.sin(this.time * 16 - seg * 1.3) * 0.08 * seg;
          eng.drawMesh(
            'box', 'white',
            x + flutter - this.lean * seg * 0.14,
            baseY + 0.66 - seg * 0.05 + Math.abs(flutter) * 0.35,
            0.22 + seg * 0.28,
            0.35 + seg * 0.12, 0, tiltZ * 0.4 + flutter * 1.2,
            0.22 - seg * 0.03, 0.06, 0.34,
            { color: scarfColor, emissive: [sk.accent[0] * 0.18, sk.accent[1] * 0.14, sk.accent[2] * 0.08] }
          );
        }
      }

      // Arms
      for (let side = -1; side <= 1; side += 2) {
        const aRot = sliding ? -0.9 : (side * swing * 0.95);
        eng.drawMesh(
          'box', 'white',
          x + side * 0.42, baseY + 0.25 + (sliding ? 0.05 : 0), Math.sin(aRot) * 0.22,
          aRot + (sliding ? -0.4 : 0.25), 0, tiltZ * 0.8,
          0.2, 0.62, 0.2,
          { color: [sk.shirt[0] * 0.92, sk.shirt[1] * 0.92, sk.shirt[2] * 0.92, 1] }
        );
      }

      // Legs
      for (let side = -1; side <= 1; side += 2) {
        const lRot = sliding ? 1.4 : (-side * swing);
        const ly = sliding ? y + 0.25 : (baseY - 0.5 + Math.abs(Math.sin(lRot)) * 0.08);
        const lz = sliding ? -0.45 : Math.sin(lRot) * 0.3;
        eng.drawMesh(
          'box', 'white',
          x + side * 0.18, ly, lz,
          lRot, 0, tiltZ * 0.4,
          0.24, 0.74, 0.25,
          { color: [sk.pants[0], sk.pants[1], sk.pants[2], 1] }
        );
        // Boots
        eng.drawMesh(
          'box', 'white',
          x + side * 0.18, sliding ? y + 0.2 : Math.max(0.08, ly - 0.34), lz + (sliding ? -0.35 : 0.02),
          lRot * 0.5, 0, 0,
          0.25, 0.2, 0.36,
          { color: [0.22, 0.13, 0.07, 1] }
        );
      }

      // Active Power-Up Auras on runner!
      if (this.powerups.shield > 0) {
        const pulse = 1.0 + Math.sin(this.time * 8) * 0.06;
        eng.drawMesh(
          'sphere', 'glow',
          x, y + 1.1, 0,
          0, 0, 0,
          2.05 * pulse, 2.55 * pulse, 2.05 * pulse,
          { color: [0.25, 1.0, 0.68, 0.28], emissive: [0.15, 0.72, 0.48], unlit: true, additive: true, noDepthWrite: true }
        );
      } else if (this.invulnTimer > 0) {
        const pulse = 0.95 + Math.sin(this.time * 18) * 0.08;
        eng.drawMesh(
          'sphere', 'glow',
          x, y + 1.1, 0,
          0, 0, 0,
          1.95 * pulse, 2.4 * pulse, 1.95 * pulse,
          { color: [0.4, 1.0, 0.85, 0.22], emissive: [0.2, 0.75, 0.65], unlit: true, additive: true, noDepthWrite: true }
        );
      }
      if (this.powerups.boost > 0) {
        const pulse = 1.0 + Math.sin(this.time * 18) * 0.1;
        eng.drawMesh(
          'sphere', 'glow',
          x, y + 1.1, 0.15,
          0, 0, 0,
          2.2 * pulse, 2.7 * pulse, 2.6 * pulse,
          { color: [1.0, 0.76, 0.18, 0.36], emissive: [1.0, 0.6, 0.08], unlit: true, additive: true, noDepthWrite: true }
        );
      }
      if (this.powerups.magnet > 0) {
        const spin = this.time * 5;
        for (let k = 0; k < 3; k++) {
          const a = spin + k * (Math.PI * 2 / 3);
          eng.drawMesh(
            'sphere', 'glow',
            x + Math.cos(a) * 1.15, y + 1.15, Math.sin(a) * 1.15,
            0, 0, 0,
            0.34, 0.34, 0.34,
            { color: [0.35, 0.85, 1.0, 0.9], emissive: [0.3, 0.8, 1], unlit: true, additive: true, noDepthWrite: true }
          );
        }
      }
    }

    renderGuardian(eng) {
      if (this.state === 'title') return;
      if (this.guardianDist > 8.6) return;
      // Slight flanking offset so the player can always see their explorer clearly during danger!
      const sideSign = this.lane >= 0 ? -1 : 1;
      const gx = this.px * 0.78 + sideSign * (this.state === 'gameover' ? 0.15 : 0.75);
      const gz = this.guardianDist;
      const bob = Math.abs(Math.cos(this.runPhase * 0.92)) * 0.18;
      const sw = Math.sin(this.runPhase * 0.92) * 0.85;
      const eyeColor = this.guardianTimer > 0 || this.state === 'gameover' ? [1.0, 0.18, 0.12] : [1.0, 0.62, 0.12];

      eng.drawShadow(gx, 0, gz, 1.8, 1.5, 0.78);

      // Hulking dark obsidian Stone Guardian chasing right behind you!
      eng.drawMesh('box', 'stone', gx, 1.45 + bob, gz, 0.25, 0, 0, 1.2, 1.32, 0.84, { color: [0.22, 0.18, 0.16, 1] });
      // Glowing molten rune crack core across Guardian's torso
      eng.drawMesh('box', 'glow', gx, 1.5 + bob, gz - 0.44, 0.25, 0, 0.15, 0.42, 0.72, 0.08, { color: [eyeColor[0], eyeColor[1], eyeColor[2], 0.95], emissive: eyeColor, unlit: true });
      // Massive shoulders
      eng.drawMesh('box', 'stone', gx, 1.92 + bob, gz, 0.2, 0, 0, 1.68, 0.48, 0.78, { color: [0.3, 0.22, 0.18, 1] });
      // Head & horns
      eng.drawMesh('box', 'stone', gx, 2.4 + bob, gz - 0.12, 0.18, 0, 0, 0.74, 0.68, 0.72, { color: [0.18, 0.14, 0.13, 1] });
      for (let s = -1; s <= 1; s += 2) {
        eng.drawMesh('cone', 'white', gx + s * 0.42, 2.84 + bob, gz - 0.1, 0.15, 0, -s * 0.4, 0.24, 0.6, 0.24, { color: [0.72, 0.56, 0.34, 1] });
        // Glowing menacing eyes visible right through the mist!
        eng.drawMesh('sphere', 'glow', gx + s * 0.18, 2.46 + bob, gz - 0.5, 0, 0, 0, 0.2, 0.16, 0.16, { color: [eyeColor[0], eyeColor[1], eyeColor[2], 1], emissive: eyeColor, unlit: true });
        // Heavy pumping arms
        eng.drawMesh('box', 'stone', gx + s * 0.84, 1.35 + bob, gz + Math.sin(s * sw) * 0.3, s * sw, 0, -s * 0.12, 0.42, 1.1, 0.44, { color: [0.22, 0.17, 0.16, 1] });
        // Heavy legs
        eng.drawMesh('box', 'stone', gx + s * 0.35, 0.6 + bob * 0.4, gz - Math.sin(s * sw) * 0.22, -s * sw * 0.8, 0, 0, 0.44, 1.0, 0.48, { color: [0.16, 0.13, 0.12, 1] });
      }
    }

    render() {
      const shX = (Math.random() - 0.5) * this.shake * 0.85;
      const shY = (Math.random() - 0.5) * this.shake * 0.65;

      let cam;
      if (this.state === 'title') {
        cam = {
          ex: this.px * 0.45 + Math.sin(this.time * 0.35) * 0.7,
          ey: 4.1,
          ez: 7.5,
          tx: this.px * 0.18,
          ty: 1.5,
          tz: -14,
          roll: 0,
          fovBoost: 0
        };
      } else {
        cam = {
          ex: this.px * 0.58 + shX,
          ey: 5.15 + Math.max(0, this.py) * 0.42 + shY,
          ez: 7.9 + (this.guardianTimer > 0 ? 0.6 : 0),
          tx: this.px * 0.28 + shX * 0.4,
          ty: 1.55 + Math.max(0, this.py) * 0.22,
          tz: -15,
          roll: this.camRoll,
          fovBoost: this.fovBoost
        };
      }

      this.eng.beginFrame(this.world.env, cam, this.time);
      this.world.render(this.eng, this.time);
      this.renderRunner(this.eng);
      this.renderGuardian(this.eng);
    }

    loop(now) {
      this.raf = requestAnimationFrame((t) => this.loop(t));

      // Frame rate cap when user picks 60 or 90 FPS (0 = Auto, 120 = up to 120Hz native)
      const cap = this.settings.targetFps;
      if (cap > 0 && cap < 120) {
        const minInterval = 1000 / cap - 1.2;
        if (now - this.lastRenderTime < minInterval) return;
      }

      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      this.lastRenderTime = now;
      const dt = clamp(rawDt, 0.001, 0.05);

      // Live smoothed FPS counter
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.45) {
        this.measuredFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        if (this.settings.showFps) {
          this.el.fpsBadge.textContent = this.measuredFps + ' FPS';
        }
        if (!this.el.screenSettings.classList.contains('hidden')) {
          this.el.settingsFpsLive.textContent = this.measuredFps + ' FPS';
        }
      }

      this.update(dt);
      this.render();
    }

    bindEvents() {
      // UI Buttons
      document.getElementById('btn-play').addEventListener('click', () => this.startRun());
      document.getElementById('btn-retry').addEventListener('click', () => this.startRun());
      if (this.el.btnRespawnCp) {
        this.el.btnRespawnCp.addEventListener('click', () => this.respawnAtCheckpoint());
      }
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-pause-restart').addEventListener('click', () => this.startRun());
      document.getElementById('btn-pause-menu').addEventListener('click', () => this.goToMenu());
      document.getElementById('btn-go-menu').addEventListener('click', () => this.goToMenu());
      document.getElementById('btn-shop').addEventListener('click', () => this.openShop('title'));
      document.getElementById('btn-go-shop').addEventListener('click', () => this.openShop('gameover'));
      document.getElementById('btn-shop-close').addEventListener('click', () => this.closeShop());
      document.getElementById('btn-settings').addEventListener('click', () => this.openSettings('title'));
      document.getElementById('btn-pause-settings').addEventListener('click', () => this.openSettings('pause'));
      document.getElementById('btn-settings-close').addEventListener('click', () => this.closeSettings());

      // FPS mode buttons
      this.el.fpsSelector.querySelectorAll('.fps-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.sound.click();
          this.settings.targetFps = Number(btn.dataset.fps);
          saveSettings(this.settings);
          this.syncSettingsUI();
        });
      });

      this.el.btnToggleFps.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.click();
        this.settings.showFps = !this.settings.showFps;
        saveSettings(this.settings);
        this.syncSettingsUI();
      });

      // Auth tabs & form
      this.el.tabSignup.addEventListener('click', () => {
        this.authMode = 'signup';
        this.el.acctMsg.classList.add('hidden');
        this.syncSettingsUI();
      });
      this.el.tabLogin.addEventListener('click', () => {
        this.authMode = 'login';
        this.el.acctMsg.classList.add('hidden');
        this.syncSettingsUI();
      });

      this.el.btnAuthSubmit.addEventListener('click', async () => {
        this.sound.unlock();
        this.el.btnAuthSubmit.disabled = true;
        try {
          let res;
          if (this.authMode === 'signup') {
            res = await this.account.signUp(
              this.el.inpUsername.value,
              this.el.inpEmail.value,
              this.el.inpPassword.value,
              this.save
            );
          } else {
            res = await this.account.logIn(
              this.el.inpUsername.value,
              this.el.inpPassword.value
            );
          }
          if (res.ok) {
            this.save = res.save;
            this.el.inpPassword.value = '';
            this.sound.powerup();
            this.syncSettingsUI();
            this.syncTitleUI();
            this.showAccountMsg(res.message, false);
          } else {
            this.sound.stumble();
            this.showAccountMsg(res.error, true);
          }
        } finally {
          this.el.btnAuthSubmit.disabled = false;
        }
      });

      document.getElementById('btn-logout').addEventListener('click', () => {
        this.sound.click();
        const res = this.account.logOut();
        this.save = res.save;
        this.syncSettingsUI();
        this.syncTitleUI();
        this.showAccountMsg('Signed out. Playing as Guest.', false);
      });

      const doExport = () => {
        const code = this.account.exportBackupCode(this.save);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => {
            this.showAccountMsg('Backup code copied! Paste it on any phone to restore.', false);
          }).catch(() => {
            global.prompt('Copy your Temple Dash backup code:', code);
          });
        } else {
          global.prompt('Copy your Temple Dash backup code:', code);
        }
      };

      const doImport = () => {
        const code = global.prompt('Paste your Temple Dash backup code (starts with TD1:):');
        if (!code) return;
        const res = this.account.importBackupCode(code);
        if (res.ok) {
          this.save = res.save;
          this.sound.powerup();
          this.syncTitleUI();
          this.showAccountMsg(res.message, false);
        } else {
          this.sound.stumble();
          this.showAccountMsg(res.error, true);
        }
      };

      document.getElementById('btn-sync-now').addEventListener('click', async () => {
        this.sound.unlock();
        const res = await this.account.syncCloudNow(this.save);
        if (res.ok) {
          this.save = res.save;
          this.sound.powerup();
          this.syncTitleUI();
          this.showAccountMsg(res.message, false);
        } else {
          this.sound.stumble();
          this.showAccountMsg(res.error, true);
        }
      });

      document.getElementById('btn-export-save').addEventListener('click', doExport);
      document.getElementById('btn-export-guest').addEventListener('click', doExport);
      document.getElementById('btn-import-save').addEventListener('click', doImport);
      document.getElementById('btn-import-guest').addEventListener('click', doImport);

      document.getElementById('btn-save-cloud').addEventListener('click', () => {
        const ok = this.account.saveCloudConfig(this.el.inpCloudUrl.value, this.el.inpCloudKey.value);
        this.sound.click();
        this.showAccountMsg(
          ok ? 'Cloud sync configured! Sign up or log in with email to sync across devices.' : 'Cloud sync cleared (using local device storage).',
          false
        );
      });

      const toggleMute = () => {
        this.sound.unlock();
        this.sound.toggleMute();
        this.updateMuteUI();
      };
      document.getElementById('btn-mute').addEventListener('click', toggleMute);
      this.el.btnTitleMute.addEventListener('click', toggleMute);
      this.el.btnSettingsMute.addEventListener('click', toggleMute);

      // Keyboard controls (PC testing — ignored while typing inside Account form inputs!)
      global.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          this.sound.unlock();
          this.moveLane(-1);
        } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
          this.sound.unlock();
          this.moveLane(1);
        } else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') {
          e.preventDefault();
          this.sound.unlock();
          if (this.state === 'title' || this.state === 'gameover') {
            if (!this.el.screenShop.classList.contains('hidden')) return;
            if (!this.el.screenSettings.classList.contains('hidden')) return;
            this.startRun();
          } else if (this.state === 'playing') {
            this.triggerJump();
          }
        } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
          e.preventDefault();
          this.sound.unlock();
          this.triggerSlide();
        } else if (k === 'p' || k === 'P' || k === 'Escape') {
          if (!this.el.screenSettings.classList.contains('hidden')) {
            this.closeSettings();
            return;
          }
          this.togglePause();
        } else if (k === 'Enter') {
          if (this.state === 'title' || this.state === 'gameover') {
            if (!this.el.screenShop.classList.contains('hidden')) return;
            if (!this.el.screenSettings.classList.contains('hidden')) return;
            this.startRun();
          }
        } else if (k === 'm' || k === 'M') {
          toggleMute();
        }
      });

      // Lightning-fast touch swipe controls (optimized for Android/iOS!)
      let touchStartX = 0;
      let touchStartY = 0;
      let touchActive = false;
      let swipeFired = false;
      const SWIPE_THRESHOLD = 26;

      this.canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 0) return;
        this.sound.unlock();
        const t = e.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        touchActive = true;
        swipeFired = false;
      }, { passive: true });

      this.canvas.addEventListener('touchmove', (e) => {
        if (!touchActive || swipeFired || e.touches.length === 0) return;
        const t = e.touches[0];
        const dx = t.clientX - touchStartX;
        const dy = t.clientY - touchStartY;
        if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;
        swipeFired = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          this.moveLane(dx > 0 ? 1 : -1);
        } else {
          if (dy < 0) this.triggerJump();
          else this.triggerSlide();
        }
      }, { passive: true });

      this.canvas.addEventListener('touchend', () => {
        touchActive = false;
        swipeFired = false;
      }, { passive: true });

      // Pointer drag fallback for mouse/trackpad swiping
      let ptrDown = false;
      let ptrX = 0;
      let ptrY = 0;
      let ptrFired = false;
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        this.sound.unlock();
        ptrDown = true;
        ptrFired = false;
        ptrX = e.clientX;
        ptrY = e.clientY;
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!ptrDown || ptrFired || e.pointerType === 'touch') return;
        const dx = e.clientX - ptrX;
        const dy = e.clientY - ptrY;
        if (Math.hypot(dx, dy) < 34) return;
        ptrFired = true;
        if (Math.abs(dx) > Math.abs(dy)) this.moveLane(dx > 0 ? 1 : -1);
        else if (dy < 0) this.triggerJump();
        else this.triggerSlide();
      });
      global.addEventListener('pointerup', () => {
        ptrDown = false;
        ptrFired = false;
      });

      // Pause cleanly if player switches apps / locks phone
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'playing') {
          this.togglePause();
        }
      });

      global.addEventListener('resize', () => this.eng.resize());
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    TD.game = new Game();
  });
})(window);
