// "Share": the picture of a result (render/shareCard.js) in two formats,
// shared through the phone's own share sheet (Instagram stories, WhatsApp…)
// where the browser allows it, or downloaded as a PNG.
import { el, mount, asDialog } from './dom.js';
import { icon } from './icons.js';
import { showToast } from './Toast.js';
import { renderShareCard } from '../render/shareCard.js';
import { formatSeconds } from './Results.js';
import { levelName, levelSubtitle } from './menu/PlayPage.js';
import { SITE_HOST, SITE_URL } from '../site.js';
import { INSTAGRAM_HANDLE } from '../rewards/rewards.js';
import { t, ordinal } from '../i18n/index.js';
import { track } from '../utils/analytics.js';

function toBlob(canvas) {
  return new Promise((resolve) => {
    if (canvas.toBlob) canvas.toBlob((b) => resolve(b), 'image/png');
    else resolve(null);
  });
}

/** The texts on the picture, in the current language. */
export function cardLines({ level, result, rank, heroName }) {
  const complete = !!result.complete;
  const time = formatSeconds(complete ? result.gameTime : result.time);
  return {
    presents: t('title.presents').toUpperCase(),
    title: 'THE DARK CHRONICLES',
    name: complete ? t('share.cardComplete') : levelName(level).toUpperCase(),
    subtitle: complete ? '' : levelSubtitle(level),
    label: complete ? t('complete.time').toUpperCase() : t('share.cardDone'),
    time,
    badge: !complete && result.newRecord ? t('share.cardRecord') : complete ? `${result.stars}/${result.maxStars} ${t('share.cardStars')}` : '',
    rank: rank ? t('share.cardRank', { rank: ordinal(rank) }) : '',
    challenge: t('share.cardChallenge'),
    play: t('share.cardPlay'),
    url: SITE_HOST,
    handle: `@${INSTAGRAM_HANDLE}`,
    hero: (heroName || t('common.explorer')).toUpperCase()
  };
}

export function ShareModal({ painter, skin, heroName, level, result, rank = null, keyboard = false }) {
  let format = 'story';
  let current = null; // { blob, url }
  const img = el('img', { class: 'ra-share-preview', alt: t('share.alt') });
  const complete = !!result.complete;
  const key = complete ? 'omega' : level.key;
  const stars = complete ? [true, true, true] : result.stars;

  async function draw() {
    const canvas = renderShareCard({ painter, format, key, skin, lines: cardLines({ level, result, rank, heroName }), stars });
    const blob = await toBlob(canvas);
    if (current?.url) URL.revokeObjectURL(current.url);
    current = blob ? { blob, url: URL.createObjectURL(blob) } : { blob: null, url: canvas.toDataURL('image/png') };
    img.src = current.url;
    img.className = `ra-share-preview ra-share-preview--${format}`;
    download.href = current.url;
    download.download = `the-dark-chronicles-${complete ? 'finale' : level.key}-${format}.png`;
  }

  const shareText = () => (complete
    ? t('share.textComplete')
    : t('share.text', { level: levelName(level), time: formatSeconds(result.time) }));

  const formatBtns = [['story', t('share.story')], ['square', t('share.square')]].map(([id, label]) => el('button', {
    class: `ra-choice ${id === format ? 'selected' : ''}`.trim(), type: 'button', role: 'radio', 'aria-checked': id === format ? 'true' : 'false',
    onclick: () => {
      format = id;
      formatBtns.forEach((b, i) => { const on = i === (id === 'story' ? 0 : 1); b.classList.toggle('selected', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
      draw();
    }
  }, label));

  const shareBtn = el('button', {
    class: 'ra-btn ra-btn--primary', type: 'button',
    onclick: async () => {
      if (!current?.blob) return;
      const file = new File([current.blob], download.download, { type: 'image/png' });
      const data = { files: [file], text: `${shareText()} ${SITE_URL}`, title: 'The Dark Chronicles' };
      try {
        if (navigator.canShare?.(data)) {
          await navigator.share(data);
          track('share', { format });
          showToast(`📤 ${t('share.shared')}`);
        } else {
          download.click();
        }
      } catch { /* the player closed the share sheet */ }
    }
  }, [icon('share'), ` ${t('share.share')}`]);
  const canShareFiles = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof File === 'function';
  if (!canShareFiles) shareBtn.hidden = true;

  const download = el('a', {
    class: `ra-btn ${canShareFiles ? 'ra-btn--ghost' : 'ra-btn--primary'} ra-btn--link`, href: '#',
    onclick: () => { track('share_download', { format }); showToast(`📥 ${t('share.saved')}`); }
  }, [icon('download'), ` ${t('share.download')}`]);
  const closeBtn = el('button', { class: 'ra-btn ra-btn--ghost ra-btn--quiet', type: 'button', onclick: () => close() }, t('common.close'));

  const panel = el('div', { class: 'ra-panel ra-panel--share' }, [
    el('h2', { class: 'ra-title' }, [icon('share'), ` ${t('share.title')}`]),
    el('p', { class: 'ra-text' }, t('share.intro')),
    el('div', { class: 'ra-choices ra-share-formats', role: 'radiogroup', 'aria-label': t('share.title') }, formatBtns),
    el('div', { class: 'ra-share-frame' }, img),
    el('div', { class: 'ra-row ra-row--wrap' }, [shareBtn, download]),
    closeBtn
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--over', 'data-nav': 'spatial' }, panel);
  mount(node);
  const close = asDialog(node, {
    label: t('share.title'),
    keyboard,
    initial: canShareFiles ? shareBtn : download,
    onClose: () => { if (current?.url?.startsWith('blob:')) URL.revokeObjectURL(current.url); }
  });
  draw();
  return node;
}
