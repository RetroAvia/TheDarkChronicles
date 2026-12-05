// Menu → Rewards: the discount codes earned (copy, send by email), the ones
// still waiting for the server, and how the rewards work.
import { el, copyText } from '../dom.js';
import { icon } from '../icons.js';
import { showToast } from '../Toast.js';
import { REWARD_EMAIL, INSTAGRAM_URL, INSTAGRAM_HANDLE, RETROAVIA_LAB_URL, buildRewardMailto, getRewardInfo } from '../../rewards/rewards.js';
import { REWARD_TIERS } from '../../rewards/tiers.js';
import { t } from '../../i18n/index.js';

const ORDER = ['midpoint', 'final'];

export function RewardsPage(app) {
  const { save } = app;
  const list = el('div', { class: 'ra-codes2' });

  function render() {
    list.textContent = '';
    const pending = save.getPendingRewards();
    let any = false;
    for (const tier of ORDER) {
      const info = REWARD_TIERS[tier];
      const code = save.getRewardCode(tier);
      const waiting = !code && pending[tier];
      const { discount, minimum } = getRewardInfo(info.level);
      const head = el('div', { class: 'ra-code-main' }, [
        el('span', { class: 'ra-code-tier' }, t('rewards.tier', { discount, minimum, level: info.level })),
        el('span', { class: 'ra-code-value' }, code || (waiting ? t('rewards.waiting') : t('rewards.lockedCode', { level: info.level })))
      ]);
      const actions = [];
      if (code) {
        any = true;
        actions.push(
          el('button', {
            class: 'ra-code-action', type: 'button', 'aria-label': t('rewards.copyCode', { code }),
            onclick: async () => showToast((await copyText(code)) ? `✅ ${t('rewards.copied')}` : t('rewards.copyFailed'))
          }, [icon('copy')]),
          el('a', {
            class: 'ra-code-action', href: buildRewardMailto({ code, discount, minimum, heroName: save.data.heroName, level: info.level }),
            'aria-label': t('rewards.emailCode', { code })
          }, [icon('mail')])
        );
      } else if (waiting) {
        any = true;
        const btn = el('button', {
          class: 'ra-code-action ra-code-action--wide', type: 'button',
          onclick: async () => {
            btn.disabled = true;
            btn.textContent = '…';
            const got = await app.claim(tier);
            if (!list.isConnected) return;
            if (got) { showToast(`🎁 ${t('rewards.generated')}`); render(); }
            else { showToast(t('rewards.serverDown')); btn.disabled = false; btn.textContent = t('rewards.generate'); }
          }
        }, t('rewards.generate'));
        actions.push(btn);
      }
      list.append(el('div', { class: `ra-code-row ${code ? '' : waiting ? 'ra-code-row--pending' : 'ra-code-row--locked'}`.trim() }, [
        el('span', { class: 'ra-code-icon', 'aria-hidden': 'true' }, [icon(code ? 'gift' : waiting ? 'hourglass' : 'lock')]),
        head,
        actions.length ? el('div', { class: 'ra-code-actions' }, actions) : null
      ]));
    }
    return any;
  }
  const hasAny = render();

  const copyAddress = el('button', {
    class: 'ra-link-btn', type: 'button',
    onclick: async () => showToast((await copyText(REWARD_EMAIL)) ? `✅ ${t('rewards.addressCopied', { email: REWARD_EMAIL })}` : REWARD_EMAIL)
  }, REWARD_EMAIL);

  const node = el('div', { class: 'ra-page ra-page--rewards' }, [
    el('h1', { class: 'ra-page-title' }, [icon('gift'), ` ${t('rewards.title')}`]),
    el('p', { class: 'ra-text' }, t('rewards.intro')),
    list,
    el('h2', { class: 'ra-section-title' }, t('rewards.howTitle')),
    el('ol', { class: 'ra-steps' }, [
      el('li', {}, t('rewards.step1')),
      el('li', {}, [t('rewards.step2a'), ' ', copyAddress, ' ', t('rewards.step2b')]),
      el('li', {}, t('rewards.step3'))
    ]),
    el('p', { class: 'ra-hint-line ra-hint-left' }, hasAny ? t('rewards.keep') : t('rewards.none')),
    el('a', { class: 'ra-menu-social', href: RETROAVIA_LAB_URL, target: '_blank', rel: 'noopener noreferrer' }, [icon('sparkle'), ` ${t('rewards.lab')}`]),
    el('a', { class: 'ra-menu-social', href: INSTAGRAM_URL, target: '_blank', rel: 'noopener noreferrer' }, [icon('camera'), ` ${t('rewards.instagram', { handle: `@${INSTAGRAM_HANDLE}` })}`])
  ]);
  return { node, focusTarget: () => node.querySelector('.ra-code-action') || copyAddress };
}
