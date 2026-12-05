// Menu → Hero: the hero's name, the class and the wardrobe of skins.
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { showToast } from '../Toast.js';
import { CLASSES } from '../../world/classes.js';
import { SKINS } from '../../world/skins.js';
import { buildHero } from '../../art/hero.js';
import { getWorld } from '../../art/palette.js';
import { bitmapToCanvas } from '../../gfx/SpriteSheet.js';
import { t } from '../../i18n/index.js';

function preview(skin) {
  try {
    const frame = buildHero(getWorld('alpha').accent, skin).idle[0];
    const canvas = bitmapToCanvas(frame);
    canvas.className = 'ra-skin-preview';
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  } catch {
    return el('span', { class: 'ra-skin-preview' });
  }
}

/** Why a skin is still locked, in words. */
export function lockText(lock) {
  if (!lock) return '';
  const [kind, n] = String(lock).split(':');
  if (kind === 'tokens') return t('hero.lockTokens', { n });
  if (kind === 'stars') return t('hero.lockStars', { n });
  if (kind === 'boss') return t('hero.lockBoss', { boss: t(`boss.${n}`) });
  if (kind === 'champion') return t('hero.lockChampion');
  return t('hero.lockOther');
}

/** Name + class, shared with the "new hero" dialog before the first game. */
export function HeroFields(save, { idPrefix = 'ra-hero', onChange = null } = {}) {
  const nameInput = el('input', {
    class: 'ra-name-input',
    id: `${idPrefix}-name`,
    type: 'text',
    maxlength: '12',
    autocomplete: 'nickname',
    spellcheck: 'false',
    placeholder: t('hero.namePlaceholder'),
    value: save.data.heroName || ''
  });
  nameInput.addEventListener('change', () => { save.setHeroName(nameInput.value.trim()); onChange?.(); });

  let selected = save.data.chosenClass || CLASSES[0].id;
  const cards = CLASSES.map((cls) => el('button', {
    class: `ra-class-card ${cls.id === selected ? 'selected' : ''}`.trim(),
    type: 'button',
    role: 'radio',
    'aria-checked': cls.id === selected ? 'true' : 'false',
    'aria-label': `${t(`class.${cls.id}.name`)}: ${t(`class.${cls.id}.tagline`)}`,
    title: t(`class.${cls.id}.description`),
    onclick: () => {
      selected = cls.id;
      save.setClass(cls.id);
      cards.forEach((c, i) => {
        const on = CLASSES[i].id === selected;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      onChange?.();
    }
  }, [
    el('span', { class: 'ra-class-icon' }, cls.icon),
    el('span', { class: 'ra-class-name' }, t(`class.${cls.id}.name`)),
    el('span', { class: 'ra-class-tagline' }, t(`class.${cls.id}.tagline`))
  ]));

  const node = el('div', { class: 'ra-hero-fields' }, [
    el('label', { class: 'ra-field-label', for: `${idPrefix}-name` }, t('hero.nameLabel')),
    nameInput,
    el('p', { class: 'ra-class-label', id: `${idPrefix}-class` }, t('hero.classLabel')),
    el('div', { class: 'ra-class-grid', role: 'radiogroup', 'aria-labelledby': `${idPrefix}-class` }, cards)
  ]);
  return {
    node,
    nameInput,
    get name() { return nameInput.value.trim(); },
    get classId() { return selected; }
  };
}

export function Wardrobe(save, { onChange = null } = {}) {
  const balance = el('p', { class: 'ra-wardrobe-balance' });
  const grid = el('div', { class: 'ra-wardrobe-grid' });
  function render() {
    balance.textContent = '';
    balance.append(icon('token'), ` ${t('hero.balance', { tokens: save.tokenBalance(), stars: save.totalStars() })}`);
    grid.textContent = '';
    for (const skin of SKINS) {
      const owned = save.data.skins.owned.includes(skin.id);
      const worn = save.data.skins.equipped === skin.id;
      const lock = owned ? null : save.skinLock(skin.id);
      const name = t(`skin.${skin.id}.name`);
      let action;
      if (worn) action = el('span', { class: 'ra-skin-state' }, [icon('check'), ` ${t('hero.worn')}`]);
      else if (owned) action = el('button', { class: 'ra-btn ra-btn--small', type: 'button', 'aria-label': `${t('hero.wear')}: ${name}`, onclick: () => { save.equipSkin(skin.id); render(); onChange?.(); } }, t('hero.wear'));
      else if (!lock) {
        action = el('button', {
          class: 'ra-btn ra-btn--small ra-btn--primary',
          type: 'button',
          'aria-label': `${t('hero.unlock')}: ${name}`,
          onclick: () => {
            if (save.unlockSkin(skin.id)) {
              save.equipSkin(skin.id);
              showToast(`👕 ${t('hero.newSkin', { name })}`);
              render();
              onChange?.();
            }
          }
        }, skin.price ? [`${t('hero.unlock')} · `, icon('token'), ` ${skin.price}`] : t('hero.unlock'));
      } else action = el('span', { class: 'ra-skin-state ra-skin-state--locked' }, [icon('lock'), ` ${lockText(lock)}`]);
      grid.append(el('div', { class: `ra-skin-card ${worn ? 'worn' : ''} ${!owned && lock ? 'locked' : ''}`.trim() }, [
        preview(skin),
        el('strong', { class: 'ra-skin-name' }, name),
        el('span', { class: 'ra-skin-note' }, t(`skin.${skin.id}.note`)),
        action
      ]));
    }
  }
  render();
  return el('div', { class: 'ra-wardrobe' }, [balance, grid]);
}

export function HeroPage(app) {
  const fields = HeroFields(app.save, { idPrefix: 'ra-hero-page' });
  const node = el('div', { class: 'ra-page ra-page--hero' }, [
    el('h1', { class: 'ra-page-title' }, [icon('shirt'), ` ${t('menu.hero')}`]),
    fields.node,
    el('p', { class: 'ra-hint-line ra-hint-left' }, t('hero.classNote')),
    el('h2', { class: 'ra-section-title' }, t('hero.wardrobe')),
    el('p', { class: 'ra-text' }, t('hero.wardrobeText')),
    Wardrobe(app.save)
  ]);
  return { node, focusTarget: () => fields.nameInput };
}
