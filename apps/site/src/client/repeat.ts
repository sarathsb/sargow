/** The mistake book, playable. Same steps as the app: a right answer moves the question on, a wrong one sends it back. */
export function mistakeBook(done: () => void) {
  const box = document.querySelector<HTMLElement>('.repeat');
  if (!box) return;
  const words = JSON.parse(box.dataset.words ?? '{}') as { ask: string; after: string[]; back: string };
  const stages = [...box.querySelectorAll('li')];
  const [right, wrong, again] = box.querySelectorAll<HTMLButtonElement>('button');
  const status = box.querySelector('[role=status]')!;
  let stage = 0;
  const show = (message: string) => {
    stages.forEach((item, index) => { item.classList.toggle('passed', index < stage); item.toggleAttribute('aria-current', index === stage); });
    const finished = stage === stages.length - 1;
    right.hidden = wrong.hidden = finished;
    again.hidden = !finished;
    status.textContent = message;
  };
  right.addEventListener('click', () => {
    stage += 1;
    show(words.after[stage - 1]);
    if (stage === stages.length - 1) { again.focus(); done(); }
  });
  // A wrong answer is asked again tomorrow, and needs the whole run of right answers from there.
  wrong.addEventListener('click', () => { stage = 0; show(words.back); });
  again.addEventListener('click', () => { stage = 0; show(words.ask); right.focus(); });
  box.querySelector<HTMLElement>('.repeat-play')!.hidden = false;
  show(words.ask);
}
