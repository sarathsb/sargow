/** The three sample questions. Without JavaScript each answer is a native "details" block instead. */
export function answerSheet(finished: (correct: number) => void) {
  const sheet = document.querySelector<HTMLElement>('.sheet');
  if (!sheet) return;
  const questions = [...sheet.querySelectorAll<HTMLFieldSetElement>('.question')];
  const status = sheet.querySelector<HTMLElement>('[role=status]');
  let answered = 0;
  let correct = 0;
  for (const question of questions) {
    const options = [...question.querySelectorAll<HTMLButtonElement>('.option')];
    const why = question.querySelector<HTMLDetailsElement>('.why');
    const answer = Number(question.dataset.answer);
    if (why) why.hidden = true;
    options.forEach((option, index) => option.addEventListener('click', () => {
      if (options.some((item) => item.disabled)) return;
      const right = index === answer;
      option.setAttribute('aria-pressed', 'true');
      if (!right) option.classList.add('wrong');
      options[answer].classList.add('right');
      options.forEach((item) => { item.disabled = true; });
      const verdict = document.createElement('p');
      verdict.className = 'why';
      verdict.setAttribute('role', 'status');
      const strong = document.createElement('strong');
      strong.textContent = `${right ? sheet.dataset.right : sheet.dataset.wrong} `;
      question.append(verdict);
      verdict.append(strong, why?.querySelector('p span')?.textContent ?? '');
      answered++;
      if (right) correct++;
      if (answered === questions.length && status) {
        status.textContent = `${sheet.dataset.score?.replace('{n}', String(correct))} ${status.dataset.default}`;
        finished(correct);
      }
    }));
  }
}
