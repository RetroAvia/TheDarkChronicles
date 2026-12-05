// Levels are authored in Tiled (https://www.mapeditor.org), the free map
// editor, and saved as .tmj files (Tiled's JSON format) in /levels.
//
// A map is made only of objects on object layers — no tiles: the pixel art
// is generated from each object's size and class (see art/terrain.js), so a
// block drawn in Tiled is exactly the block the player collides with.
//
//   width/height x 16      the level's size in world pixels
//   object class (type)    what the object is (CLASSES below)
//   custom properties      its settings; anything left unset takes the
//                          default listed here (the same defaults Tiled shows,
//                          see levels/the-dark-chronicles.tiled-project)
//
// Class names are Italian because they are what the level designer reads in
// Tiled; parseMap() turns them into the engine's own names.
//
// This module is pure data processing: no browser or Node APIs, so the game,
// the level compiler (tools/build-levels.mjs) and the tests share it.

export const GRID = 16;

/** Enumerations shown as drop-downs in Tiled. */
export const ENUMS = {
  asse: ['x', 'y'],
  gruppo: ['A', 'B'],
  tipoNemico: ['strisciante', 'cacciatore', 'volante', 'torretta', 'corazzato', 'saltatore', 'bombardiere'],
  tipoPericolo: ['spine', 'laser', 'geyser', 'fulmine'],
  tipoBoss: ['venti', 'custode', 'tessitore', 'entita'],
  abilita: ['', 'doppioSalto', 'scatto', 'schianto'],
  icona: ['move', 'jump', 'doubleJump', 'dash', 'shoot', 'blade', 'crystal', 'portal', 'wall', 'pound', 'token', 'star', 'question']
};

/**
 * Every object class: its colour in Tiled and its properties as
 * name: [type, default]. Types: int, float, bool, string, object (a
 * reference to another object) or 'enum:<name>'.
 */
export const CLASSES = {
  // --- terrain: rectangles, solid on every side unless noted
  blocco: { color: '#6f86b8', props: {} },
  crollo: { color: '#c0703c', props: {} },                        // gives way 0.45 s after landing
  mobile: { color: '#3cc0b4', props: { asse: ['enum:asse', 'x'], ampiezza: ['int', 60], velocita: ['float', 1], fase: ['float', 0] } },
  molla: { color: '#ffd23f', props: {} },                         // bounce pad
  fragile: { color: '#c9a86a', props: {} },                       // shattered by the ground pound
  sporgenza: { color: '#9aa6c8', props: {} },                     // one-way: only holds from above
  alterno: { color: '#ff6bd6', props: { gruppo: ['enum:gruppo', 'A'] } }, // A and B take turns being solid
  nastro: { color: '#28c8ff', props: { velocita: ['int', 120] } }, // conveyor, px/s (negative = left)
  pressa: { color: '#8a6a48', props: { corsa: ['int', 160], attesa: ['float', 1.4], fase: ['float', 0] } }, // crusher
  // --- level flow
  inizio: { color: '#ffffff', props: {} },                        // point: the hero's feet
  checkpoint: { color: '#00d4ff', props: {} },
  portale: { color: '#b478ff', props: {} },                       // the exit
  stanza: { color: '#404040', props: {} },                        // optional: the main room's bounds
  arena: { color: '#ff2d4a', props: {} },                         // the boss room's bounds
  ingressoArena: { color: '#ff8a98', props: {} },                 // point: where the portal drops the hero
  soglia: { color: '#8b5cf6', props: {} },                        // crossing its left edge opens the black hole
  // --- pickups
  cristallo: { color: '#5ee8ff', props: {} },
  gettone: { color: '#ffd23f', props: {} },                       // hidden RetroAvia token (3 per level)
  // --- creatures and dangers
  nemico: {
    color: '#ff4b4b',
    props: {
      tipo: ['enum:tipoNemico', 'strisciante'], verso: ['int', 1], raggio: ['int', 80],
      velocita: ['int', 70], cadenza: ['float', 2.2]
    }
  },
  boss: { color: '#ff0040', props: { tipo: ['enum:tipoBoss', 'custode'], vita: ['int', 6], nome: ['string', ''] } },
  pericolo: {
    color: '#ff8a00',
    props: {
      tipo: ['enum:tipoPericolo', 'spine'], ciclo: ['float', 2.4], attivo: ['float', 0.45],
      fase: ['float', 0], insegue: ['bool', false]
    }
  },
  vento: { color: '#9dffcf', props: { spintaX: ['float', 0], spintaY: ['float', -3400], limite: ['int', -380] } },
  teletrasporto: { color: '#c15cff', props: { verso: ['object', 0] } },
  cartello: { color: '#e8f0ff', props: { icona: ['enum:icona', 'question'], testo: ['string', ''], testoTouch: ['string', ''], testoEn: ['string', ''], testoTouchEn: ['string', ''] } }
};

/** Map-level properties. */
export const MAP_PROPS = {
  id: ['int', 1],
  chiave: ['string', 'alpha'],
  nome: ['string', ''],
  sottotitolo: ['string', ''],
  nomeEn: ['string', ''],
  sottotitoloEn: ['string', ''],
  sblocca: ['enum:abilita', ''],
  par: ['float', 90]
};

const TERRAIN = new Set(['blocco', 'crollo', 'mobile', 'molla', 'fragile', 'sporgenza', 'alterno', 'nastro', 'pressa']);

const ENEMY_KIND = {
  strisciante: 'patrol', cacciatore: 'hunter', volante: 'flyer', torretta: 'turret',
  corazzato: 'armored', saltatore: 'hopper', bombardiere: 'bomber'
};
const HAZARD_KIND = { spine: 'spikes', laser: 'laser', geyser: 'geyser', fulmine: 'lightning' };
const BOSS_KIND = { venti: 'wind', custode: 'keeper', tessitore: 'weaver', entita: 'entity' };
const ABILITY = { doppioSalto: 'doubleJump', scatto: 'dash', schianto: 'pound' };

/** Default sizes (world px) for objects placed as points. */
const POINT_SIZE = {
  cristallo: [20, 20], gettone: [22, 22], checkpoint: [28, 60], portale: [40, 70]
};

export const PLAYER_SIZE = { w: 30, h: 44 };

function typeOf(o) {
  return o.type || o.class || '';
}

/** Reads a property with its schema default. */
function prop(o, schema, name) {
  const def = schema?.[name];
  const found = (o.properties || []).find((p) => p.name === name);
  if (found && found.value !== undefined && found.value !== null && found.value !== '') return found.value;
  return def ? def[1] : undefined;
}

function rectOf(o, cls) {
  let { x = 0, y = 0, width: w = 0, height: h = 0 } = o;
  if ((o.point || (!w && !h)) && POINT_SIZE[cls]) {
    [w, h] = POINT_SIZE[cls];
    x -= w / 2;
    y -= h / 2;
  }
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

const inside = (r, room) => {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  return cx >= room.left && cx <= room.right && cy >= room.top && cy <= room.bottom;
};

/** Every object of every object layer (group layers included). */
function allObjects(layers, out = []) {
  for (const l of layers || []) {
    if (l.type === 'objectgroup') for (const o of l.objects || []) out.push(o);
    else if (l.type === 'group') allObjects(l.layers, out);
  }
  return out;
}

function emptyRoom() {
  return { platforms: [], collectibles: [], tokens: [], enemies: [], hazards: [], zones: [], checkpoints: [], signs: [], goal: null, boss: null };
}

/**
 * Turns a Tiled map into the level data the engine plays. Throws with a
 * readable message (in Italian: it is for the level designer) when the map
 * is missing something essential.
 */
export function parseMap(map, fallbackId = 1) {
  const mp = { properties: map.properties || [] };
  const meta = {
    id: prop(mp, MAP_PROPS, 'id') ?? fallbackId,
    key: prop(mp, MAP_PROPS, 'chiave'),
    name: prop(mp, MAP_PROPS, 'nome'),
    subtitle: prop(mp, MAP_PROPS, 'sottotitolo'),
    nameI18n: { it: prop(mp, MAP_PROPS, 'nome'), en: prop(mp, MAP_PROPS, 'nomeEn') || prop(mp, MAP_PROPS, 'nome') },
    subtitleI18n: { it: prop(mp, MAP_PROPS, 'sottotitolo'), en: prop(mp, MAP_PROPS, 'sottotitoloEn') || prop(mp, MAP_PROPS, 'sottotitolo') },
    unlocksAfterClear: ABILITY[prop(mp, MAP_PROPS, 'sblocca')] || null,
    par: prop(mp, MAP_PROPS, 'par')
  };
  const width = (map.width || 0) * (map.tilewidth || GRID);
  const height = (map.height || 0) * (map.tileheight || GRID);
  const where = `livello "${meta.name || meta.key}"`;

  const objects = allObjects(map.layers);
  const byId = new Map(objects.map((o) => [o.id, o]));

  // rooms: the arena (if any) and the main room
  const arenaObj = objects.find((o) => typeOf(o) === 'arena');
  const roomObj = objects.find((o) => typeOf(o) === 'stanza');
  const arenaRoom = arenaObj
    ? { left: arenaObj.x, right: arenaObj.x + arenaObj.width, top: arenaObj.y, bottom: arenaObj.y + arenaObj.height }
    : null;
  const mainRoom = roomObj
    ? { left: roomObj.x, right: roomObj.x + roomObj.width, top: roomObj.y, bottom: roomObj.y + roomObj.height }
    : { left: 0, right: arenaRoom ? arenaRoom.left - 64 : width, top: 0, bottom: height };

  const main = emptyRoom();
  const arena = emptyRoom();
  let spawn = null, entry = null, triggerX = null;

  for (const o of objects) {
    const cls = typeOf(o);
    const schema = CLASSES[cls]?.props;
    if (!CLASSES[cls]) continue;
    const r = rectOf(o, cls);
    const room = arenaRoom && inside(r, arenaRoom) ? arena : main;
    const P = (name) => prop(o, schema, name);

    if (TERRAIN.has(cls)) {
      const p = { x: r.x, y: r.y, w: r.w, h: r.h };
      if (cls === 'crollo') p.crumble = true;
      else if (cls === 'mobile') p.moving = { axis: P('asse'), range: P('ampiezza'), speed: P('velocita'), phase: P('fase') };
      else if (cls === 'molla') p.spring = true;
      else if (cls === 'fragile') p.breakable = true;
      else if (cls === 'sporgenza') p.oneway = true;
      else if (cls === 'alterno') p.toggle = P('gruppo') === 'B' ? 'B' : 'A';
      else if (cls === 'nastro') p.conveyor = P('velocita');
      else if (cls === 'pressa') p.crusher = { travel: P('corsa'), wait: P('attesa'), phase: P('fase') };
      room.platforms.push(p);
      continue;
    }

    switch (cls) {
      case 'inizio':
        spawn = { x: Math.round(o.x - PLAYER_SIZE.w / 2), y: Math.round(o.y - PLAYER_SIZE.h) };
        break;
      case 'ingressoArena':
        entry = { x: Math.round(o.x - PLAYER_SIZE.w / 2), y: Math.round(o.y - PLAYER_SIZE.h) };
        break;
      case 'soglia':
        triggerX = r.x;
        break;
      case 'checkpoint':
        room.checkpoints.push({ x: r.x, y: r.y, w: r.w || 28, h: r.h || 60 });
        break;
      case 'portale':
        room.goal = { x: r.x, y: r.y };
        break;
      case 'cristallo':
        room.collectibles.push({ x: r.x, y: r.y });
        break;
      case 'gettone':
        room.tokens.push({ x: r.x, y: r.y, id: room.tokens.length + (room === arena ? main.tokens.length : 0) });
        break;
      case 'nemico': {
        const kind = ENEMY_KIND[P('tipo')] || 'patrol';
        room.enemies.push({
          x: r.x, y: r.y, w: r.w || 26, h: r.h || 26, type: kind,
          vx: P('verso') < 0 ? -1 : 1, range: P('raggio'), speed: P('velocita'), fireRate: P('cadenza')
        });
        break;
      }
      case 'boss': {
        const kind = BOSS_KIND[P('tipo')] || 'keeper';
        room.boss = { x: r.x, y: r.y, w: r.w, h: r.h, kind, health: P('vita'), name: P('nome') || undefined, range: Math.round(r.w * 2.6), speed: 55 };
        break;
      }
      case 'pericolo':
        room.hazards.push({
          x: r.x, y: r.y, w: r.w, h: r.h, type: HAZARD_KIND[P('tipo')] || 'spikes',
          cycle: P('ciclo'), activeRatio: P('attivo'), phase: P('fase'), track: !!P('insegue')
        });
        break;
      case 'vento':
        room.zones.push({ type: 'wind', x: r.x, y: r.y, w: r.w, h: r.h, fx: P('spintaX'), fy: P('spintaY'), lift: P('limite') });
        break;
      case 'teletrasporto': {
        const target = byId.get(Number(P('verso')));
        room.zones.push({ type: 'teleport', id: o.id, x: r.x, y: r.y, w: r.w, h: r.h, to: target ? target.id : null });
        break;
      }
      case 'cartello': {
        const split = (v) => String(v || '').split('\n').filter(Boolean);
        const lines = split(P('testo')), touch = split(P('testoTouch'));
        const linesEn = split(P('testoEn')), touchEn = split(P('testoTouchEn'));
        room.signs.push({
          x: Math.round(o.x), y: Math.round(o.y), iconName: P('icona'), lines, touchLines: touch.length ? touch : undefined,
          linesEn: linesEn.length ? linesEn : undefined, touchLinesEn: touchEn.length ? touchEn : undefined
        });
        break;
      }
      default:
        break;
    }
  }

  // teleport exits: resolve the target rectangles
  for (const room of [main, arena]) {
    for (const z of room.zones) {
      if (z.type !== 'teleport') continue;
      const t = z.to != null ? room.zones.find((q) => q.type === 'teleport' && q.id === z.to) : null;
      z.exit = t ? { x: t.x, y: t.y, w: t.w, h: t.h } : null;
    }
  }

  if (!spawn) throw new Error(`${where}: manca l'oggetto "inizio"`);
  if (!main.goal && !arena.goal) throw new Error(`${where}: manca il "portale" d'uscita`);

  const level = {
    ...meta,
    width,
    height,
    room: mainRoom,
    spawn,
    platforms: main.platforms,
    collectibles: main.collectibles,
    tokens: main.tokens,
    enemies: main.boss ? [...main.enemies, { ...main.boss, type: 'boss' }] : main.enemies,
    hazards: main.hazards,
    zones: main.zones,
    checkpoints: main.checkpoints,
    signs: main.signs.length ? main.signs : undefined,
    // A level whose exit is only in the arena still needs a main-room goal
    // object; it is never reached (crossing the threshold opens the portal).
    goal: main.goal || { x: mainRoom.right - 60, y: mainRoom.bottom - 200, hidden: true }
  };

  if (arenaRoom) {
    if (!entry) throw new Error(`${where}: l'arena non ha l'"ingressoArena"`);
    if (triggerX === null) throw new Error(`${where}: manca la "soglia" che apre il portale dell'arena`);
    if (!arena.boss) throw new Error(`${where}: l'arena non ha il "boss"`);
    level.bossArena = {
      room: arenaRoom,
      triggerX,
      entryX: entry.x,
      entryY: entry.y,
      platforms: arena.platforms,
      hazards: arena.hazards,
      zones: arena.zones,
      collectibles: arena.collectibles,
      tokens: arena.tokens,
      enemies: arena.enemies,
      goal: arena.goal || { x: arenaRoom.right - 100, y: arenaRoom.bottom - 150 },
      boss: arena.boss
    };
  }
  return level;
}

// ------------------------------------------------------------ authoring

/** Builds a Tiled property list for an object of class `cls`, writing only
 * the values that differ from the schema default (like Tiled does). */
export function propsFor(cls, values = {}) {
  const schema = CLASSES[cls]?.props || MAP_PROPS;
  const out = [];
  for (const [name, value] of Object.entries(values)) {
    const def = schema[name];
    if (!def || value === undefined || value === def[1]) continue;
    const [type] = def;
    if (type.startsWith('enum:')) out.push({ name, type: 'string', propertytype: type.slice(5), value });
    else out.push({ name, type, value });
  }
  return out;
}

/** The Tiled project file: makes every class above selectable in Tiled's
 * object properties, with its fields, defaults and drop-downs. */
export function tiledProject() {
  let id = 1;
  const propertyTypes = [];
  const enumId = {};
  for (const [name, values] of Object.entries(ENUMS)) {
    enumId[name] = id;
    propertyTypes.push({ id: id++, name, type: 'enum', storageType: 'string', values, valuesAsFlags: false });
  }
  const member = ([mname, [type, value]]) => {
    if (type.startsWith('enum:')) return { name: mname, type: 'string', propertyType: type.slice(5), value };
    return { name: mname, type, value };
  };
  for (const [name, def] of Object.entries(CLASSES)) {
    propertyTypes.push({
      id: id++, name, type: 'class', useAs: ['object'], color: `#ff${def.color.slice(1)}`, drawFill: true,
      members: Object.entries(def.props).map(member)
    });
  }
  propertyTypes.push({ id: id++, name: 'livello', type: 'class', useAs: ['map'], color: '#ff404040', drawFill: true, members: Object.entries(MAP_PROPS).map(member) });
  return {
    automappingRulesFile: '',
    commands: [],
    compatibilityVersion: 1100,
    extensionsPath: 'extensions',
    folders: ['.'],
    properties: [],
    propertyTypes
  };
}
