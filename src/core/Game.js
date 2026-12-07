import { SaveManager } from './SaveManager.js';
import { AudioEngine } from './AudioEngine.js';
import { InputManager } from './InputManager.js';
import { ParticleSystem } from './ParticleSystem.js';
import { Camera } from './Camera.js';
import { GFX, applyQuality, applyReducedMotion, applyShake, applyFlashes } from './quality.js';
import { Player } from '../entities/Player.js';
import { Projectile } from '../entities/Projectile.js';
import { Enemy } from '../entities/Enemy.js';
import { LevelRuntime } from '../world/LevelRuntime.js';
import { LEVELS } from '../world/levels.js';
import { ScenePainter } from '../render/ScenePainter.js';
import { getStory } from '../narrative/story.js';
import { shuffledQuizPool, withShuffledAnswers, localizeQuestion } from '../narrative/quiz.js';
import { requestRewardCode, getRewardInfo, getRewardTier, MIDPOINT_LEVEL } from '../rewards/rewards.js';
import { aabbIntersect, clamp, formatTime } from '../utils/math.js';
import { mount, clearRoot, flashScreen } from '../ui/dom.js';
import { Menu } from '../ui/menu/Menu.js';
import { TitleScreen } from '../ui/menu/Title.js';
import { levelName } from '../ui/menu/PlayPage.js';
import { HUD } from '../ui/HUD.js';
import { BossBar } from '../ui/BossBar.js';
import { StoryOverlay } from '../ui/StoryOverlay.js';
import { QuizOverlay } from '../ui/QuizOverlay.js';
import { PauseMenu, SettingsModal, HowToModal, NewHeroModal, TutorialCompleteModal, RewardModal, GameCompleteModal, GameOverModal } from '../ui/Modals.js';
import { LevelResults } from '../ui/Results.js';
import { FeedbackModal } from '../ui/Feedback.js';
import { installKeyboardNav, padStep } from '../ui/nav.js';
import { keyLabel } from '../ui/keys.js';
import { t, tn, ordinal, setLang, detectLang, lang } from '../i18n/index.js';
import { MobileControls, TutorialHint } from '../ui/MobileControls.js';
import { OrientationOverlay } from '../ui/OrientationOverlay.js';
import { showToast } from '../ui/Toast.js';
import { prefersTouchUI } from '../utils/device.js';
import { track } from '../utils/analytics.js';
import { Leaderboard } from '../online/leaderboard.js';

const MAX_LEVELS = LEVELS.length;
/** How far above its top edge a room lets the player go (see _updateGameplay). */
export const CEILING = 200;
const REWARD_LEVELS = new Set([MIDPOINT_LEVEL, MAX_LEVELS]);

const ABILITY_ICON = { doubleJump: '🦘', dash: '💨', pound: '⬇️' };
/** How long each dimension stays on the title screen's backdrop, seconds. */
const TITLE_CYCLE = 7;

export class Game {
  constructor(renderer) {
    this.renderer = renderer;
    this.appEl = document.getElementById('app');

    this.save = new SaveManager();
    const st = this.save.data.settings;
    setLang(detectLang(st.lang));
    applyQuality(st.quality || 'auto');
    applyReducedMotion(st.motion || 'auto');
    applyShake(st.screenShake ?? 1);
    applyFlashes(st.flashes || 'normal');
    this._applyPageClasses();
    this.renderer.allowPortrait = !!this.save.data.settings.allowPortrait;
    this.renderer.refreshQuality();

    this.audio = new AudioEngine(this.save);
    this.leaderboard = new Leaderboard(this.save);
    // the hall of fame, once per session: a week at the top unlocks a skin
    this.leaderboard.ready
      .then((on) => (on ? this.leaderboard.hall() : null))
      .then((hall) => this._checkChampion(hall))
      .catch(() => {});
    this.input = new InputManager();
    if (st.keys) this.input.setKeys(st.keys);
    installKeyboardNav();
    this.particles = new ParticleSystem();
    this.camera = new Camera();
    this.painter = new ScenePainter();
    this.painter.keyText = (action) => keyLabel(this.input.keysFor(action)[0]);
    this.player = new Player();

    this.state = 'title';
    /** The dimension painted behind the title and the menu. */
    this.menuKey = LEVELS[0].key;
    this.menu = null;
    this._menuPage = 'play';
    this.selectedLevel = null;
    this.currentLevelIndex = 1;
    this.level = null;
    this.score = 0;
    this.levelStartScore = 0;
    this.gameTime = 0;
    this.levelTime = 0;
    this.heroName = this.save.data.heroName || '';
    this.elapsed = 0;
    this._goalToastCooldown = 0;
    /** Seconds of "hit-stop" left: the simulation freezes for a few frames
     * on every meaningful impact, which is what makes a hit feel like a hit. */
    this.hitStop = 0;
    this.respawnPoint = null;
    this.hasCheckpoint = false;
    this.pendingAbilityToast = null;
    this.portal = null;
    this.collectedCrystalIndices = new Set();
    this._quizPool = [];
    this._orientationNode = null;
    /** In-flight code requests to the server, keyed by reward tier. */
    this._claims = {};
    /** Whether the reward screen about to be shown is a first-time unlock. */
    this._rewardIsNew = {};
    this._lastResults = null;
    this._retryInArena = false;
    /** On-screen touch controls vs keyboard hints; flips automatically the
     * first time the player touches the screen or presses a game key. */
    this.touchMode = prefersTouchUI();
    this._controlsInset = 0;
    document.documentElement.classList.toggle('ra-touch', this.touchMode);

    this.hud = null;
    this.bossBar = null;
    this.mobileControls = null;
    this.tutorialHint = null;

    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    // iOS suspends the AudioContext when the app goes to the background and
    // never resumes it on its own — without this the game comes back silent.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.audio.unlock();
    });

    this._onViewportChange = () => {
      this._checkOrientation();
      this._measureControls();
    };
    window.addEventListener('resize', this._onViewportChange);
    window.addEventListener('orientationchange', this._onViewportChange);
    this.renderer.onResize = () => this._onViewportChange();

    this.showTitle();
    this._checkOrientation();
  }

  // ----------------------------------------------------------- orientation

  /** A platformer needs horizontal room. Held upright, a phone shows barely a
   * third of what the level design assumes, so touch devices in portrait get
   * a rotate prompt (dismissible — see OrientationOverlay) and gameplay is
   * suspended behind it rather than run blind. */
  _checkOrientation() {
    const root = document.documentElement;
    if (root.classList.contains('ra-virtual-landscape') && window.innerWidth > window.innerHeight * 1.05) {
      root.classList.remove('ra-virtual-landscape');
      this.renderer._resize();
      return;
    }

    const shouldBlock = this.touchMode && this.renderer.isPortrait && !this.renderer.allowPortrait;

    if (shouldBlock && !this._orientationNode) {
      if (this.state === 'playing') this.pause();
      this._orientationNode = OrientationOverlay({
        onVirtualLandscape: () => {
          root.classList.add('ra-virtual-landscape');
          this.renderer.allowPortrait = false;
          this.save.setSetting('allowPortrait', false);
          try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch { /* ignore */ }
          this.renderer._resize();
          this._checkOrientation();
        },
        onDismiss: () => {
          this.renderer.allowPortrait = true;
          this.save.setSetting('allowPortrait', true);
          this._checkOrientation();
        }
      });
      document.body.appendChild(this._orientationNode);
    } else if (!shouldBlock && this._orientationNode) {
      this._orientationNode.remove();
      this._orientationNode = null;
    }
  }

  setQuality(setting) {
    this.save.setSetting('quality', setting);
    const tier = applyQuality(setting);
    this.renderer.refreshQuality();
    return tier;
  }

  /** Applies and persists one setting from the settings screen. */
  _applySetting(key, value) {
    switch (key) {
      case 'audio': this.audio.setEnabled(!!value); return this.audio.enabled;
      case 'musicVolume': this.audio.setMusicVolume(value); return value;
      case 'sfxVolume': this.audio.setSfxVolume(value); this.audio.play('button'); return value;
      case 'screenShake': this.save.setSetting('screenShake', value); applyShake(value); this.camera.shake(4, 0.25); return value;
      case 'quality': return this.setQuality(value);
      case 'lang': this.save.setSetting('lang', value); return setLang(detectLang(value));
      case 'flashes': this.save.setSetting('flashes', value); applyFlashes(value); return value;
      case 'motion': this.save.setSetting('motion', value); applyReducedMotion(value); return value;
      case 'keys': this.input.setKeys(value); this.save.setSetting('keys', this.input.keys); return this.input.keys;
      case 'textSize': case 'contrast':
        this.save.setSetting(key, value); this._applyPageClasses(); return value;
      case 'allowPortrait':
        this.save.setSetting(key, !!value); this.renderer.allowPortrait = !!value; this._checkOrientation(); return !!value;
      case 'touchSize': case 'touchOpacity': case 'touchSwap':
        this.save.setSetting(key, value);
        if (this.state === 'playing' || this.state === 'paused') this._mountControls();
        return value;
      case 'gameSpeed':
        this.save.setSetting(key, Number(value) || 1);
        if (Number(value) < 1 && (this.state === 'playing' || this.state === 'paused')) this._runAssisted = true;
        return value;
      case 'extraEnergy':
        this.save.setSetting(key, Number(value) || 0);
        // takes effect from the next level start, never mid-run
        return value;
      default: this.save.setSetting(key, value); return value;
    }
  }

  /** Text size and contrast are classes on <html> (see style/ui.css). */
  _applyPageClasses() {
    if (typeof document === 'undefined') return;
    const st = this.save.data.settings;
    document.documentElement.classList.toggle('ra-text-large', st.textSize === 'large');
    document.documentElement.classList.toggle('ra-contrast', !!st.contrast);
  }

  /** Slower game speed or extra energy: helpful, but not for the leaderboard. */
  get assistsOn() {
    const st = this.save.data.settings;
    return (st.gameSpeed ?? 1) < 1 || (st.extraEnergy ?? 0) > 0;
  }

  /** What the menu pages and the settings panel need from the game. */
  _menuApp() {
    if (this._app) return this._app;
    const game = this;
    this._app = {
      save: this.save,
      painter: this.painter,
      leaderboard: this.leaderboard,
      get selectedLevel() { return game.selectedLevel; },
      set selectedLevel(v) { game.selectedLevel = v; },
      keyboard: () => this.input.lastInputKeyboard,
      settings: () => this.save.data.settings,
      setSetting: (key, value) => this._applySetting(key, value),
      keys: () => this.input.keys,
      keysFor: (action) => this.input.keysFor(action),
      capturing: () => !!this._capturing,
      setCapturing: (v) => { this._capturing = v; },
      sound: (name) => this.audio.play(name),
      start: (level) => this._startFromMenu(level),
      tutorial: () => { this.audio.play('button'); this.startTutorial(); },
      claim: (tier) => this._claimReward(tier),
      reset: () => { this.save.reset(); this.selectedLevel = null; },
      feedback: () => { this.audio.play('button'); FeedbackModal({ heroName: this.save.data.heroName, touch: this.touchMode, keyboard: this.input.lastInputKeyboard, stats: this._lastRunStats || null }); },
      preview: (lvl) => { if (lvl) { this.menuKey = lvl.key; this.appEl.dataset.dimension = String(lvl.id); } },
      onPage: (id) => { this._menuPage = id; },
      back: () => { this.audio.play('button'); this.showTitle(); }
    };
    return this._app;
  }

  _openSettings() {
    this.audio.play('button');
    SettingsModal({ app: this._menuApp(), keyboard: this.input.lastInputKeyboard });
  }

  // ------------------------------------------------------------ input mode

  /** Switches between on-screen touch controls and keyboard hints based on
   * what the player actually uses, instead of guessing once from the device. */
  _syncInputMode() {
    if (this.input.consumeTouchSeen() && !this.touchMode) this._setTouchMode(true);
    else if (this.input.consumeKeyboardSeen() && this.touchMode && this.state === 'playing') this._setTouchMode(false);
  }

  _setTouchMode(on) {
    if (this.touchMode === on) return;
    this.touchMode = on;
    document.documentElement.classList.toggle('ra-touch', on);
    if (this.state === 'playing' || this.state === 'paused') this._mountControls();
    this._checkOrientation();
  }

  /** Mounts the touch controls or the keyboard hint, whichever fits. */
  _mountControls() {
    this.mobileControls?.remove();
    this.mobileControls = null;
    this.tutorialHint?.remove();
    this.tutorialHint = null;
    if (this.touchMode) {
      const st = this.save.data.settings;
      this.mobileControls = MobileControls(this.input, this.player.abilities.dash, this.player.abilities.pound, { size: st.touchSize, opacity: st.touchOpacity, swap: st.touchSwap });
      mount(this.mobileControls);
      if (this.player.abilities.ranged) {
        const shootBtn = this.mobileControls.querySelector('.ra-touch-btn--shoot');
        if (shootBtn) shootBtn.hidden = false;
      }
    } else {
      this.tutorialHint = TutorialHint(this.player.abilities, (a) => this.input.keysFor(a));
      mount(this.tutorialHint);
      const hint = this.tutorialHint;
      setTimeout(() => {
        if (!hint.isConnected) return;
        hint.style.transition = 'opacity 0.6s';
        hint.style.opacity = '0';
        setTimeout(() => hint.remove(), 650);
      }, 5500);
    }
    this._measureControls();
  }

  /** How much of the bottom of the screen the touch controls cover, in world
   * units — the camera frames the level above them instead of behind them. */
  _measureControls() {
    const node = this.mobileControls;
    if (!node || !node.isConnected) { this._controlsInset = 0; return; }
    requestAnimationFrame(() => {
      if (!node.isConnected || !this.renderer.scale) return;
      const rect = node.getBoundingClientRect();
      const coveredCss = Math.max(0, this.renderer.height - rect.top);
      this._controlsInset = Math.min(coveredCss / this.renderer.scale, this.renderer.viewH * 0.35);
    });
  }

  /** The level's framing box, extended downward by the controls' height. */
  _framingBounds() {
    const b = this.level.viewBounds;
    if (!this._controlsInset) return b;
    return { ...b, bottom: b.bottom + this._controlsInset * 0.9 };
  }

  // ---------------------------------------------------------------- screens

  _clearOverlay() {
    clearRoot();
    this.input.clearEdges();
    this.hud = null;
    this.bossBar = null;
    this.mobileControls = null;
    this.tutorialHint = null;
  }

  _toMenuState(state) {
    this.state = state;
    this.audio.playTitle();
    this._clearOverlay();
    // Without this the canvas kept rendering the LAST level's background
    // (Omega's red storm, say) behind a menu whose CSS accent had already
    // reset to dimension 1's cyan.
    this.level = null;
    this.camera.reset(0, 0);
    this.particles.clear();
    this.renderer.canvas.setAttribute('aria-label', t('meta.canvasMenu'));
  }

  /** The title screen: logo, "press any key", the eight dimensions in turn. */
  showTitle() {
    this._toMenuState('title');
    this._titleStart = this.elapsed;
    mount(TitleScreen({
      touch: this.touchMode,
      keyboard: this.input.lastInputKeyboard,
      onStart: () => { this.audio.unlock(); this.audio.play('button'); this.showMainMenu(); },
      onLang: (id) => { this._applySetting('lang', id); this.showTitle(); }
    }));
  }

  showMainMenu(page = this._menuPage || 'play') {
    this._toMenuState('menu');
    this.menu = Menu(this._menuApp(), page);
    mount(this.menu.node);
    // A reward earned while offline gets its code as soon as the menu opens.
    for (const tier of Object.keys(this.save.getPendingRewards())) {
      this._claimReward(tier).then((code) => {
        if (code && this.menu?.node.isConnected && this.menu.page === 'rewards') this.menu.refresh();
      });
    }
  }

  /** "Play" from the map: the very first time, name and class come first. */
  _startFromMenu(level) {
    this.audio.play('button');
    const go = (name, classId) => this.startGame(name, classId, level);
    if (!this.save.data.heroName) {
      NewHeroModal({ save: this.save, keyboard: this.input.lastInputKeyboard, onGo: go });
      return;
    }
    go(this.save.data.heroName, this.save.data.chosenClass);
  }

  showTutorial() {
    HowToModal({ app: this._menuApp(), keyboard: this.input.lastInputKeyboard });
  }

  /** "Level 0": a short, real playable tutorial (see world/levels.js
   * TUTORIAL_LEVEL) — deliberately a separate entry point from startGame/
   * loadLevel so it can never touch save progress, the quiz pool, reward
   * logic, or currentLevelIndex bounds used elsewhere. */
  startTutorial() {
    this._fadeCanvasIn();
    track('tutorial_start');

    this.currentLevelIndex = 0;
    this.level = new LevelRuntime(0);
    this.player.abilities = { doubleJump: true, dash: true, ranged: true, melee: true, wallJump: true, pound: true };
    this.player.maxEnergy = 3;
    this.respawnPoint = { x: this.level.data.spawn.x, y: this.level.data.spawn.y };
    this.collectedCrystalIndices = new Set();
    this.hasCheckpoint = true;
    this.score = 0;
    this.levelStartScore = 0;
    this.gameTime = 0;
    this.levelTime = 0;
    const spawn = this.respawnPoint;
    this.player.spawn(spawn.x, spawn.y);
    this._resetCameraTo(spawn.x, spawn.y);
    this.particles.clear();
    this.appEl.dataset.dimension = '1';
    this.audio.startAmbient(1);
    flashScreen();
    this.beginPlaying();

    const shootBtn = document.querySelector('.ra-touch-btn--shoot');
    if (shootBtn) shootBtn.hidden = false;
  }

  startGame(heroName, classId, levelOverride = null) {
    this.heroName = heroName;
    this.save.setHeroName(heroName);
    if (classId) this.save.setClass(classId);
    this.score = 0;
    this.levelStartScore = 0;
    this.gameTime = 0;
    this._quizPool = [];
    this._syncAbilitiesFromProgress();
    flashScreen();
    const unlockedUpTo = clamp(this.save.data.bestLevel, 1, MAX_LEVELS);
    // Level select (see MainMenu's map): any dimension already unlocked can be
    // replayed directly. Previously a player who finished the game was stuck
    // on "Continua — Dimensione 8" with no way back to the earlier worlds.
    const start = levelOverride ? clamp(levelOverride, 1, unlockedUpTo) : unlockedUpTo;
    track('game_start', { level: start, class: classId || 'none' });
    this.loadLevel(start, { showIntro: true, resetCheckpoint: true });
  }

  /** Safety net: if bestLevel implies an ability should already be unlocked, make sure it is. */
  _syncAbilitiesFromProgress() {
    const best = this.save.data.bestLevel;
    if (best >= 2) this.save.unlockAbility('doubleJump');
    if (best >= 3) this.save.unlockAbility('dash');
    if (best >= 4) this.save.unlockAbility('pound');
    this.player.abilities = { ...this.save.data.abilities };
    this._applyClassBonuses();
  }

  /** The class chosen at game start grants a permanent, thematic head start.
   * Re-applied on every loadLevel too, since that resets player.abilities
   * from the raw save data first. */
  _applyClassBonuses() {
    // The plasma blade and the wall jump are base moves, not class perks.
    this.player.abilities.melee = true;
    this.player.abilities.wallJump = true;
    const cls = this.save.data.chosenClass;
    if (cls === 'acrobata') {
      this.player.abilities.doubleJump = true;
      this.player.abilities.dash = true;
    } else if (cls === 'tiratore') {
      this.player.abilities.ranged = true;
    }
    this.player.maxEnergy = (cls === 'guardiano' ? 4 : 3) + Math.max(0, Math.min(2, Number(this.save.data.settings.extraEnergy) || 0));
  }

  _fadeCanvasIn() {
    const canvas = this.renderer.canvas;
    if (GFX.reduceMotion) { canvas.style.opacity = '1'; return; }
    canvas.style.transition = 'none';
    canvas.style.opacity = '0';
    requestAnimationFrame(() => {
      canvas.style.transition = 'opacity 0.4s ease';
      canvas.style.opacity = '1';
    });
  }

  /** Snaps the camera to a freshly-spawned player without the smooth follow
   * sliding in from wherever it was. */
  _resetCameraTo(x, y) {
    const { viewW, viewH } = this.renderer;
    const b = this._framingBounds();
    const [minX, maxX] = Camera.xRange(b, viewW);
    const camX = clamp(x + this.player.w / 2 - viewW / 2, minX, maxX);
    const contentH = b.bottom - b.top;
    const camY = contentH <= viewH
      ? (b.top + b.bottom) / 2 - viewH / 2
      : clamp(y + this.player.h / 2 - viewH * 0.5, b.top, b.bottom - viewH);
    this.camera.reset(camX, camY);
  }

  loadLevel(index, { showIntro, resetCheckpoint = true, enterArena = false }) {
    this._fadeCanvasIn();

    this.currentLevelIndex = index;
    this.level = new LevelRuntime(index);
    // bake this dimension's art now, not on the first frame of play
    this.painter.skin = this.save.equippedSkin;
    this.painter.prepare(this.level.data.key);
    this.painter.prebake(this.level, this.level.data.key, index === MAX_LEVELS ? 'arena' : this.level.data.key);
    for (const t of this.level.tokens) t.owned = this.save.hasToken(index, t.id);
    this.player.abilities = { ...this.save.data.abilities };
    this._applyClassBonuses();
    if (resetCheckpoint) {
      this.respawnPoint = { x: this.level.data.spawn.x, y: this.level.data.spawn.y };
      this.collectedCrystalIndices = new Set();
      this.hasCheckpoint = false;
    } else {
      for (const idx of this.collectedCrystalIndices) {
        const c = this.level.collectibles[idx];
        if (c) c.collected = true;
      }
    }
    // Only a fresh entry moves the "start of level" score mark: a Game Over
    // retry keeps it, so retrying twice can never count the same points twice.
    if (resetCheckpoint) {
      this.levelStartScore = this.score;
      this.leaderboard?.startRun(index);
      // anonymous numbers for the "report a problem" form (ui/Feedback.js)
      this._runStats = { hits: 0, falls: 0, deaths: 0, gameOvers: 0, deathsAt: [] };
      // with an assist on, this run's time stays out of the leaderboard
      this._runAssisted = this.assistsOn;
    }
    this.levelTime = 0;
    const spawn = this.respawnPoint || this.level.data.spawn;
    this.player.spawn(spawn.x, spawn.y);
    this._resetCameraTo(spawn.x, spawn.y);
    this.particles.clear();
    this.appEl.dataset.dimension = String(index);
    this.audio.startAmbient(index);
    if (enterArena && this.level.data.bossArena) this._enterArena();

    if (showIntro) this.showStory(index, 'intro');
    else this.beginPlaying();
  }

  showStory(level, type) {
    this.state = 'story';
    this._clearOverlay();
    const story = getStory(level, type);
    const key = `${type}${level}`;
    const seen = !!this.save.data.seenStory?.[key];
    this.save.markStorySeen(key);
    const results = type === 'outro' ? this._lastResults : null;
    mount(StoryOverlay({
      story,
      instant: seen,
      results,
      keyboard: this.input.lastInputKeyboard,
      onContinue: () => {
        this.audio.play('button');
        if (type === 'intro') this.beginPlaying();
        else this._processAfterOutro();
      }
    }));
  }

  _processAfterOutro() {
    const level = this.currentLevelIndex;
    const unlockKey = LEVELS[level - 1]?.unlocksAfterClear;
    if (unlockKey && this.save.unlockAbility(unlockKey)) {
      this.pendingAbilityToast = `${ABILITY_ICON[unlockKey] || '✨'} ${t(`ability.${unlockKey}`, { jump: this._keyName('jump'), dash: this._keyName('dash'), down: this._keyName('down') })}`;
    }

    const proceed = () => {
      if (REWARD_LEVELS.has(level)) {
        this.showReward(level);
      } else if (level < MAX_LEVELS) {
        this.loadLevel(level + 1, { showIntro: true, resetCheckpoint: true });
      } else {
        this.showGameComplete();
      }
    };

    if (level < MAX_LEVELS) this.showQuiz(proceed);
    else proceed();
  }

  showQuiz(onDone) {
    this.state = 'quiz';
    this._clearOverlay();
    const question = this._pickQuizQuestion();
    const bonusPoints = 250;
    const malusPoints = 100;
    mount(QuizOverlay({
      question,
      bonusPoints,
      malusPoints,
      keyboard: this.input.lastInputKeyboard,
      onAnswer: (isCorrect) => {
        if (isCorrect) {
          this.score += bonusPoints;
          this.audio.play('quizCorrect');
        } else {
          // Never below 0, and score never gates a discount code — this can
          // only ever cost bragging rights, never a conversion.
          this.score = Math.max(0, this.score - malusPoints);
          this.audio.play('quizWrong');
        }
      },
      onContinue: () => {
        this.audio.play('button');
        onDone();
      }
    }));
  }

  _pickQuizQuestion() {
    if (this._quizPool.length === 0) this._quizPool = shuffledQuizPool();
    return withShuffledAnswers(localizeQuestion(this._quizPool.pop()));
  }

  beginPlaying() {
    this.state = 'playing';
    this._clearOverlay();
    this.hitStop = 0;
    // A button left focused by the previous screen would otherwise swallow
    // SPACE (it belongs to the button now, see InputManager).
    document.activeElement?.blur?.();
    this.hud = new HUD({ maxEnergy: this.player.maxEnergy, onPause: () => this.pause(), showFullscreen: this.touchMode });
    const lvlName = this.currentLevelIndex === 0 ? t('tutorial.name') : levelName(LEVELS[this.currentLevelIndex - 1]);
    this.renderer.canvas.setAttribute('aria-label', t('meta.canvasPlay', { name: lvlName }));
    this._announce(t('announce.levelStart', { name: lvlName, crystals: this.level?.totalCrystals ?? 0 }));
    mount(this.hud.node);
    // The boss bar appears when the fight actually starts (the arena, or the
    // miniboss waking up), not from the first second of the level.
    if (this.level?.boss && (this.level.inBossArena || this.level.boss.awake)) this._mountBossBar();
    this._mountControls();
    if (this.pendingAbilityToast) {
      showToast(this.pendingAbilityToast, 4200);
      this.pendingAbilityToast = null;
    }
    this._checkOrientation();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.play('button');
    mount(PauseMenu({
      onResume: () => this.resume(),
      onHowTo: () => { this.audio.play('button'); this.showTutorial(); },
      onRestart: () => {
        this._removePauseOverlay();
        // The tutorial never flows through loadLevel() (see startTutorial).
        if (this.currentLevelIndex === 0) this.startTutorial();
        else {
          this.score = this.levelStartScore;
          this.loadLevel(this.currentLevelIndex, { showIntro: false, resetCheckpoint: true });
        }
      },
      onHome: () => this.showMainMenu(),
      onSettings: () => this._openSettings(),
      keyboard: this.input.lastInputKeyboard
    }));
  }

  _removePauseOverlay() {
    document.querySelectorAll('.ra-screen').forEach((n) => n.remove());
  }

  /** Something worth hearing for screen readers (not shown on screen). */
  _announce(text) {
    const node = typeof document !== 'undefined' ? document.getElementById('ui-announcer') : null;
    if (!node) return;
    node.textContent = '';
    setTimeout(() => { node.textContent = text; }, 60);
  }

  /** The main key of an action, as the player reads it. */
  _keyName(action) {
    return keyLabel(this.input.keysFor(action)[0]);
  }

  resume() {
    this.state = 'playing';
    this._removePauseOverlay();
    this.input.clearEdges();
    document.activeElement?.blur?.();
    this.audio.play('button');
  }

  /** Called the instant a reward level is cleared — before the outro story
   * and the quiz, so closing the tab during either can no longer lose the
   * reward: it is saved as pending right away and the code is requested in
   * the background. */
  _prepareReward(level) {
    const tier = getRewardTier(level);
    if (this.save.getRewardCode(tier)) {
      this._rewardIsNew[tier] = false;
      return;
    }
    this._rewardIsNew[tier] = true;
    this.save.setPendingReward(tier, level);
    this._claimReward(tier);
  }

  /** Asks the server for the tier's code (once at a time). Resolves to the
   * code, or null if the server can't be reached — the reward then stays
   * pending and is retried from the menu. */
  _claimReward(tier) {
    const existing = this.save.getRewardCode(tier);
    if (existing) return Promise.resolve(existing);
    if (this._claims[tier]) return this._claims[tier];
    const claim = requestRewardCode(tier)
      .then((code) => {
        this.save.setRewardCode(tier, code);
        track('reward_issued', { tier });
        return code;
      })
      .catch(() => {
        track('reward_pending', { tier });
        return null;
      })
      .finally(() => { delete this._claims[tier]; });
    this._claims[tier] = claim;
    return claim;
  }

  showReward(level) {
    this.state = 'reward';
    this._clearOverlay();
    const { discount, minimum } = getRewardInfo(level);
    const tier = getRewardTier(level);

    // One player, one code per tier — for good. Replaying a reward level
    // re-shows the code already issued instead of asking for a new one,
    // because codes are redeemed by email and reconciled by hand.
    const code = this.save.getRewardCode(tier);
    const isNew = this._rewardIsNew[tier] ?? !code;
    delete this._rewardIsNew[tier];
    if (!code) this.save.setPendingReward(tier, level);

    this.audio.play('reward');
    const resolve = () => {
      modal.setLoading();
      this._claimReward(tier).then((c) => {
        if (!modal.node.isConnected) return;
        if (c) modal.setCode(c);
        else modal.setError();
      });
    };
    const modal = RewardModal({
      level, maxLevel: MAX_LEVELS, code, discount, minimum, score: this.score,
      heroName: this.heroName, isNew, keyboard: this.input.lastInputKeyboard,
      onTrack: (name) => track(name, { tier }),
      onRetry: resolve,
      onContinue: () => {
        this.audio.play('button');
        if (level < MAX_LEVELS) this.loadLevel(level + 1, { showIntro: true, resetCheckpoint: true });
        else this.showGameComplete();
      }
    });
    mount(modal.node);
    if (!code) resolve();
  }

  showGameComplete() {
    this.state = 'complete';
    this.save.markGameCompleted();
    this.save.recordLevelResult(MAX_LEVELS, this.score, true);
    track('game_complete', { score: this.score });
    this._clearOverlay();
    this.audio.play('goal');
    mount(GameCompleteModal({
      heroName: this.heroName, gameTime: this.gameTime, score: this.score,
      energy: this.player.energy, maxEnergy: this.player.maxEnergy,
      stars: this.save.totalStars(), maxStars: MAX_LEVELS * 3, tokens: this.save.tokensEarned(),
      keyboard: this.input.lastInputKeyboard,
      onShare: () => this._share({ complete: true, gameTime: this.gameTime / 1000, stars: this.save.totalStars(), maxStars: MAX_LEVELS * 3 }),
      onHome: () => this.showMainMenu()
    }));
  }

  triggerGameOver() {
    this.state = 'gameover';
    if (this._runStats) this._runStats.gameOvers++;
    this.save.recordLevelResult(this.currentLevelIndex, this.score, false);
    this.audio.stopAmbient();
    this.audio.play('gameover');
    this._clearOverlay();
    const finalScore = this.score;
    const inArena = !!this._retryInArena;
    this._retryInArena = false;
    if (this._runStats) this._lastRunStats = { ...this._runStats, level: this.currentLevelIndex, time: this.levelTime };
    mount(GameOverModal({
      level: this.currentLevelIndex, maxLevel: MAX_LEVELS, score: finalScore, gameTime: this.gameTime,
      bestLevel: this.save.data.bestLevel, inArena, keyboard: this.input.lastInputKeyboard,
      onRetry: () => {
        // Back to the score at the start of the level, plus the crystals the
        // retry lets the player keep (they stay collected, so their points
        // must stay too). Dying repeatedly can never inflate the score.
        this.score = this.levelStartScore + 50 * this.collectedCrystalIndices.size;
        this.loadLevel(this.currentLevelIndex, { showIntro: false, resetCheckpoint: false, enterArena: inArena });
      },
      onHome: () => this.showMainMenu()
    }));
  }

  levelComplete() {
    this.state = 'level-complete';
    const level = this.currentLevelIndex;
    const bonus = 1000 + this.player.energy * 300;
    this.score += bonus;
    const time = this.levelTime;
    const par = this.level.data.par || 90;
    // the three stars: the exit, every crystal, the time to beat
    const stars = [true, this.level.allCollected, time <= par];
    const { newBestTime, newStars } = this.save.recordLevelResult(level, this.score, true, time, stars);
    this.audio.stopBossPulse();
    track('level_complete', { level, seconds: Math.round(time), stars: stars.filter(Boolean).length });
    if (REWARD_LEVELS.has(level)) this._prepareReward(level);
    this.audio.play('goal');
    this.camera.shake(4, 0.3);
    const tokens = this.level.tokens.map((t) => (t.collected && !t.owned ? 'found' : t.owned || this.save.hasToken(level, t.id) ? 'owned' : 'missing'));
    const newTokens = this.level.tokens.filter((t) => t.collected && !t.owned).length + (this._bossTokenNew ? 1 : 0);
    this._bossTokenNew = false;
    this._results = {
      level, time, par, stars, newStars, newRecord: newBestTime, newTokens, tokens,
      bestStars: this.save.getStars(level), bestTime: this.save.data.levelStats[level]?.bestTime ?? null,
      crystals: this.level.collectedCrystals, totalCrystals: this.level.totalCrystals, score: this.score
    };
    this._lastResults = null;
    this._lastRunStats = { ...this._runStats, level, time };
    // a beat on the goal before the results slide in
    setTimeout(() => { if (this.state === 'level-complete') this.showResults(); }, GFX.reduceMotion ? 0 : 650);
  }

  /** The results screen (stars, time, crystals, tokens, weekly rank). */
  showResults() {
    const r = this._results;
    if (!r) { this.showStory(this.currentLevelIndex, 'outro'); return; }
    this.state = 'results';
    this._clearOverlay();
    const level = r.level;
    this._lastRank = null;
    const modal = LevelResults({
      levelName: levelName(LEVELS[level - 1]), ...r,
      keyboard: this.input.lastInputKeyboard,
      onShare: () => this._share(r),
      onContinue: () => {
        this.audio.play('button');
        this.showStory(level, 'outro');
      }
    });
    mount(modal.node);
    r.newStars.forEach((isNew, i) => {
      if (isNew) setTimeout(() => { if (modal.node.isConnected) this.audio.play('star'); }, 300 + i * 280);
    });
    this._submitScore(level, r.time, modal);
  }

  /** A week finished first in a dimension (the server's hall of fame) makes
   * the "Campione" skin available in the wardrobe: said once, with a toast. */
  _checkChampion(hall) {
    const fresh = this.save.addChampionWeeks(hall?.mine);
    if (fresh && !this.save.data.skins.owned.includes('campione')) showToast(`👑 ${t('toast.champion')}`, 6000);
  }

  /** Weekly leaderboard: asks once for consent, then sends the time. */
  _submitScore(level, time, modal) {
    if (!this.leaderboard?.available) return;
    if (this._runAssisted) { modal.setRank(t('results.assistNoBoard'), 'muted'); return; }
    const lb = this.save.data.leaderboard;
    const send = () => {
      modal.setRank(t('results.sending'), 'muted');
      this.leaderboard.submit(level, time, this.heroName).then((res) => {
        if (!modal.node.isConnected) return;
        if (!res) modal.setRank(t('results.boardDown'), 'muted');
        else {
          this._lastRank = res.rank;
          modal.setRank(`${t('results.rank', { rank: ordinal(res.rank), total: res.total })}${res.improved ? ` · ${t('results.personalBest')}` : ''}`);
        }
      });
    };
    if (lb.optIn === true) send();
    else if (lb.optIn === null) {
      modal.askOptIn(this.heroName || t('common.explorer'), (yes) => {
        this.save.setLeaderboard({ optIn: yes });
        if (yes) send();
        else modal.setRank(t('results.optInLater'), 'muted');
      });
    }
  }

  /** The shareable picture of a result (render/shareCard.js, loaded on
   * demand: most players never press the button). */
  async _share(r) {
    this.audio.play('button');
    try {
      const { ShareModal } = await import('../ui/Share.js');
      const lvl = r.complete ? null : LEVELS[r.level - 1];
      ShareModal({
        painter: this.painter,
        skin: this.save.equippedSkin,
        heroName: this.heroName,
        level: lvl,
        result: r,
        rank: this._lastRank,
        keyboard: this.input.lastInputKeyboard
      });
    } catch (err) {
      console.error(err);
      showToast(t('share.failed'));
    }
  }

  // ----------------------------------------------------------------- update

  update(dt) {
    this.elapsed += dt;
    this.input.pollGamepads();
    this._syncInputMode();
    if (this.input.consumeGamepadConnected()) {
      showToast(`🎮 ${t('toast.gamepad')}`, 4200);
    }
    if (this.state !== 'playing' && this.state !== 'portal') padStep(this.input);
    if (this.state === 'title' && !GFX.reduceMotion) {
      const i = Math.floor((this.elapsed - (this._titleStart || 0)) / TITLE_CYCLE) % LEVELS.length;
      if (LEVELS[i].key !== this.menuKey) { this.menuKey = LEVELS[i].key; this.appEl.dataset.dimension = String(LEVELS[i].id); }
    }
    // assist: the whole simulation runs slower (timers included)
    if (this.state === 'playing' || this.state === 'portal') dt *= Math.min(1, Math.max(0.5, Number(this.save.data.settings.gameSpeed) || 1));

    if (this.state === 'playing') {
      this._snapshot();
      if (this.hitStop > 0) {
        this.hitStop -= dt;
        this.camera.update(dt);
        return;
      }
      this.gameTime += dt * 1000;
      this.levelTime += dt;
      this._updateGameplay(dt);
    } else if (this.state === 'portal') {
      this._updatePortal(dt);
    } else if (this.state === 'paused') {
      // ESC/P now toggles the pause menu instead of only opening it.
      if (this.input.consumePausePressed()) { this.resume(); return; }
    }

    this.camera.update(dt);
  }

  /** Remembers where every moving thing was at the start of this step, so
   * render() can draw it part-way to its current position (see GameLoop). */
  _snapshot() {
    const snap = (o) => { if (o) { o._px = o.x; o._py = o.y; } };
    snap(this.player);
    snap(this.camera);
    const level = this.level;
    if (!level) return;
    for (const p of level.platforms) if (p.moving) snap(p);
    for (const e of level.enemies) snap(e);
    snap(level.boss);
    for (const p of level.projectiles) snap(p);
  }

  /** Temporarily moves every snapshotted object to its interpolated position
   * and returns a function that puts everything back. */
  _applyInterpolation(alpha) {
    const moved = [];
    const lerpObj = (o) => {
      if (!o || o._px === undefined) return;
      moved.push(o, o.x, o.y);
      o.x = o._px + (o.x - o._px) * alpha;
      o.y = o._py + (o.y - o._py) * alpha;
    };
    lerpObj(this.player);
    lerpObj(this.camera);
    const level = this.level;
    for (const p of level.platforms) if (p.moving) lerpObj(p);
    for (const e of level.enemies) lerpObj(e);
    lerpObj(level.boss);
    for (const p of level.projectiles) lerpObj(p);
    return () => {
      for (let i = 0; i < moved.length; i += 3) {
        moved[i].x = moved[i + 1];
        moved[i].y = moved[i + 2];
      }
    };
  }

  _hitStopFor(seconds) {
    this.hitStop = Math.max(this.hitStop, seconds);
  }

  _popup(x, y, text, color = '#ffffff') {
    this.particles.emit('text', x, y, { text, color });
  }

  /** One-time black-hole set-piece: freezes normal play, pulls the player in
   * visually, then drops them into the boss arena at a fixed entry point. */
  _startBossPortal() {
    const arena = this.level.data.bossArena;
    if (!arena || this.level.bossPortalTriggered) return;
    this.level.bossPortalTriggered = true;
    this.state = 'portal';
    this.portal = { t: 0, duration: 1.6, teleported: false, arena };
    this.player.vx = 0;
    this.player.vy = 0;
    this.audio.play('warp');
    this.camera.shake(3, 0.3);
  }

  /** Moves the player into the sealed boss arena of the current level: used
   * by the black-hole set-piece and, directly, by "Riprova lo scontro". */
  _enterArena() {
    const arena = this.level.data.bossArena;
    const { player } = this;
    this.level.bossPortalTriggered = true;
    this.level.inBossArena = true;
    player.resetPosition(arena.entryX, arena.entryY);
    player.invulnerable = true;
    player.invulnTime = 1.4;
    this.respawnPoint = { x: arena.entryX, y: arena.entryY };
    // Projectiles still in flight belong to the room we just left.
    this.level.projectiles.length = 0;
    this._resetCameraTo(arena.entryX, arena.entryY);
    // A one-fight power-up for the final showdown — never persisted.
    player.abilities.ranged = true;
    const shootBtn = document.querySelector('.ra-touch-btn--shoot');
    if (shootBtn) shootBtn.hidden = false;
  }

  _mountBossBar() {
    if (this.bossBar || !this.level?.boss) return;
    this.bossBar = new BossBar();
    mount(this.bossBar.node);
  }

  _updatePortal(dt) {
    const p = this.portal;
    if (!p) { this.state = 'playing'; return; }
    p.t += dt;
    const { player, particles } = this;
    const cx = player.x + player.w / 2, cy = player.y + player.h / 2;

    if (!p.teleported && Math.random() < 0.85 * dt * 60) {
      const a = Math.random() * Math.PI * 2;
      const r = 55 + Math.random() * 95;
      particles.emit('vortexIn', cx + Math.cos(a) * r, cy + Math.sin(a) * r, {
        targetX: cx, targetY: cy,
        color: Math.random() < 0.55 ? 'rgba(139,92,246,0.85)' : 'rgba(255,59,59,0.7)'
      });
    }
    particles.update(dt);

    if (!p.teleported && p.t > p.duration * 0.55) {
      p.teleported = true;
      this._enterArena();
      this.audio.play('warpArrive');
      particles.clear();
      particles.emit('vortexIn', player.x + player.w / 2, player.y + player.h / 2 - 60, {
        targetX: player.x + player.w / 2, targetY: player.y + player.h / 2
      });
      this._mountBossBar();
    }

    if (p.t >= p.duration) {
      this.portal = null;
      this.state = 'playing';
      const boss = this.level.boss;
      const name = boss?.kind ? t(`boss.${boss.kind}`) : boss?.name || '';
      showToast(`⚔️ ${t('toast.arena', { name, key: this._keyName('shoot') })}`, 5200);
    }
  }

  _updateGameplay(dt) {
    const { input, player, level, particles } = this;

    if (input.consumePausePressed()) { this.pause(); return; }
    if (input.consumeJumpPressed()) player.requestJump();
    if (input.consumeDashPressed()) { player.requestDash(); }
    if (input.consumeShootPressed()) player.requestShoot();
    if (input.consumeAttackPressed()) player.requestAttack();
    if (input.consumeDownPressed()) player.requestPound();
    if (!input.state.jump) player.releaseJump();

    const wasOnGround = player.onGround;
    const energyBefore = player.energy;
    level.applyForces(player);
    // the Wind Lord's gust blows across its arena (phase 3+)
    if (level.inBossArena && level.boss?.gust && !level.boss.defeated) {
      player.pushX += level.boss.gust;
      if (Math.random() < 0.5 * GFX.particles * dt * 60) {
        const g = level.boss.gust;
        particles.emit('wind', this.camera.x + (g > 0 ? 0 : this.renderer.viewW), this.camera.y + Math.random() * this.renderer.viewH, { vx: Math.sign(g) * 520, vy: 0, color: 'rgba(200,255,230,0.45)' });
      }
    }
    player.update(dt, input.state, level);
    // Invisible walls at both ends of the level: the camera never scrolls
    // past them, so the player used to be able to walk off-screen to the
    // left of the spawn (or past the exit) and drop into the void unseen.
    const { left, worldW, top } = level.viewBounds;
    if (player.x < left) { player.x = left; if (player.vx < 0) player.vx = 0; }
    else if (player.x + player.w > worldW) { player.x = worldW - player.w; if (player.vx > 0) player.vx = 0; }
    // an invisible ceiling a little above the room: walls meant to be walls
    // cannot be climbed over by wall-jumping into the sky
    if (player.y < top - CEILING) { player.y = top - CEILING; if (player.vy < 0) player.vy = 0; }

    if (player.jumpedThisFrame) { this.audio.play('jump'); particles.emit('jump', player.x + player.w / 2, player.y + player.h); }
    if (player.doubleJumpedThisFrame) { this.audio.play('doubleJump'); particles.emit('sparkle', player.x + player.w / 2, player.y + player.h / 2, { color: 'rgba(180,220,255,0.9)' }); }
    if (player.dashJustStarted) { this.audio.play('dash'); particles.emit('dust', player.x + player.w / 2, player.y + player.h / 2, { dir: player.facing }); }
    if (player.landedThisFrame && !wasOnGround) { this.audio.play('land'); particles.emit('dust', player.x + player.w / 2, player.y + player.h, { dir: 1 }); }
    if (player.justFired) {
      const muzzleX = player.x + player.w / 2 + player.facing * player.w * 0.6;
      const muzzleY = player.y + player.h * 0.4;
      level.addProjectile(new Projectile({
        x: muzzleX, y: muzzleY, vx: player.facing * 520, vy: 0,
        color: '#c58bff', w: 12, h: 12, owner: 'player'
      }));
      particles.emit('sparkle', muzzleX, muzzleY, { color: 'rgba(197,139,255,0.9)' });
      this.audio.play('playerShoot');
    }
    if (player.attackJustStarted) {
      const swingX = player.x + player.w / 2 + player.facing * player.w * 0.7;
      const swingY = player.y + player.h * 0.45;
      particles.emit('slash', swingX, swingY, { dir: player.facing });
      this.audio.play('melee');
    }
    if (player.wallJumpedThisFrame) {
      this.audio.play('wallJump');
      const wx = player.lastWallDir > 0 ? player.x + player.w : player.x;
      particles.emit('dust', wx, player.y + player.h * 0.6, { dir: -player.lastWallDir });
    }
    if (player.wallSliding && Math.random() < 0.35 * dt * 60) {
      const wx = player.wallDir > 0 ? player.x + player.w : player.x;
      particles.emit('dust', wx, player.y + player.h * 0.3, { dir: -player.wallDir });
    }
    if (player.poundStartedThisFrame) {
      this.audio.play('poundStart');
      particles.emit('sparkle', player.x + player.w / 2, player.y + player.h / 2, { color: 'rgba(255,210,63,0.9)' });
    }
    for (const broken of player.poundBroke) this._onBlockBroken(broken);
    if (player.poundLandedThisFrame) this._onPoundLanded();
    const warp = level.checkTeleport(player, dt);
    if (warp) {
      this.audio.play('teleport');
      particles.emit('sparkle', warp.from.x, warp.from.y, { color: 'rgba(193,92,255,0.9)' });
      particles.emit('sparkle', warp.to.x, warp.to.y, { color: 'rgba(193,92,255,0.9)' });
      this.camera.shake(1.5, 0.12);
    }
    if (player.springBouncedThisFrame) {
      this.audio.play('doubleJump');
      particles.emit('sparkle', player.x + player.w / 2, player.y + player.h, { color: 'rgba(255,210,63,0.9)' });
      particles.emit('dust', player.x + player.w / 2, player.y + player.h, { dir: 1 });
      this.camera.shake(2, 0.15);
    }
    if (Math.abs(player.vx) > 40 && player.onGround && Math.random() < 0.25 * dt * 60) {
      particles.emit('dust', player.x + player.w / 2, player.y + player.h);
    }

    const arena = level.data.bossArena;
    if (arena && level.arenaBoss && level.arenaBoss.alive && !level.bossPortalTriggered) {
      if (player.x > arena.triggerX) {
        this._startBossPortal();
        return;
      }
      if (arena.triggerX - player.x < 420 && Math.random() < 0.4 * dt * 60) {
        particles.emit('portal', arena.triggerX, player.y + player.h / 2 + (Math.random() * 80 - 40), {
          color: 'rgba(139,92,246,0.55)'
        });
      }
    }

    const impacts = level.update(dt, player);
    for (const hit of impacts) {
      if (hit.bomb) this._explodeBomb(hit.x, hit.y);
      else particles.emit('hit', hit.x, hit.y, { color: hit.color });
    }
    if (impacts.toggled && this._onScreen(player.x, player.y, 600)) this.audio.play('toggle');
    this._levelEvents();
    this._processEmitters();

    if (level.boss && level.boss.consumeWakeFlag()) {
      this._mountBossBar();
      this.audio.startBossPulse();
      this.audio.setBossIntensity(level.boss.currentPhase);
      if (!level.inBossArena) {
        this.audio.play('bossRoar');
        this.camera.shake(6, 0.35);
        showToast(`⚔️ ${t('toast.bossWakes', { name: level.boss.kind ? t(`boss.${level.boss.kind}`) : level.boss.name })}`, 2400);
      }
    }

    const boss = level.boss;
    if (boss?.consumeCrashFlag) {
      const crash = boss.consumeCrashFlag();
      if (crash) {
        this.camera.shake(7, 0.3);
        this.audio.play('crusher');
        particles.emit('dust', crash.x, crash.y, { dir: 1 });
        particles.emit('dust', crash.x, crash.y, { dir: -1 });
        particles.emit('shockwave', crash.x, crash.y, { color: 'rgba(157,255,207,0.8)' });
      }
    }
    if (boss?.spawn?.length) {
      for (const sp of boss.spawn) {
        if (level.enemies.filter((e) => e.alive && e.minion).length >= 2) break;
        const e = new Enemy({ x: sp.x, y: sp.y, w: 26, h: 26, type: sp.type, range: sp.range, speed: sp.speed });
        e.minion = true;
        level.enemies.push(e);
        particles.emit('sparkle', sp.x + 13, sp.y + 13, { color: 'rgba(214,92,255,0.9)' });
      }
      boss.spawn.length = 0;
    }

    if (level.boss && level.boss.consumeVulnerableFlag()) {
      const b = level.boss;
      this.audio.play('bossVulnerable');
      particles.emit('sparkle', b.x + b.w / 2, b.y + b.h / 2, { color: 'rgba(125,255,176,0.9)' });
    }

    if (level.inBossArena && level.boss && level.boss.alive && Math.random() < 0.15 * GFX.particles * dt * 60) {
      const bounds = level.viewBounds;
      const arenaFloorY = level.data.bossArena ? level.data.bossArena.entryY + 60 : bounds.bottom - 40;
      particles.emit('ember', this.camera.x + Math.random() * this.renderer.viewW, arenaFloorY, {
        color: 'rgba(255,100,60,0.55)'
      });
    }

    if (!player.isDying) {
      this._resolveCollectibles();
      this._resolveTokens();
      this._resolveCrushers();
      this._resolveEnemies();
      this._resolveBoss();
      this._resolvePlayerProjectiles();
      this._resolveHazards();
      this._resolveProjectiles();
      this._resolveCheckpoints();
      this._resolveGoal();
      if (player.y > level.voidY) this._handleVoidFall();
    } else if (player.dyingTime > 0.65) {
      this.triggerGameOver();
      return;
    }

    this.camera.follow(player, this.renderer.viewW, this.renderer.viewH, this._framingBounds());

    if (this.hud) {
      this.hud.update({
        energy: player.energy, maxEnergy: player.maxEnergy,
        crystals: level.collectedCrystals, total: level.totalCrystals,
        levelName: (this.currentLevelIndex === 0 ? t('tutorial.name') : levelName(level.data)).toUpperCase(), score: this.score,
        time: this.levelTime,
        tokens: level.tokens.map((t) => (t.collected && !t.owned ? 'found' : t.owned ? 'owned' : 'missing'))
      });
    }
    if (this.bossBar && level.boss) {
      this.bossBar.update(level.boss, { canShoot: !!player.abilities.ranged });
    }

    if (this._goalToastCooldown > 0) this._goalToastCooldown -= dt;
    if (this._runStats && player.energy < energyBefore) this._runStats.hits++;

    particles.update(dt);
  }

  /** Spawns projectiles for any enemy/boss that flagged wantsToFire this tick. */
  _processEmitters() {
    const { level, player, particles } = this;
    for (const e of level.enemies) {
      if (e.wantsToDrop) {
        level.addProjectile(new Projectile({
          x: e.x + e.w / 2, y: e.y + e.h, vx: e.dir * 20, vy: 40, gravity: 950,
          color: '#ff8a3c', w: 14, h: 14, bomb: true, life: 4
        }));
        if (this._onScreen(e.x, e.y)) this.audio.play('drop');
      }
      if (e.justHopped && this._onScreen(e.x, e.y, 40)) this.audio.play('hop');
      if (e.justLanded && this._onScreen(e.x, e.y, 40)) particles.emit('dust', e.x + e.w / 2, e.y + e.h, { dir: 1 });
      if (e.type === 'turret' && e.wantsToFire) {
        particles.emit('sparkle', e.x + e.w / 2, e.y + e.h / 2, { color: 'rgba(255,107,53,0.8)' });
        level.addProjectile(new Projectile({
          x: e.x + e.w / 2, y: e.y + e.h / 2, vx: e.fireDir * 190, vy: 0, color: '#ff6b35'
        }));
        this.audio.play('shoot');
      }
    }
    if (level.boss && level.boss.wantsToFire) {
      const b = level.boss;
      const toPlayer = Math.atan2((player.y + player.h / 2) - (b.y + b.h / 2), (player.x + player.w / 2) - (b.x + b.w / 2));
      const count = b.shotSpread;
      const fanSpread = 0.34;
      for (let i = 0; i < count; i++) {
        const offset = count === 1 ? 0 : -fanSpread / 2 + (fanSpread / (count - 1)) * i;
        const a = toPlayer + offset;
        level.addProjectile(new Projectile({
          x: b.x + b.w / 2, y: b.y + b.h / 2,
          vx: Math.cos(a) * 230, vy: Math.sin(a) * 230,
          color: '#ff3b3b', w: 14, h: 14
        }));
      }
      particles.emit('sparkle', b.x + b.w / 2, b.y + b.h / 2, { color: 'rgba(255,59,59,0.9)' });
      this.audio.play('shoot');
    }

    // Patterns the newer bosses describe themselves (feather fans, beams…).
    if (level.boss && level.boss.emit?.length) {
      for (const shot of level.boss.emit) level.addProjectile(new Projectile(shot));
      if (level.boss.emit.some((s) => !s.silent)) this.audio.play('shoot');
      level.boss.emit.length = 0;
    }

    // Phase 4 only: the instant a charge slams into the arena wall, a
    // shockwave punishes standing too close to the impact.
    if (level.boss) {
      const slam = level.boss.consumeSlamFlag();
      if (slam) {
        particles.emit('explosion', slam.x, slam.y, { color: 'rgba(255,140,40,0.9)' });
        this.camera.shake(7, 0.3);
        this.audio.play('hit');
        const dist = Math.hypot((player.x + player.w / 2) - slam.x, (player.y + player.h / 2) - slam.y);
        if (dist < slam.radius) {
          const hurt = player.takeHit(Math.sign(player.x - slam.x) || 1);
          if (hurt) {
            particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2);
            if (player.energy <= 0) this._onPlayerDeath();
          }
        }
      }
    }
  }

  _resolveCollectibles() {
    const { player, level, particles } = this;
    for (let i = 0; i < level.collectibles.length; i++) {
      const c = level.collectibles[i];
      if (c.collected) continue;
      if (aabbIntersect(player.bounds, { x: c.x, y: c.renderY, w: c.w, h: c.h })) {
        c.collected = true;
        this.collectedCrystalIndices.add(i);
        this.score += 50;
        this.audio.play('crystal');
        particles.emit('sparkle', c.x + c.w / 2, c.renderY + c.h / 2, { color: 'rgba(0,255,200,0.9)' });
        this._popup(c.x + c.w / 2, c.renderY - 6, '+50', '#7dffe0');
      }
    }
  }

  _onScreen(x, y, margin = 80) {
    const c = this.camera, R = this.renderer;
    return x > c.x - margin && x < c.x + R.viewW + margin && y > c.y - margin && y < c.y + R.viewH + margin;
  }

  /** Hidden RetroAvia tokens: saved the moment they are picked up, once for
   * good — a token already owned from an earlier run shows as a ghost. */
  _resolveTokens() {
    const { player, level, particles } = this;
    for (const tk of level.tokens) {
      if (tk.collected) continue;
      if (!aabbIntersect(player.bounds, { x: tk.x, y: tk.renderY, w: tk.w, h: tk.h })) continue;
      tk.collected = true;
      const isNew = !tk.owned && this.save.collectToken(this.currentLevelIndex, tk.id);
      this.audio.play('token');
      particles.emit('sparkle', tk.x + tk.w / 2, tk.renderY + tk.h / 2, { color: 'rgba(255,210,63,0.95)' });
      this._popup(tk.x + tk.w / 2, tk.renderY - 8, isNew ? t('popup.token') : t('popup.owned'), '#ffd23f');
      if (isNew) this.score += 200;
    }
  }

  /** A falling crusher hurts whoever is under it and shoves them aside. */
  _resolveCrushers() {
    const { player, level, particles } = this;
    for (const c of level.crushers) {
      if (c.justSlammed && this._onScreen(c.x + c.w / 2, c.y + c.h, 200)) {
        this.audio.play('crusher');
        this.camera.shake(4, 0.2);
        particles.emit('dust', c.x + c.w / 2, c.y + c.h, { dir: 1 });
        particles.emit('dust', c.x + c.w / 2, c.y + c.h, { dir: -1 });
      }
      const zone = c.crushZone;
      if (!zone || !aabbIntersect(player.hurtBounds, zone)) continue;
      const dir = player.x + player.w / 2 < c.x + c.w / 2 ? -1 : 1;
      const hurt = player.takeHit(dir);
      player.x = dir < 0 ? c.x - player.w - 1 : c.x + c.w + 1;
      if (hurt) {
        this.audio.play('hit');
        particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2);
        this.camera.shake(5, 0.25);
        if (player.energy <= 0) this._onPlayerDeath();
      }
    }
  }

  /** Sounds and sparks for timed hazards switching on, when on screen. */
  _levelEvents() {
    for (const h of this.level.hazards) {
      if (!h.justActivated) continue;
      const cx = h.type === 'lightning' ? h.strikeX : h.x + h.w / 2;
      if (!this._onScreen(cx, h.y + h.h / 2, 120)) continue;
      if (h.type === 'geyser') this.audio.play('geyser');
      else if (h.type === 'lightning') {
        this.audio.play('thunder');
        this.camera.shake(3, 0.2);
        this.particles.emit('hit', cx, h.y + h.h - 4, { color: 'rgba(255,240,200,0.9)' });
      }
    }
  }

  _onBlockBroken(p) {
    this.audio.play('break');
    this.camera.shake(3, 0.18);
    for (let i = 0; i < 3; i++) {
      this.particles.emit('explosion', p.x + (p.w * (i + 0.5)) / 3, p.y + p.h / 2, { color: 'rgba(200,170,120,0.85)' });
    }
    this.score += 20;
  }

  /** The ground pound's landing: a shockwave that flattens ground enemies
   * close by — the one attack the armoured crawler's shield cannot stop. */
  _onPoundLanded() {
    const { player, level, particles } = this;
    const cx = player.x + player.w / 2, fy = player.y + player.h;
    this.audio.play('poundLand');
    this.camera.shake(5, 0.22);
    this._hitStopFor(0.04);
    particles.emit('dust', cx, fy, { dir: 1 });
    particles.emit('dust', cx, fy, { dir: -1 });
    particles.emit('shockwave', cx, fy, { color: 'rgba(255,210,63,0.8)' });
    for (const e of level.enemies) {
      if (!e.alive || e.type === 'flyer' || e.type === 'bomber') continue;
      const ex = e.x + e.w / 2, ey = e.y + e.h;
      if (Math.abs(ex - cx) > 90 || Math.abs(ey - fy) > 24) continue;
      e.kill();
      this.score += 120;
      particles.emit('explosion', ex, e.y + e.h / 2, { color: 'rgba(255,210,63,0.85)' });
      this._popup(ex, e.y - 8, '+120', '#ffd23f');
    }
  }

  /** A bomber's bomb hitting the ground: a small blast. */
  _explodeBomb(x, y) {
    const { player, particles } = this;
    particles.emit('explosion', x, y, { color: 'rgba(255,140,40,0.9)' });
    if (this._onScreen(x, y, 60)) { this.audio.play('bomb'); this.camera.shake(3, 0.18); }
    const d = Math.hypot(player.x + player.w / 2 - x, player.y + player.h / 2 - y);
    if (d < 46) {
      const hurt = player.takeHit(Math.sign(player.x + player.w / 2 - x) || 1);
      if (hurt) {
        this.audio.play('hit');
        particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2);
        if (player.energy <= 0) this._onPlayerDeath();
      }
    }
  }

  _resolveEnemies() {
    const { player, level, particles } = this;
    for (const e of level.enemies) {
      if (!e.alive) continue;

      if (player.isAttacking && aabbIntersect(player.meleeBounds, e.hurtBounds)) {
        if (e.shieldBlocks(player.x + player.w / 2)) {
          if (e.blockFlash <= 0) {
            e.blockFlash = 0.25;
            this.audio.play('clang');
            particles.emit('sparkle', e.x + e.w / 2 + e.dir * e.w * 0.5, e.y + e.h / 2, { color: 'rgba(230,230,255,0.9)' });
            player.vx = -Math.sign(e.x + e.w / 2 - (player.x + player.w / 2)) * 240;
            this._hitStopFor(0.03);
          }
          continue;
        }
        e.kill();
        this.score += 100;
        this.audio.play('hit');
        particles.emit('explosion', e.x + e.w / 2, e.y + e.h / 2, { color: 'rgba(120,220,255,0.85)' });
        this._popup(e.x + e.w / 2, e.y - 8, '+100');
        this.camera.shake(2, 0.15);
        this._hitStopFor(0.05);
        continue;
      }

      if (!aabbIntersect(player.bounds, e.bounds)) continue;

      const stomping = player.vy > 40 && player.y + player.h - e.y < e.h * 0.6;
      if (stomping) {
        e.kill();
        player.vy = -420;
        player.vx *= 0.18;
        player.squash = -0.42;
        this.score += 100;
        this.audio.play('hit');
        particles.emit('explosion', e.x + e.w / 2, e.y + e.h / 2, { color: 'rgba(255,107,53,0.85)' });
        this._popup(e.x + e.w / 2, e.y - 8, '+100');
        this.camera.shake(2.5, 0.2);
        this._hitStopFor(0.045);
      } else if (aabbIntersect(player.hurtBounds, e.hurtBounds)) {
        const hurt = player.takeHit(Math.sign(player.x - e.x) || 1);
        if (hurt) {
          this.audio.play('hit');
          particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2);
          this.camera.shake(4, 0.25);
          this._hitStopFor(0.07);
          if (player.energy <= 0) this._onPlayerDeath();
        }
      }
    }
  }

  _resolveBoss() {
    const { player, level, particles } = this;
    const boss = level.boss;
    if (!boss || !boss.alive || boss.intangible) return;

    if (player.isAttacking && boss.vulnerable && aabbIntersect(player.meleeBounds, boss.hurtBounds)) {
      const dealt = boss.takeDamage();
      if (dealt) {
        this.score += 150;
        this._onBossDamaged(boss);
        return;
      }
    }

    if (!aabbIntersect(player.bounds, boss.bounds)) return;

    const stomping = player.vy > 40 && player.y + player.h - boss.y < boss.h * 0.55;
    if (stomping && boss.vulnerable) {
      const dealt = boss.takeDamage();
      if (dealt) {
        player.vy = -460;
        const pushDir = Math.sign((player.x + player.w / 2) - (boss.x + boss.w / 2)) || (player.facing || 1);
        player.vx = pushDir * 260;
        player.squash = -0.48;
        player.invulnerable = true;
        player.invulnTime = Math.max(player.invulnTime, 0.5);
        this.score += 150;
        this._onBossDamaged(boss);
      }
    } else if ((!stomping || !boss.vulnerable) && aabbIntersect(player.hurtBounds, boss.hurtBounds)) {
      const hurt = player.takeHit(Math.sign(player.x - boss.x) || 1);
      if (hurt) {
        this.audio.play('hit');
        particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2);
        this.camera.shake(5, 0.3);
        if (player.energy <= 0) this._onPlayerDeath();
      }
    }
  }

  /** The player's ranged shot: one-shots a regular enemy on contact, and
   * against the boss only lands during the same `vulnerable` window a stomp
   * needs — a real alternative to the stomp, not a way to skip the fight. */
  _resolvePlayerProjectiles() {
    const { level, particles } = this;
    const boss = level.boss;
    for (const p of level.projectiles) {
      if (p.dead || p.owner !== 'player') continue;

      let hit = false;
      for (const e of level.enemies) {
        if (!e.alive) continue;
        if (!aabbIntersect(p.hurtBounds, e.hurtBounds)) continue;
        if (e.shieldBlocks(p.x - p.vx)) {
          e.blockFlash = 0.25;
          this.audio.play('clang');
          particles.emit('sparkle', p.x, p.y, { color: 'rgba(230,230,255,0.9)' });
          hit = true;
          break;
        }
        e.kill();
        this.score += 80;
        this.audio.play('hit');
        particles.emit('explosion', e.x + e.w / 2, e.y + e.h / 2, { color: 'rgba(197,139,255,0.85)' });
        this._popup(e.x + e.w / 2, e.y - 8, '+80');
        hit = true;
        break;
      }

      if (!hit && boss && boss.alive && !boss.intangible && aabbIntersect(p.hurtBounds, boss.hurtBounds)) {
        const dealt = boss.takeRangedDamage();
        if (dealt) {
          this.score += 60;
          particles.emit('sparkle', p.x, p.y, { color: 'rgba(197,139,255,0.9)' });
          this._popup(boss.x + boss.w / 2, boss.y - 10, '+60', '#e2c6ff');
          this._onBossDamaged(boss, { small: true });
        }
        hit = true; // consumed even if not vulnerable — it visibly hit
      }

      if (hit) p.dead = true;
    }
  }

  _onBossDamaged(boss, { small = false } = {}) {
    const { particles } = this;
    this.audio.play('hit');
    this._hitStopFor(small ? 0.04 : 0.09);
    if (!small) this._popup(boss.x + boss.w / 2, boss.y - 10, '+150', '#ffd23f');
    particles.emit('explosion', boss.x + boss.w / 2, boss.y + boss.h / 2, {
      color: small ? 'rgba(197,139,255,0.85)' : 'rgba(255,59,59,0.9)'
    });
    this.camera.shake(small ? 3 : 6, small ? 0.15 : 0.25);

    const newPhase = boss.consumeEnrageFlag();
    if (newPhase) {
      const shakeByPhase = { 2: 8, 3: 12, 4: 16 };
      const messageByPhase = {
        2: `⚠️ ${t('toast.phase2')}`,
        3: `💀 ${t('toast.phase3')}`,
        4: `💢 ${t('toast.phase4')}`
      };
      this.audio.play('bossRoar');
      this.audio.setBossIntensity(newPhase);
      this.camera.shake(shakeByPhase[newPhase] || 8, 0.4);
      particles.emit('explosion', boss.x + boss.w / 2, boss.y + boss.h / 2, { color: 'rgba(255,45,74,0.9)' });
      showToast(messageByPhase[newPhase] || messageByPhase[2], 2200);
    }

    if (boss.defeated) {
      // one RetroAvia token for every boss, the first time it falls
      this._bossTokenNew = this.save.markBossDefeated(boss.kind);
      if (this._bossTokenNew) this._popup(boss.x + boss.w / 2, boss.y - 56, t('popup.token'), '#ffd23f');
      this.score += 500;
      this._popup(boss.x + boss.w / 2, boss.y - 34, '+500', '#ffd23f');
      this._hitStopFor(0.18);
      particles.emit('explosion', boss.x + boss.w / 2, boss.y + boss.h / 2, { color: 'rgba(255,210,63,0.95)' });
      // its drones fall with it
      for (const e of this.level.enemies) if (e.minion && e.alive) { e.kill(); particles.emit('explosion', e.x + e.w / 2, e.y + e.h / 2, { color: 'rgba(214,92,255,0.8)' }); }
      this.audio.play('bossDefeat');
      this.audio.stopBossPulse();
      this.camera.shake(10, 0.5);
    }
  }

  _resolveHazards() {
    const { player, level, particles } = this;
    for (const h of level.hazards) {
      if (!h.active) continue;
      if (!aabbIntersect(player.hurtBounds, h.hurtBounds)) continue;
      const hurt = player.takeHit(Math.sign(player.x - h.x) || 1);
      if (hurt) {
        this.audio.play('hit');
        const color = { laser: 'rgba(255,59,180,0.85)', lightning: 'rgba(255,240,200,0.9)', geyser: 'rgba(255,150,40,0.9)' }[h.type] || 'rgba(255,107,53,0.85)';
        particles.emit('hit', player.x + player.w / 2, player.y + player.h / 2, { color });
        this.camera.shake(4, 0.25);
        if (player.energy <= 0) this._onPlayerDeath();
      }
    }
  }

  _resolveProjectiles() {
    const { player, level, particles } = this;
    for (const p of level.projectiles) {
      if (p.dead || p.owner === 'player') continue;
      if (!aabbIntersect(player.bounds, p.bounds)) continue;
      if (!aabbIntersect(player.hurtBounds, p.hurtBounds)) continue;
      p.dead = true;
      if (p.bomb) { this._explodeBomb(p.x, p.y); continue; }
      const hurt = player.takeHit(Math.sign(p.vx) || 1);
      if (hurt) {
        this.audio.play('hit');
        particles.emit('hit', p.x, p.y, { color: p.color });
        this.camera.shake(3.5, 0.2);
        if (player.energy <= 0) this._onPlayerDeath();
      }
    }
  }

  _resolveCheckpoints() {
    const { player, level, particles } = this;
    for (const cp of level.checkpoints) {
      if (cp.activated) continue;
      if (!aabbIntersect(player.bounds, cp.bounds)) continue;
      cp.activated = true;
      this.hasCheckpoint = true;
      this.respawnPoint = { x: cp.x + cp.w / 2 - player.w / 2, y: cp.y + cp.h - player.h };
      this.audio.play('checkpoint');
      particles.emit('sparkle', cp.x + cp.w / 2, cp.y + cp.h / 2, { color: 'rgba(0,212,255,0.9)' });
      showToast(`📍 ${t('toast.checkpoint')}`);
    }
  }

  /** Central "the player just ran out of energy" handler for every damage
   * source. Once a checkpoint has been reached this attempt, this is a soft
   * continue (respawn there, energy refilled) instead of a Game Over — except
   * in the boss arena, which is deliberately the one real challenge. */
  _onPlayerDeath() {
    const { player, level, particles } = this;
    if (level.inBossArena) {
      // Still the one real Game Over of the campaign — but "Riprova" now
      // puts the player straight back in front of the boss instead of making
      // them replay the whole of Omega first.
      this._retryInArena = true;
      player.die();
      return;
    }
    if (this.hasCheckpoint) {
      this._noteDeath('deaths');
      particles.emit('explosion', player.x + player.w / 2, player.y + player.h / 2, { color: 'rgba(255,59,59,0.8)' });
      this.audio.play('death');
      this.camera.shake(6, 0.3);
      level.resetCrumblingPlatforms();
      level.projectiles.length = 0;
      const rp = this.respawnPoint || level.data.spawn;
      player.energy = player.maxEnergy;
      player.resetPosition(rp.x, rp.y);
      player.isDying = false;
      player.dyingTime = 0;
      player.invulnerable = true;
      player.invulnTime = 1.5;
      this._resetCameraTo(rp.x, rp.y);
      showToast(`📍 ${t('toast.respawn')}`);
      return;
    }
    player.die();
  }

  _resolveGoal() {
    const { player, level } = this;
    const goal = level.goal;
    if (goal.hidden || !aabbIntersect(player.bounds, { x: goal.x, y: goal.y, w: goal.w, h: goal.h })) return;

    if (this.currentLevelIndex === 0) { this._completeTutorial(); return; }

    // Crystals no longer lock the exit: collecting them all is a star (see
    // _starsFor), not a gate — a long level must never force a backtrack.
    if (!level.bossCleared) {
      if (this._goalToastCooldown <= 0) {
        showToast(`⚔️ ${t('toast.bossFirst', { name: level.boss.kind ? t(`boss.${level.boss.kind}`) : level.boss.name })}`);
        this._goalToastCooldown = 2.2;
      }
      return;
    }
    this.levelComplete();
  }

  _completeTutorial() {
    this.state = 'tutorial-complete';
    this.audio.play('goal');
    this.camera.shake(3, 0.25);
    this._clearOverlay();
    mount(TutorialCompleteModal({ onHome: () => this.showMainMenu(), keyboard: this.input.lastInputKeyboard }));
  }

  _noteDeath(kind) {
    const st = this._runStats;
    if (!st) return;
    st[kind]++;
    const x = Math.round(this.player.x / 100) * 100;
    if (st.deathsAt.length < 12 && !st.deathsAt.includes(x)) st.deathsAt.push(x);
  }

  _handleVoidFall() {
    const { player, level, particles } = this;
    this._noteDeath('falls');
    particles.emit('explosion', player.x + player.w / 2, level.viewBounds.bottom - 10, { color: 'rgba(139,92,246,0.8)' });
    this.audio.play('death');
    player.energy -= 1;
    if (player.energy <= 0) {
      this._onPlayerDeath();
    } else {
      level.resetCrumblingPlatforms();
      const rp = this.respawnPoint || level.data.spawn;
      player.resetPosition(rp.x, rp.y);
      player.invulnerable = true;
      player.invulnTime = 1.2;
      this._resetCameraTo(rp.x, rp.y);
    }
  }

  // ----------------------------------------------------------------- render

  render(alpha = 1) {
    const restore = this.state === 'playing' && this.level && alpha < 1 ? this._applyInterpolation(alpha) : null;
    try {
      this._draw();
    } finally {
      restore?.();
    }
  }

  /** Developer overlay (set game.debugHitboxes = true from the console in
   * dev builds): outlines every collision box, to check that each sprite
   * sits exactly on what it collides with. */
  _drawHitboxes(ctx, R) {
    const box = (b, color) => {
      if (!b) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(R.toArtX(b.x) + 0.5, R.toArtY(b.y) + 0.5, Math.round(b.w / 2) - 1, Math.round(b.h / 2) - 1);
    };
    const level = this.level;
    for (const p of level.platforms) if (!p.gone) box(p, '#00ff00');
    for (const e of level.enemies) if (e.alive) { box(e.bounds, '#ffff00'); box(e.hurtBounds, '#ff8800'); }
    if (level.boss && !level.boss.defeated) { box(level.boss.bounds, '#ffff00'); box(level.boss.hurtBounds, '#ff8800'); }
    for (const h of level.hazards) box(h.hurtBounds || h, '#ff0000');
    for (const c of level.collectibles) if (!c.collected) box(c, '#00ffff');
    box(this.player.bounds, '#ffffff');
    box(this.player.hurtBounds, '#ff00ff');
    if (this.player.isAttacking) box(this.player.meleeBounds, '#00aaff');
  }

  /** Paints the frame on the low-resolution art buffer, then lets the
   * renderer scale it up (see Renderer.present and render/ScenePainter). */
  _draw() {
    const R = this.renderer;
    const art = this.painter;
    // every arena wears its dimension's colours, except the final one (the
    // cathedral where the Supreme Entity waits)
    const dimKey = this.level ? (this.level.inBossArena && this.level.data.id === LEVELS.length ? 'arena' : this.level.data.key) : this.menuKey || LEVELS[0].key;
    const camX = this.camera.x;
    const camY = this.camera.y;
    const time = this.elapsed;
    const ctx = R.begin(camX, camY);
    if (!ctx) return;

    art.drawBackdrop(ctx, R, dimKey, camX, camY, time);

    const level = this.level;
    const inMenus = this.state === 'menu' || this.state === 'title';
    if (inMenus) art.menuScene(ctx, R, dimKey, time, this.state === 'title', this.save.equippedSkin);
    if (level && !inMenus) {
      for (const z of level.zones) art.zone(ctx, R, z, dimKey, time);
      for (const p of level.platforms) art.platform(ctx, R, p, dimKey, time);
      if (level.data.signs) for (const s of level.data.signs) art.sign(ctx, R, s, dimKey, time, this.touchMode);
      for (const cp of level.checkpoints) art.checkpoint(ctx, R, cp, dimKey, time);
      art.goal(ctx, R, level.goal, dimKey, time, level.bossCleared);
      for (const h of level.hazards) art.hazard(ctx, R, h, dimKey, time);
      for (const c of level.collectibles) art.crystal(ctx, R, c, dimKey, time);
      for (const t of level.tokens) art.token(ctx, R, t, dimKey, time);
      for (const e of level.enemies) art.enemy(ctx, R, e, dimKey, time);
      if (level.boss) art.boss(ctx, R, level.boss, time);
      for (const p of level.projectiles) art.projectile(ctx, R, p, time, dimKey);
      if (this.state === 'playing' || this.state === 'paused' || this.state === 'level-complete' || this.state === 'portal') {
        art.hero(ctx, R, this.player, dimKey, time);
      }
      this.particles.render(ctx, R);
      if (level.inBossArena) art.arenaMood(ctx, R, level.boss, time);
    }

    art.drawForeground(ctx, R, dimKey, camX, camY, time);
    if (this.debugHitboxes && level) this._drawHitboxes(ctx, R);

    if (level && this.state === 'portal' && this.portal) {
      const cx = R.toArtX(this.player.x + this.player.w / 2);
      const cy = R.toArtY(this.player.y + this.player.h / 2);
      art.vortex(ctx, R, cx, cy, clamp(this.portal.t / this.portal.duration, 0, 1), this.portal.teleported);
    }

    R.present(this.camera.shakeX, this.camera.shakeY);
  }
}
