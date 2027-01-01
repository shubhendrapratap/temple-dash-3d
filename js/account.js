(function (global) {
  'use strict';

  const TD = (global.TempleDash = global.TempleDash || {});

  const USERS_KEY = 'temple_dash_accounts_v1';
  const SESSION_KEY = 'temple_dash_session_v1';
  const CLOUD_CFG_KEY = 'temple_dash_cloud_cfg_v1';
  const GUEST_SAVE_KEY = 'temple_dash_save_v1';

  // Public Supabase project config (publishable key is safe for client apps; RLS protects every row!)
  const DEFAULT_CLOUD_CFG = {
    url: 'https://bpqlqcnubngmhobjlndi.supabase.co',
    anonKey: 'sb_publishable_6rvDjUN7c35kQyKzy4fmtA_cGW-22Oi'
  };

  function defaultSave() {
    return {
      bestScore: 0,
      bestDist: 0,
      totalCoins: 0,
      selectedSkin: 'explorer',
      ownedSkins: ['explorer'],
      upgrades: { magnet: 1, shield: 1, boost: 1 },
      runsPlayed: 0
    };
  }

  function normalizeSave(raw) {
    const d = defaultSave();
    if (!raw || typeof raw !== 'object') return d;
    return {
      bestScore: Number(raw.bestScore) || 0,
      bestDist: Number(raw.bestDist) || 0,
      totalCoins: Number(raw.totalCoins) || 0,
      selectedSkin: raw.selectedSkin || 'explorer',
      ownedSkins: Array.isArray(raw.ownedSkins) && raw.ownedSkins.length ? raw.ownedSkins : ['explorer'],
      upgrades: Object.assign({ magnet: 1, shield: 1, boost: 1 }, raw.upgrades || {}),
      runsPlayed: Number(raw.runsPlayed) || 0
    };
  }

  function randomSalt() {
    const bytes = new Uint8Array(12);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashPassword(password, salt) {
    const input = salt + '::' + password;
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      const data = new TextEncoder().encode(input);
      const buf = await global.crypto.subtle.digest('SHA-256', data);
      return 'sha256:' + Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback hash for non-HTTPS file:// previews
    let h1 = 0xdeadbeef ^ input.length;
    let h2 = 0x41c6ce57 ^ input.length;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    return 'fb:' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  class AccountManager {
    constructor() {
      this.accounts = safeRead(USERS_KEY, {});
      this.session = safeRead(SESSION_KEY, null);
      const savedCloud = safeRead(CLOUD_CFG_KEY, null);
      this.cloudCfg = (savedCloud && savedCloud.url && savedCloud.anonKey)
        ? savedCloud
        : { url: DEFAULT_CLOUD_CFG.url, anonKey: DEFAULT_CLOUD_CFG.anonKey };
      if (this.session && this.session.mode === 'local' && !this.accounts[this.session.key]) {
        this.session = null;
        safeWrite(SESSION_KEY, null);
      }
    }

    isSignedIn() {
      return Boolean(this.session && this.session.username);
    }

    getMode() {
      if (!this.session) return 'guest';
      return this.session.mode || 'local';
    }

    getDisplayName() {
      if (!this.session) return 'Guest Explorer';
      return this.session.username;
    }

    getEmail() {
      return (this.session && this.session.email) || '';
    }

    hasCloudConfig() {
      return Boolean(this.cloudCfg && this.cloudCfg.url && this.cloudCfg.anonKey);
    }

    getCloudConfig() {
      return { url: (this.cloudCfg && this.cloudCfg.url) || '', anonKey: (this.cloudCfg && this.cloudCfg.anonKey) || '' };
    }

    saveCloudConfig(url, anonKey) {
      const cleanUrl = (url || '').trim().replace(/\/+$/, '');
      const cleanKey = (anonKey || '').trim();
      if (!cleanUrl || !cleanKey) {
        this.cloudCfg = { url: DEFAULT_CLOUD_CFG.url, anonKey: DEFAULT_CLOUD_CFG.anonKey };
        try { localStorage.removeItem(CLOUD_CFG_KEY); } catch (e) {}
      } else {
        this.cloudCfg = { url: cleanUrl, anonKey: cleanKey };
        safeWrite(CLOUD_CFG_KEY, this.cloudCfg);
      }
      return this.hasCloudConfig();
    }

    loadActiveSave() {
      if (this.session && this.session.mode === 'local') {
        const rec = this.accounts[this.session.key];
        if (rec) return normalizeSave(rec.save);
      }
      if (this.session && this.session.mode === 'cloud' && this.session.cachedSave) {
        return normalizeSave(this.session.cachedSave);
      }
      return normalizeSave(safeRead(GUEST_SAVE_KEY, null));
    }

    persistSave(saveObj) {
      const clean = normalizeSave(saveObj);
      if (this.session && this.session.mode === 'local') {
        const rec = this.accounts[this.session.key];
        if (rec) {
          rec.save = clean;
          rec.updatedAt = new Date().toISOString();
          safeWrite(USERS_KEY, this.accounts);
          return;
        }
      }
      if (this.session && this.session.mode === 'cloud') {
        this.session.cachedSave = clean;
        safeWrite(SESSION_KEY, this.session);
        // Fire-and-forget cloud sync when configured
        this.pushCloudSave(clean).catch(() => {});
        return;
      }
      safeWrite(GUEST_SAVE_KEY, clean);
    }

    async signUp(username, email, password, currentSave) {
      const u = (username || '').trim();
      const e = (email || '').trim().toLowerCase();
      const p = password || '';

      if (u.length < 3 || u.length > 20) {
        return { ok: false, error: 'Username must be 3–20 characters.' };
      }
      if (p.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      // If user configured Supabase Cloud Sync and provided email, sign up in the cloud!
      if (this.hasCloudConfig() && e.includes('@')) {
        return this._cloudSignUp(u, e, p, currentSave);
      }

      const key = u.toLowerCase();
      if (this.accounts[key]) {
        return { ok: false, error: 'That username is already registered on this device.' };
      }

      const salt = randomSalt();
      const hash = await hashPassword(p, salt);
      const cleanSave = normalizeSave(currentSave);

      this.accounts[key] = {
        username: u,
        email: e,
        salt,
        hash,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        save: cleanSave
      };
      safeWrite(USERS_KEY, this.accounts);

      this.session = { mode: 'local', key, username: u, email: e };
      safeWrite(SESSION_KEY, this.session);

      return { ok: true, save: cleanSave, message: 'Account created! Progress saved on this device.' };
    }

    async logIn(identifier, password) {
      const id = (identifier || '').trim();
      const p = password || '';
      if (!id || !p) {
        return { ok: false, error: 'Enter your username/email and password.' };
      }

      if (this.hasCloudConfig() && id.includes('@')) {
        return this._cloudLogIn(id.toLowerCase(), p);
      }

      const low = id.toLowerCase();
      let foundKey = this.accounts[low] ? low : null;
      if (!foundKey) {
        for (const k of Object.keys(this.accounts)) {
          if (this.accounts[k].email && this.accounts[k].email === low) {
            foundKey = k;
            break;
          }
        }
      }

      if (!foundKey) {
        return { ok: false, error: 'Account not found on this device.' };
      }

      const rec = this.accounts[foundKey];
      const checkHash = await hashPassword(p, rec.salt);
      if (checkHash !== rec.hash) {
        return { ok: false, error: 'Incorrect password.' };
      }

      this.session = { mode: 'local', key: foundKey, username: rec.username, email: rec.email || '' };
      safeWrite(SESSION_KEY, this.session);
      return { ok: true, save: normalizeSave(rec.save), message: 'Welcome back, ' + rec.username + '!' };
    }

    logOut() {
      this.session = null;
      safeWrite(SESSION_KEY, null);
      return { ok: true, save: normalizeSave(safeRead(GUEST_SAVE_KEY, null)) };
    }

    // Export current save as a portable backup code (copy/paste between phones!)
    exportBackupCode(saveObj) {
      const payload = {
        v: 1,
        user: this.getDisplayName(),
        ts: Date.now(),
        save: normalizeSave(saveObj)
      };
      return 'TD1:' + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    }

    importBackupCode(code) {
      try {
        const clean = (code || '').trim();
        if (!clean.startsWith('TD1:')) {
          return { ok: false, error: 'Invalid backup code (must start with TD1:).' };
        }
        const json = decodeURIComponent(escape(atob(clean.slice(4))));
        const parsed = JSON.parse(json);
        if (!parsed || !parsed.save) {
          return { ok: false, error: 'Backup data is incomplete.' };
        }
        const save = normalizeSave(parsed.save);
        this.persistSave(save);
        return { ok: true, save, message: 'Progress restored from backup!' };
      } catch (e) {
        return { ok: false, error: 'Could not read backup code.' };
      }
    }

    // Optional Supabase Cloud Auth + Postgres sync (`player_saves` table)
    async _cloudSignUp(username, email, password, currentSave) {
      try {
        const { url, anonKey } = this.cloudCfg;
        const res = await fetch(url + '/auth/v1/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anonKey },
          body: JSON.stringify({ email, password, data: { username } })
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.msg || data.error_description || 'Cloud sign-up failed.' };
        }
        if (!data.access_token) {
          return { ok: true, save: normalizeSave(currentSave), message: 'Check your email to confirm your cloud account, then log in!' };
        }
        const userId = data.user && data.user.id;
        const cleanSave = normalizeSave(currentSave);
        this.session = {
          mode: 'cloud',
          username,
          email,
          userId,
          accessToken: data.access_token,
          refreshToken: data.refresh_token || '',
          cachedSave: cleanSave
        };
        safeWrite(SESSION_KEY, this.session);
        await this.pushCloudSave(cleanSave);
        return { ok: true, save: cleanSave, message: 'Cloud account created & synced!' };
      } catch (e) {
        return { ok: false, error: 'Could not reach cloud server. Check URL/internet.' };
      }
    }

    async _cloudLogIn(email, password) {
      try {
        const { url, anonKey } = this.cloudCfg;
        const res = await fetch(url + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anonKey },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok || !data.access_token) {
          return { ok: false, error: data.error_description || data.msg || 'Cloud login failed.' };
        }
        const userId = data.user && data.user.id;
        const username = (data.user && data.user.user_metadata && data.user.user_metadata.username) || email.split('@')[0];
        this.session = {
          mode: 'cloud',
          username,
          email,
          userId,
          accessToken: data.access_token,
          refreshToken: data.refresh_token || '',
          cachedSave: defaultSave()
        };
        const pulled = await this.pullCloudSave();
        const save = pulled || defaultSave();
        this.session.cachedSave = save;
        safeWrite(SESSION_KEY, this.session);
        return { ok: true, save, message: 'Cloud synced! Welcome back, ' + username + '!' };
      } catch (e) {
        return { ok: false, error: 'Could not reach cloud server. Check URL/internet.' };
      }
    }

    async refreshCloudSession() {
      if (!this.hasCloudConfig() || !this.session || this.session.mode !== 'cloud' || !this.session.refreshToken) {
        return false;
      }
      try {
        const { url, anonKey } = this.cloudCfg;
        const res = await fetch(url + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anonKey },
          body: JSON.stringify({ refresh_token: this.session.refreshToken })
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (!data.access_token) return false;
        this.session.accessToken = data.access_token;
        this.session.refreshToken = data.refresh_token || this.session.refreshToken;
        safeWrite(SESSION_KEY, this.session);
        return true;
      } catch (e) {
        return false;
      }
    }

    async syncCloudNow(saveObj) {
      if (!this.hasCloudConfig() || !this.session || this.session.mode !== 'cloud') {
        return { ok: false, error: 'Sign in with a cloud email account to sync.' };
      }
      const localSave = normalizeSave(saveObj);
      const remoteSave = await this.pullCloudSave();
      const merged = remoteSave ? {
        bestScore: Math.max(localSave.bestScore, remoteSave.bestScore),
        bestDist: Math.max(localSave.bestDist, remoteSave.bestDist),
        totalCoins: Math.max(localSave.totalCoins, remoteSave.totalCoins),
        selectedSkin: localSave.selectedSkin || remoteSave.selectedSkin,
        ownedSkins: Array.from(new Set([].concat(localSave.ownedSkins, remoteSave.ownedSkins))),
        upgrades: {
          magnet: Math.max(localSave.upgrades.magnet || 1, remoteSave.upgrades.magnet || 1),
          shield: Math.max(localSave.upgrades.shield || 1, remoteSave.upgrades.shield || 1),
          boost: Math.max(localSave.upgrades.boost || 1, remoteSave.upgrades.boost || 1)
        },
        runsPlayed: Math.max(localSave.runsPlayed, remoteSave.runsPlayed)
      } : localSave;
      const pushed = await this.pushCloudSave(merged);
      if (pushed) {
        this.session.cachedSave = merged;
        safeWrite(SESSION_KEY, this.session);
        return { ok: true, save: merged, message: 'Cloud save synced successfully!' };
      }
      return { ok: false, error: 'Could not sync right now. Check your internet connection.' };
    }

    async pushCloudSave(saveObj, retried) {
      if (!this.hasCloudConfig() || !this.session || this.session.mode !== 'cloud' || !this.session.accessToken) return false;
      const { url, anonKey } = this.cloudCfg;
      const clean = normalizeSave(saveObj);
      const res = await fetch(url + '/rest/v1/player_saves?on_conflict=user_id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: 'Bearer ' + this.session.accessToken,
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          user_id: this.session.userId,
          username: this.session.username,
          best_score: clean.bestScore,
          best_dist: clean.bestDist,
          save_data: clean,
          updated_at: new Date().toISOString()
        })
      });
      if (res.status === 401 && !retried) {
        const refreshed = await this.refreshCloudSession();
        if (refreshed) return this.pushCloudSave(saveObj, true);
      }
      return res.ok;
    }

    async pullCloudSave(retried) {
      if (!this.hasCloudConfig() || !this.session || this.session.mode !== 'cloud' || !this.session.accessToken) return null;
      const { url, anonKey } = this.cloudCfg;
      const res = await fetch(url + '/rest/v1/player_saves?user_id=eq.' + encodeURIComponent(this.session.userId) + '&select=save_data', {
        headers: {
          apikey: anonKey,
          Authorization: 'Bearer ' + this.session.accessToken
        }
      });
      if (res.status === 401 && !retried) {
        const refreshed = await this.refreshCloudSession();
        if (refreshed) return this.pullCloudSave(true);
      }
      if (!res.ok) return null;
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0] && rows[0].save_data) {
        return normalizeSave(rows[0].save_data);
      }
      return null;
    }
  }

  TD.AccountManager = AccountManager;
  TD.defaultSave = defaultSave;
})(window);
