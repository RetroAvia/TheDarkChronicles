// Unified input: keyboard, on-screen touch buttons and gamepads all feed the
// same `state` (held actions) and one-shot "edges" (pressed this frame).
// Each source keeps its own held flags, so letting go of a key never cancels
// a touch button (or a gamepad button) that is still held down.

/** Default keys. The player can change them (Settings → Controls); the
 * arrows and ESC always keep working, so a bad remap can never lock anyone
 * out of the game or the menus. */
export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  dash: ['ShiftLeft', 'KeyK'],
  attack: ['KeyE', 'KeyL'],
  shoot: ['KeyF', 'KeyJ'],
  pause: ['KeyP', 'Backquote']
};
/** Always bound, whatever the remapping. */
const FIXED_KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  down: ['ArrowDown'],
  dash: ['ShiftRight'],
  pause: ['Escape']
};
export const ACTIONS = Object.keys(DEFAULT_KEYS);
/** Keys that can never be assigned (they belong to the browser or the menus). */
export const RESERVED_KEYS = new Set(['Escape', 'Tab', 'Enter', 'NumpadEnter', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ContextMenu']);
const EDGE_ACTIONS = ['jump', 'down', 'dash', 'shoot', 'attack', 'pause'];

/** A clean key map from saved data: every action gets up to two valid keys,
 * a key belongs to one action only. */
export function sanitizeKeys(saved) {
  const out = {};
  const used = new Set();
  for (const action of ACTIONS) {
    const list = Array.isArray(saved?.[action]) ? saved[action] : DEFAULT_KEYS[action];
    out[action] = list.filter((c) => typeof c === 'string' && /^[A-Za-z0-9]{2,20}$/.test(c) && !RESERVED_KEYS.has(c) && !used.has(c)).slice(0, 2);
    out[action].forEach((c) => used.add(c));
  }
  return out;
}

// Gamepad buttons used to move around the menus (standard mapping).
const PAD_UI = { a: 0, b: 1, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };

// Standard gamepad mapping (Xbox / PlayStation / most Bluetooth pads).
const PAD_BUTTONS = {
  jump: [0],          // A / Cross
  dash: [1, 5, 7],    // B / Circle, RB, RT
  attack: [2],        // X / Square
  shoot: [3, 4, 6],   // Y / Triangle, LB, LT
  pause: [9]          // Start / Options
};
const PAD_DEADZONE = 0.4;
// Down on the stick has to be a deliberate push: a thumb resting slightly
// off-centre while running must never trigger a ground pound.
const PAD_DOWN_ZONE = 0.6;

const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY']);

export class InputManager {
  constructor() {
    this.state = { left: false, right: false, jump: false, down: false, dash: false, shoot: false, attack: false, pause: false };
    this._src = { key: {}, touch: {}, pad: {} };
    this._down = new Set();
    // One-shot edges, kept as individual fields (the test suite pokes them).
    this._jumpEdge = false;
    this._downEdge = false;
    this._dashEdge = false;
    this._shootEdge = false;
    this._attackEdge = false;
    this._pauseEdge = false;
    this.setKeys(DEFAULT_KEYS);
    /** Menu navigation with a gamepad: one-shot presses, see consumeUi(). */
    this._ui = {};
    this._uiHeld = {};

    /** True when the last thing the player touched was the keyboard — used to
     * decide whether a new screen should move focus to its main button. */
    this.lastInputKeyboard = false;
    /** Set when a touch lands anywhere; Game reads it to switch to touch UI. */
    this.touchSeen = false;
    this.gamepadConnected = false;
    this._padJustConnected = false;

    this._onKeyDown = (e) => {
      const t = e.target;
      const tag = t?.tagName;
      if (TEXT_TAGS.has(tag) || t?.isContentEditable === true) return;
      this.lastInputKeyboard = true;
      if (this._gameKeys.has(e.code)) this._keyboardSeen = true;
      // SPACE/ENTER on a focused button or link belong to that control (the
      // browser turns them into a click). Swallowing SPACE here used to make
      // every button impossible to activate from the keyboard.
      if (INTERACTIVE_TAGS.has(tag) && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault?.();
      if (this._down.has(e.code)) return; // key auto-repeat
      this._down.add(e.code);
      this._syncKeys();
    };
    this._onKeyUp = (e) => {
      const t = e.target;
      if (TEXT_TAGS.has(t?.tagName) || t?.isContentEditable === true) return;
      this._down.delete(e.code);
      this._syncKeys();
    };
    this._onPointerDown = (e) => {
      this.lastInputKeyboard = false;
      if (e.pointerType === 'touch') this.touchSeen = true;
    };
    this._onTouchStart = () => { this.touchSeen = true; this.lastInputKeyboard = false; };
    this._onBlur = () => this.reset();
    this._onPadConnected = () => { this.gamepadConnected = true; this._padJustConnected = true; };

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('touchstart', this._onTouchStart, { passive: true });
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('gamepadconnected', this._onPadConnected);
  }

  // ------------------------------------------------------------ internals

  _set(source, action, isDown) {
    const was = this.state[action];
    this._src[source][action] = !!isDown;
    const now = !!(this._src.key[action] || this._src.touch[action] || this._src.pad[action]);
    if (now && !was && EDGE_ACTIONS.includes(action)) this[`_${action}Edge`] = true;
    this.state[action] = now;
  }

  _syncKeys() {
    for (const action of ACTIONS) {
      const held = this._keyMap[action].some((code) => this._down.has(code));
      if (held !== !!this._src.key[action]) this._set('key', action, held);
    }
  }

  // --------------------------------------------------------------- public

  /** Applies a key map ({action: [code, code]}); fixed keys are added. */
  setKeys(map) {
    this.keys = sanitizeKeys(map);
    this._keyMap = {};
    for (const action of ACTIONS) this._keyMap[action] = [...new Set([...(this.keys[action] || []), ...(FIXED_KEYS[action] || [])])];
    this._gameKeys = new Set(Object.values(this._keyMap).flat());
    this._down?.clear?.();
    if (this._src) for (const action of ACTIONS) if (this._src.key[action]) this._set('key', action, false);
  }

  /** The keys shown to the player for an action (the first one is the main). */
  keysFor(action) {
    return this.keys[action]?.length ? this.keys[action] : (FIXED_KEYS[action] || []);
  }

  /** One-shot gamepad presses for the menus: 'a', 'b', 'lb', 'rb', 'start',
   * 'up', 'down', 'left', 'right'. */
  consumeUi(name) {
    const v = !!this._ui[name];
    this._ui[name] = false;
    return v;
  }

  /** Touch bridge, called by MobileControls. */
  setTouch(action, isDown) {
    this._set('touch', action, isDown);
  }

  /** Reads connected gamepads; called once per simulation step. */
  pollGamepads() {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav || typeof nav.getGamepads !== 'function') return;
    let pads;
    try { pads = nav.getGamepads(); } catch { return; }
    const next = { left: false, right: false, jump: false, down: false, dash: false, shoot: false, attack: false, pause: false };
    const ui = {};
    let any = false;
    for (const pad of pads || []) {
      if (!pad || !pad.connected) continue;
      any = true;
      const axis = pad.axes?.[0] || 0;
      const pressed = (i) => !!pad.buttons?.[i]?.pressed;
      if (axis < -PAD_DEADZONE || pressed(14)) next.left = true;
      if (axis > PAD_DEADZONE || pressed(15)) next.right = true;
      if ((pad.axes?.[1] || 0) > PAD_DOWN_ZONE || pressed(13)) next.down = true;
      for (const [action, list] of Object.entries(PAD_BUTTONS)) {
        if (list.some(pressed)) next[action] = true;
      }
      for (const [name, i] of Object.entries(PAD_UI)) if (pressed(i)) ui[name] = true;
      const ax = pad.axes?.[0] || 0, ay = pad.axes?.[1] || 0;
      if (ax < -0.6) ui.left = true;
      if (ax > 0.6) ui.right = true;
      if (ay < -0.6) ui.up = true;
      if (ay > 0.6) ui.down = true;
    }
    for (const name of Object.keys(PAD_UI)) {
      const now = !!ui[name];
      if (now && !this._uiHeld[name]) this._ui[name] = true;
      this._uiHeld[name] = now;
    }
    if (any && !this.gamepadConnected) { this.gamepadConnected = true; this._padJustConnected = true; }
    for (const action of ACTIONS) {
      if (next[action] !== !!this._src.pad[action]) this._set('pad', action, next[action]);
    }
    if (any) this.lastInputKeyboard = true; // pads navigate like a keyboard
  }

  /** One-shot: a touch landed since the last call (switch to touch UI). */
  consumeTouchSeen() {
    const v = this.touchSeen;
    this.touchSeen = false;
    return v;
  }

  /** One-shot: a game key was pressed since the last call (keyboard UI). */
  consumeKeyboardSeen() {
    const v = !!this._keyboardSeen;
    this._keyboardSeen = false;
    return v;
  }

  consumeGamepadConnected() {
    const v = this._padJustConnected;
    this._padJustConnected = false;
    return v;
  }

  consumeJumpPressed() { const v = this._jumpEdge; this._jumpEdge = false; return v; }
  consumeDownPressed() { const v = this._downEdge; this._downEdge = false; return v; }
  consumeDashPressed() { const v = this._dashEdge; this._dashEdge = false; return v; }
  consumeShootPressed() { const v = this._shootEdge; this._shootEdge = false; return v; }
  consumeAttackPressed() { const v = this._attackEdge; this._attackEdge = false; return v; }
  consumePausePressed() { const v = this._pauseEdge; this._pauseEdge = false; return v; }

  /** Forgets every pending one-shot press. Called on every screen change, so
   * an ESC or SPACE pressed while reading the story can no longer pause the
   * level or fire a jump the instant it starts. */
  clearEdges() {
    this._jumpEdge = this._downEdge = this._dashEdge = this._shootEdge = this._attackEdge = this._pauseEdge = false;
  }

  /** Releases everything (window lost focus, screen changed). */
  reset() {
    for (const src of Object.values(this._src)) for (const k of Object.keys(src)) src[k] = false;
    for (const action of ACTIONS) this.state[action] = false;
    this._down.clear();
    this.clearEdges();
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('touchstart', this._onTouchStart);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('gamepadconnected', this._onPadConnected);
  }
}
