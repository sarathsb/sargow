import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { segment } from './api';
import { useCopy, useData } from './data';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { ErrorState } from './ui';

export function isTypedAnswer(type?: string) {
  return type === 'NUMERIC' || type === 'FILL_BLANK';
}

export function cleanKeys(keys: string[]) {
  return keys.map((key) => key.trim()).filter(Boolean);
}

export function AnswerField({ id, type, options, keys, disabled, onChange }: {
  id: string;
  type: string;
  options: { id?: string; key: string; text: Localized }[];
  keys: string[];
  disabled?: boolean;
  onChange: (keys: string[]) => void;
}) {
  const copy = useCopy();
  if (isTypedAnswer(type)) return <label className="field">
    <span>{type === 'NUMERIC' ? 'Your answer (a number)' : 'Type your answer'}</span>
    <input inputMode={type === 'NUMERIC' ? 'decimal' : 'text'} maxLength={200}
      value={keys[0] ?? ''} disabled={disabled} onChange={(event) => onChange([event.target.value])} />
  </label>;
  const multi = type === 'MULTIPLE_CORRECT';
  return <fieldset className="question-options" disabled={disabled}>
    <legend>{multi ? 'Choose all correct options' : 'Choose one option'}</legend>
    {options.map((option) => {
      const selected = keys.includes(option.key);
      return <label className={selected ? 'question-option chosen' : 'question-option'} key={option.id ?? option.key}>
        <input type={multi ? 'checkbox' : 'radio'} name={id} checked={selected} onChange={() => {
          if (!multi) onChange([option.key]);
          else onChange(selected ? keys.filter((key) => key !== option.key) : [...keys, option.key]);
        }} />
        <span className="option-key" aria-hidden>{option.key}</span><span>{copy(option.text)}</span>
      </label>;
    })}
  </fieldset>;
}

export function AnswerKey({ typed, correctAnswer, correctKeys, selectedKeys, options, explanation }: {
  typed: boolean;
  correctAnswer?: string;
  correctKeys: string[];
  selectedKeys: string[];
  options: { id?: string; key: string; text: Localized }[];
  explanation?: Localized;
}) {
  const copy = useCopy();
  return <>
    {typed ? <div className="stack">
      {selectedKeys[0] && <p><strong>Your answer</strong> {selectedKeys[0]}</p>}
      {correctAnswer && <p><strong>Correct answer</strong> {correctAnswer}</p>}
    </div> : <ul className="review-options">{options.map((option) => (
      <li key={option.id ?? option.key}><strong>{option.key}</strong> {copy(option.text)}
        {correctKeys.includes(option.key) && <span className="tag success">Correct answer</span>}
        {selectedKeys.includes(option.key) && <span className="tag">Your answer</span>}
      </li>
    ))}</ul>}
    {explanation && <RichText value={copy(explanation)} />}
  </>;
}

const reportReasons = [
  ['WRONG_ANSWER', 'Wrong answer'],
  ['WRONG_EXPLANATION', 'Wrong explanation'],
  ['TYPO', 'Typo or unclear wording'],
  ['OUTDATED', 'Outdated information'],
  ['BROKEN_CONTENT', 'Broken content'],
  ['OTHER', 'Other'],
];

export function QuestionReport({ questionId }: { questionId: string }) {
  const { api, preview } = useData();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const report = useMutation({
    mutationFn: () => api.request<{ alreadyReported: boolean }>(`/questions/${segment(questionId)}/reports`, {
      method: 'POST', body: { reason, details: details.trim() || undefined },
    }),
  });
  if (preview) return null;
  return <details className="question-report">
    <summary><Flag size={15} aria-hidden />Report this question</summary>
    {report.data ? <p className="muted" role="status">{report.data.alreadyReported ? 'You already reported this question.' : 'Report sent.'}</p>
      : <form className="stack" onSubmit={(event) => { event.preventDefault(); if (reason) report.mutate(); }}>
        <label className="field"><span>Reason</span>
          <select value={reason} onChange={(event) => setReason(event.target.value)} disabled={report.isPending} required>
            <option value="">Choose a reason</option>
            {reportReasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field"><span>Details (optional)</span>
          <textarea value={details} maxLength={500} rows={2} onChange={(event) => setDetails(event.target.value)} disabled={report.isPending} />
        </label>
        {report.error && <ErrorState error={report.error} />}
        <div><button className="button secondary compact" disabled={!reason || report.isPending}>Send report</button></div>
      </form>}
  </details>;
}
