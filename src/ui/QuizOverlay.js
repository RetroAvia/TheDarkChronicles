import { el, focusPrimary } from './dom.js';
import { setText } from './icons.js';
import { CATEGORY_META } from '../narrative/quiz.js';
import { t } from '../i18n/index.js';

const KEY_TO_INDEX = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };

/** Between-level trivia/riddle/logic-puzzle screen. Never BLOCKS progress —
 * "Continua" is always available once you've picked an answer, whichever it
 * was — but a wrong answer costs a small score malus (bonusPoints/
 * malusPoints passed in by Game.showQuiz). Keys 1-4 pick an answer. */
export function QuizOverlay({ question, bonusPoints = 250, malusPoints = 100, onAnswer, onContinue, keyboard = false }) {
  let answered = false;
  let left = false;
  const meta = CATEGORY_META[question.category] || CATEGORY_META.trivia;

  const continueOnce = () => {
    if (left) return;
    left = true;
    window.removeEventListener('keydown', onKey);
    onContinue();
  };

  const factEl = el('p', { class: 'ra-quiz-fact', style: 'opacity:0;' }, question.fact);
  const continueBtn = el('button', {
    class: 'ra-btn ra-btn--primary',
    style: 'opacity:0;pointer-events:none;margin-top:14px;',
    onclick: continueOnce
  }, `➡️ ${t('common.continue')}`);

  const resultLabel = el('p', { class: 'ra-quiz-result', style: 'opacity:0;', 'aria-live': 'polite' }, '');

  function choose(i) {
    if (answered) return;
    answered = true;
    const isCorrect = i === question.correct;

    answerButtons.forEach((b, j) => {
      b.classList.add('disabled');
      b.setAttribute('aria-disabled', 'true');
      if (j === question.correct) b.classList.add('correct');
      else if (j === i) b.classList.add('wrong');
    });

    setText(resultLabel, isCorrect
      ? `✅ ${t('quiz.right', { n: bonusPoints })}`
      : `❌ ${t('quiz.wrong', { n: malusPoints })}`);
    resultLabel.classList.add(isCorrect ? 'good' : 'bad');
    resultLabel.style.opacity = '1';
    factEl.style.opacity = '1';
    continueBtn.style.opacity = '1';
    continueBtn.style.pointerEvents = 'auto';

    onAnswer(isCorrect);
    focusPrimary(continueBtn, keyboard);
  }

  const answerButtons = question.answers.map((text, i) => el('button', {
    class: 'ra-quiz-answer',
    type: 'button',
    onclick: () => choose(i)
  }, [el('span', { class: 'ra-quiz-key', 'aria-hidden': 'true' }, String(i + 1)), text]));

  function onKey(e) {
    if (!node.isConnected) { window.removeEventListener('keydown', onKey); return; }
    const idx = KEY_TO_INDEX[e.code];
    if (idx !== undefined && idx < answerButtons.length && !answered) { e.preventDefault?.(); choose(idx); return; }
    if (answered && (e.code === 'Enter' || e.code === 'NumpadEnter') && e.target?.tagName !== 'BUTTON') continueOnce();
  }
  // on the next tick: the key that opened this screen must not also act on it
  setTimeout(() => { if (!left && node.isConnected) window.addEventListener('keydown', onKey); }, 0);

  const panel = el('div', { class: 'ra-panel ra-quiz-panel' }, [
    el('p', { class: 'ra-eyebrow' }, `${meta.icon} ${t(`quiz.cat.${question.category}`)}`),
    el('h2', { class: 'ra-quiz-question' }, question.question),
    el('div', { class: 'ra-quiz-answers' }, answerButtons),
    resultLabel,
    factEl,
    continueBtn
  ]);

  const node = el('div', { class: 'ra-screen', 'data-nav': 'spatial' }, panel);
  focusPrimary(answerButtons[0], keyboard);
  return node;
}
