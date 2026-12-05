import { SKINS, skinById } from '../world/skins.js';

const STORAGE_KEY = 'retroavia.dimensions.v4';
const LEGACY_KEYS = ['retroavia.dimensions.v3', 'retroavia.dimensions.v2'];
/** Bumped when the levels are redesigned: records set on the old maps (much
 * shorter) are cleared, progress and codes are kept. */
export const LEVELS_VERSION = 2;

const DEFAULT_PROGRESS = {
  heroName: '',
  bestLevel: 1,
  bestScore: 0,
  /** Flat list of every code ever received — kept for backwards
   * compatibility with saves written before `rewardCodes` existed. */
  unlockedRewards: [],
  /** The authoritative store: one stable code per reward tier, keyed by tier
   * name ({ midpoint: "RETRO3-…", final: "RETRO5-…" }). Replaying a reward
   * level re-shows the SAME code instead of asking for a new one — see
   * Game.showReward. Codes are redeemed by email and tracked by hand, so one
   * player must map to one code per tier. */
  rewardCodes: {},
  /** Tiers earned but whose code has not arrived from the server yet
   * (offline, server down): { midpoint: { level: 4, at: 1790000000000 } }.
   * The menu retries them, so an earned reward can never be lost. */
  pendingRewards: {},
  /** Per level: { bestScore, cleared, bestTime (seconds), stars: [finish,
   * all crystals, under par] }. */
  levelStats: {},
  levelsVersion: LEVELS_VERSION,
  /** Hidden RetroAvia tokens collected, per level: { "1": [0, 2] }. */
  tokens: {},
  /** Bosses beaten at least once: { wind: true, keeper: true }. */
  bosses: {},
  /** Wardrobe: skins unlocked and the one worn. */
  skins: { owned: ['classic'], equipped: 'classic' },
  /** Weekly leaderboard: the signed player id from the server, whether the
   * player agreed to show their hero name (null = not asked yet) and the
   * weeks they finished first ("2026-W39:3"), from the hall of fame. */
  leaderboard: { player: null, optIn: null, champion: [] },
  /** Pilot playtest: the feedback form is offered once. */
  playtest: { asked: false },
  abilities: {
    doubleJump: false,
    dash: false,
    pound: false
  },
  // Chosen at game start (see MainMenu/Game._applyClassBonuses) —
  // 'tiratore' | 'acrobata' | 'guardiano' | null (not chosen yet).
  chosenClass: null,
  /** Story screens already read: replays show them instantly, no typewriter. */
  seenStory: {},
  settings: {
    /** null = the browser's language (see i18n/index.js) */
    lang: null,
    audio: true,
    musicVolume: 1,
    sfxVolume: 1,
    screenShake: 1,
    quality: 'auto',   // 'auto' | 'high' | 'low' — see core/quality.js
    flashes: 'normal', // 'normal' | 'reduced'
    motion: 'auto',    // 'auto' (the system's choice) | 'reduced' | 'full'
    /** custom keys {action: [code, code]}; null = the defaults */
    keys: null,
    touchSize: 'm',    // 's' | 'm' | 'l'
    touchOpacity: 0.85,
    touchSwap: false,  // left-handed: jump on the left, arrows on the right
    /** assists: slower game, extra energy (times then skip the leaderboard) */
    gameSpeed: 1,
    extraEnergy: 0,
    textSize: 'normal',
    contrast: false,
    allowPortrait: false
  },
  completedGame: false
};

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export class SaveManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        // One-time migration so existing players keep their progress (and,
        // more importantly, any discount code they already earned).
        for (const key of LEGACY_KEYS) {
          const legacy = localStorage.getItem(key);
          if (legacy) { raw = legacy; break; }
        }
      }
      if (!raw) return structuredClone(DEFAULT_PROGRESS);
      const parsed = JSON.parse(raw);
      if (!isObject(parsed)) return structuredClone(DEFAULT_PROGRESS);
      const data = {
        ...structuredClone(DEFAULT_PROGRESS),
        ...parsed,
        settings: { ...DEFAULT_PROGRESS.settings, ...(isObject(parsed.settings) ? parsed.settings : {}) },
        abilities: { ...DEFAULT_PROGRESS.abilities, ...(isObject(parsed.abilities) ? parsed.abilities : {}) },
        rewardCodes: { ...(isObject(parsed.rewardCodes) ? parsed.rewardCodes : {}) },
        pendingRewards: { ...(isObject(parsed.pendingRewards) ? parsed.pendingRewards : {}) },
        levelStats: { ...(isObject(parsed.levelStats) ? parsed.levelStats : {}) },
        seenStory: { ...(isObject(parsed.seenStory) ? parsed.seenStory : {}) },
        tokens: { ...(isObject(parsed.tokens) ? parsed.tokens : {}) },
        bosses: { ...(isObject(parsed.bosses) ? parsed.bosses : {}) },
        skins: { ...DEFAULT_PROGRESS.skins, ...(isObject(parsed.skins) ? parsed.skins : {}) },
        leaderboard: { ...DEFAULT_PROGRESS.leaderboard, ...(isObject(parsed.leaderboard) ? parsed.leaderboard : {}) },
        playtest: { ...DEFAULT_PROGRESS.playtest, ...(isObject(parsed.playtest) ? parsed.playtest : {}) },
        unlockedRewards: Array.isArray(parsed.unlockedRewards) ? parsed.unlockedRewards : []
      };
      // Levels redesigned since this save was written: old records are for
      // maps that no longer exist.
      if (!(Number(parsed.levelsVersion) >= LEVELS_VERSION)) {
        for (const [lvl, st] of Object.entries(data.levelStats)) {
          data.levelStats[lvl] = { bestScore: 0, cleared: !!st?.cleared };
        }
        data.bestScore = 0;
        data.levelsVersion = LEVELS_VERSION;
      }
      // sanitise the collections
      for (const [lvl, ids] of Object.entries(data.tokens)) {
        data.tokens[lvl] = Array.isArray(ids) ? [...new Set(ids.filter((i) => Number.isInteger(i) && i >= 0 && i < 3))] : [];
      }
      data.leaderboard.champion = Array.isArray(data.leaderboard.champion)
        ? [...new Set(data.leaderboard.champion.filter((w) => typeof w === 'string' && /^\d{4}-W\d{2}:\d{1,2}$/.test(w)))].slice(-200)
        : [];
      if (!Array.isArray(data.skins.owned)) data.skins.owned = ['classic'];
      data.skins.owned = [...new Set(['classic', ...data.skins.owned.filter((id) => skinById(id))])];
      if (!data.skins.owned.includes(data.skins.equipped)) data.skins.equipped = 'classic';
      // A hand-edited or corrupted save must not break the level maths.
      const best = Math.floor(Number(data.bestLevel));
      data.bestLevel = Number.isFinite(best) ? Math.min(Math.max(best, 1), 99) : 1;
      data.bestScore = Math.max(0, Number(data.bestScore) || 0);
      if (typeof data.heroName !== 'string') data.heroName = '';
      // Older saves only had the flat list: rebuild the per-tier map from it
      // so a returning player doesn't get a second code for a tier they
      // already completed.
      if (Object.keys(data.rewardCodes).length === 0) {
        for (const code of data.unlockedRewards) {
          if (typeof code !== 'string') continue;
          if (code.startsWith('RETRO3') && !data.rewardCodes.midpoint) data.rewardCodes.midpoint = code;
          if (code.startsWith('RETRO5') && !data.rewardCodes.final) data.rewardCodes.final = code;
        }
      }
      for (const tier of Object.keys(data.rewardCodes)) delete data.pendingRewards[tier];
      return data;
    } catch {
      return structuredClone(DEFAULT_PROGRESS);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* storage unavailable (private mode, quota) — fail silently */
    }
  }

  /**
   * @param {number} [time] seconds the clear took, for the level record
   * @param {boolean[]} [stars] the three stars earned on this run
   */
  recordLevelResult(level, score, cleared, time = null, stars = null) {
    this.data.bestLevel = Math.max(this.data.bestLevel, cleared ? level + 1 : level);
    this.data.bestScore = Math.max(this.data.bestScore, score);
    const prev = this.data.levelStats[level] || {};
    const entry = {
      bestScore: Math.max(prev.bestScore ?? 0, score),
      cleared: cleared || !!prev.cleared
    };
    const prevTime = Number.isFinite(prev.bestTime) ? prev.bestTime : null;
    if (cleared && Number.isFinite(time) && time > 0) entry.bestTime = prevTime === null ? time : Math.min(prevTime, time);
    else if (prevTime !== null) entry.bestTime = prevTime;
    const prevStars = Array.isArray(prev.stars) ? prev.stars : [false, false, false];
    entry.stars = prevStars.map((s, i) => !!s || !!(stars && stars[i]));
    const newStars = entry.stars.map((s, i) => s && !prevStars[i]);
    this.data.levelStats[level] = entry;
    this.save();
    return { newBestTime: cleared && Number.isFinite(time) && (prevTime === null || time < prevTime), newStars };
  }

  getStars(level) {
    const s = this.data.levelStats[level]?.stars;
    return Array.isArray(s) ? s.map(Boolean) : [false, false, false];
  }

  totalStars() {
    return Object.values(this.data.levelStats).reduce((n, st) => n + (Array.isArray(st?.stars) ? st.stars.filter(Boolean).length : 0), 0);
  }

  // ------------------------------------------------------------ tokens

  hasToken(level, id) {
    return (this.data.tokens[level] || []).includes(id);
  }

  /** Stores a token the first time it is found; returns whether it was new. */
  collectToken(level, id) {
    const list = this.data.tokens[level] || (this.data.tokens[level] = []);
    if (list.includes(id)) return false;
    list.push(id);
    this.save();
    return true;
  }

  /** Every token ever found, plus one per boss beaten. */
  tokensEarned() {
    const found = Object.values(this.data.tokens).reduce((n, ids) => n + ids.length, 0);
    return found + Object.keys(this.data.bosses).length;
  }

  /** Tokens left to spend: earned minus the price of every skin bought. */
  tokenBalance() {
    const spent = this.data.skins.owned.reduce((n, id) => n + (skinById(id)?.price || 0), 0);
    return Math.max(0, this.tokensEarned() - spent);
  }

  /** Returns whether this was the first time. */
  markBossDefeated(kind) {
    if (!kind || this.data.bosses[kind]) return false;
    this.data.bosses[kind] = true;
    this.save();
    return true;
  }

  // ------------------------------------------------------------- skins

  /** Why a skin is not available yet ('tokens:4', 'stars:20', 'boss:entity',
   * 'champion', 'unknown'), or null when it can be taken. The menu puts it in
   * words. */
  skinLock(id) {
    const skin = skinById(id);
    if (!skin) return 'unknown';
    if (this.data.skins.owned.includes(id)) return null;
    if (skin.stars && this.totalStars() < skin.stars) return `stars:${skin.stars}`;
    if (skin.boss && !this.data.bosses[skin.boss]) return `boss:${skin.boss}`;
    if (skin.champion && !this.data.leaderboard.champion.length) return 'champion';
    if (skin.price && this.tokenBalance() < skin.price) return `tokens:${skin.price}`;
    return null;
  }

  /** Buys (or claims) a skin. Returns whether it is now owned. */
  unlockSkin(id) {
    if (this.data.skins.owned.includes(id)) return true;
    if (this.skinLock(id)) return false;
    this.data.skins.owned.push(id);
    this.save();
    return true;
  }

  equipSkin(id) {
    if (!this.data.skins.owned.includes(id)) return false;
    this.data.skins.equipped = id;
    this.save();
    return true;
  }

  get equippedSkin() {
    return skinById(this.data.skins.equipped) || SKINS[0];
  }

  // -------------------------------------------------------- leaderboard

  setLeaderboard(patch) {
    this.data.leaderboard = { ...this.data.leaderboard, ...patch };
    this.save();
  }

  /** Records the weeks this player finished first ("2026-W39:3" = week 39,
   * dimension 3), as the server's hall of fame says. Returns how many are
   * new. Being a champion unlocks the "Campione" skin, nothing else. */
  addChampionWeeks(entries) {
    const known = new Set(this.data.leaderboard.champion);
    const fresh = (entries || []).map((e) => `${e.week}:${e.level}`)
      .filter((w) => /^\d{4}-W\d{2}:\d{1,2}$/.test(w) && !known.has(w));
    if (!fresh.length) return 0;
    this.data.leaderboard = { ...this.data.leaderboard, champion: [...this.data.leaderboard.champion, ...fresh].slice(-200) };
    this.save();
    return fresh.length;
  }

  /** Returns the code already received for this tier, or null. */
  getRewardCode(tier) {
    return this.data.rewardCodes[tier] || null;
  }

  /** Stores a code for a tier the first time it is earned. Never overwrites
   * an existing one; returns whether it was stored. */
  setRewardCode(tier, code) {
    if (this.data.rewardCodes[tier]) return false;
    this.data.rewardCodes[tier] = code;
    delete this.data.pendingRewards[tier];
    if (!this.data.unlockedRewards.includes(code)) this.data.unlockedRewards.push(code);
    this.save();
    return true;
  }

  setPendingReward(tier, level) {
    if (this.data.rewardCodes[tier] || this.data.pendingRewards[tier]) return;
    this.data.pendingRewards[tier] = { level, at: Date.now() };
    this.save();
  }

  getPendingRewards() {
    return { ...this.data.pendingRewards };
  }

  markStorySeen(key) {
    if (this.data.seenStory[key]) return;
    this.data.seenStory[key] = true;
    this.save();
  }

  unlockAbility(name) {
    if (!this.data.abilities[name]) {
      this.data.abilities[name] = true;
      this.save();
      return true;
    }
    return false;
  }

  setHeroName(name) {
    this.data.heroName = name;
    this.save();
  }

  setClass(id) {
    this.data.chosenClass = id;
    this.save();
  }

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.save();
  }

  markGameCompleted() {
    this.data.completedGame = true;
    this.save();
  }

  /** Wipes progress but DELIBERATELY keeps the discount codes (and any reward
   * still waiting for its code): they are redeemed by email and tracked by
   * hand, so a reset must never lose one or mint a second. */
  reset() {
    const keep = {
      // the wardrobe, the leaderboard id and the tokens found are the
      // player's to keep, like the codes
      skins: { ...this.data.skins, owned: [...this.data.skins.owned] },
      tokens: structuredClone(this.data.tokens),
      bosses: { ...this.data.bosses },
      leaderboard: { ...this.data.leaderboard },
      playtest: { ...this.data.playtest },
      rewardCodes: { ...this.data.rewardCodes },
      pendingRewards: { ...this.data.pendingRewards },
      unlockedRewards: [...this.data.unlockedRewards],
      settings: { ...this.data.settings },
      heroName: this.data.heroName
    };
    this.data = { ...structuredClone(DEFAULT_PROGRESS), ...keep };
    this.save();
  }
}
