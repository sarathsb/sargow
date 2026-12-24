import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock3, Download, FileText, RotateCcw, Trash2, Zap } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { segment } from './api';
import { dateLabel, refreshPracticeProgress, useCopy, useData } from './data';
import {
  changeQuiz, expired, getQuiz, listDownloads, prepareOfflinePage, removeDownload, saveDownload, useOfflineOwner,
  type DownloadItem, type OfflinePack, type SavedPdf, type SavedQuiz,
} from './offline-store';
import { AnswerField, cleanKeys } from './question-answer';
import { RichText } from './rich-text';
import type { Localized, Quiz, QuizResult } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState } from './ui';

const downloadKey = (owner: string) => ['offline-downloads', owner];
const quizKey = (owner: string, id: string) => [...downloadKey(owner), id];
const quizPath = (id: string) => `/downloads/quiz/${segment(id)}`;
const resultPath = (quiz: SavedQuiz, attemptId: string) =>
  `/practice/quiz/${segment(quiz.quiz.id)}/attempts/${segment(attemptId)}/review`;

function useDownloads(owner: string | undefined) {
  return useQuery({
    queryKey: downloadKey(owner ?? ''),
    queryFn: () => owner ? listDownloads(owner) : Promise.resolve([]),
    enabled: Boolean(owner),
    networkMode: 'always',
  });
}

export function SaveOfflineQuiz({ quiz }: { quiz: Quiz }) {
  const { api, preview } = useData();
  const owner = useOfflineOwner();
  const queries = useQueryClient();
  const items = useDownloads(owner);
  const saved = items.data?.find((item): item is SavedQuiz => item.kind === 'quiz' && item.quiz.id === quiz.id
    && !item.attemptId && !expired(item));
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!owner) throw new Error('Sign in to save a quiz.');
      await prepareOfflinePage();
      const download = async () => {
        const existing = (await listDownloads(owner)).find((item) =>
          item.kind === 'quiz' && item.quiz.id === quiz.id && !item.attemptId && !expired(item));
        if (existing) return existing.id;
        const pack = await api.request<OfflinePack>(`/quizzes/${segment(quiz.id)}/offline`, { method: 'POST' });
        await saveDownload({ ...pack, kind: 'quiz', id: pack.packId, owner });
        return pack.packId;
      };
      return navigator.locks ? navigator.locks.request(`sargow.offline:${owner}:${quiz.id}`, download) : download();
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: downloadKey(owner ?? ''), exact: true }),
  });
  if (preview || !owner || quiz.isDaily || quiz.closesAt || (quiz.opensAt && Date.parse(quiz.opensAt) > Date.now()) || quiz._count?.questions === 0) return null;
  const packId = save.data ?? saved?.id;
  return <div className="stack">
    {packId ? <div><Link className="button secondary" to={quizPath(packId)}><Download size={17} />Open offline quiz</Link></div>
      : <div><button className="button secondary" type="button" disabled={save.isPending}
        onClick={() => save.mutate()}><Download size={17} />{save.isPending ? 'Saving quiz…' : 'Save quiz offline'}</button></div>}
    {save.error && <ErrorState error={save.error} />}
  </div>;
}

export function SaveOfflinePdf({ id, title, fileName, url }: { id: string; title: Localized; fileName: string; url: string }) {
  const owner = useOfflineOwner();
  const queries = useQueryClient();
  const items = useDownloads(owner);
  const present = items.data?.some((item) => item.kind === 'pdf' && item.id === id && !expired(item));
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!owner) throw new Error('Sign in to save a PDF.');
      await prepareOfflinePage();
      const response = await fetch(url, { credentials: 'omit' });
      if (!response.ok) throw new Error('Could not save this PDF. Refresh the file link and try again.');
      const fetched = await response.blob();
      if (await fetched.slice(0, 5).text() !== '%PDF-') throw new Error('The resource did not return a PDF.');
      const blob = fetched.slice(0, fetched.size, 'application/pdf');
      await saveDownload({
        kind: 'pdf', owner, id, title, fileName, blob,
        expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      });
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: downloadKey(owner ?? ''), exact: true }),
  });
  if (!owner) return null;
  return <div className="stack">
    {present || save.isSuccess ? <div><Link className="button secondary" to="/downloads">Open downloads</Link></div>
      : <div><button className="button secondary" type="button" disabled={save.isPending}
        onClick={() => save.mutate()}>{save.isPending ? 'Saving PDF…' : 'Save PDF offline'}</button></div>}
    {save.error && <ErrorState error={save.error} />}
  </div>;
}

export function Downloads() {
  const owner = useOfflineOwner();
  const items = useDownloads(owner);
  return <>
    <PageHeading title="Downloads" subtitle="Open quizzes and PDFs saved in this browser." />
    {!owner ? <Empty icon={Download} title="Sign in to manage downloads" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={items} />
      {items.data && (items.data.length ? <div className="card list">
        {items.data.map((item) => <DownloadRow key={`${item.kind}/${item.id}`} item={item} />)}
      </div> : <Empty icon={Download} title="No downloads yet" detail="Save a quiz or PDF from its page to open it offline."
        action={<Link className="button secondary" to="/practice">Find a quiz</Link>} />)}
    </>}
  </>;
}

function DownloadRow({ item }: { item: DownloadItem }) {
  const copy = useCopy();
  const queries = useQueryClient();
  const [openPdf, setOpenPdf] = useState(false);
  const remove = useMutation({
    networkMode: 'always',
    mutationFn: () => removeDownload(item),
    onSuccess: async () => {
      if (item.kind === 'quiz') queries.removeQueries({ queryKey: quizKey(item.owner, item.id), exact: true });
      await queries.invalidateQueries({ queryKey: downloadKey(item.owner), exact: true });
    },
  });
  const isExpired = expired(item);
  return <div className="details-body">
    <div className="list-row">
      <IconTile icon={item.kind === 'pdf' ? FileText : Zap} tone={item.kind === 'pdf' ? 'teal' : 'purple'} />
      <div><strong>{copy(item.kind === 'pdf' ? item.title : item.quiz.title)}</strong>
        <small>{item.kind === 'pdf' ? `PDF · Available until ${dateLabel(item.expiresAt)}` : item.attemptId
          ? 'Synced' : isExpired ? 'Expired' : item.run?.finishedAt ? 'Ready to sync'
            : `${item.questions.length} questions · Valid until ${dateLabel(item.expiresAt)}`}</small>
      </div>
      <div className="button-row push">
        {item.kind === 'pdf' ? <button className="button secondary compact" type="button"
          aria-expanded={openPdf} onClick={() => setOpenPdf(!openPdf)}>{openPdf ? 'Close PDF' : 'Open PDF'}</button>
          : item.attemptId ? <Link className="button secondary compact" to={resultPath(item, item.attemptId)}>View results</Link>
            : !isExpired && <Link className="button secondary compact" to={quizPath(item.id)}>{item.run?.finishedAt ? 'Sync attempt' : 'Open quiz'}</Link>}
        <button className="icon-button" type="button" aria-label={`Remove ${copy(item.kind === 'pdf' ? item.title : item.quiz.title)}`}
          disabled={remove.isPending} onClick={() => {
            if (window.confirm('Remove this download from this browser?')) remove.mutate();
          }}><Trash2 size={17} /></button>
      </div>
    </div>
    {remove.error && <ErrorState error={remove.error} />}
    {openPdf && item.kind === 'pdf' && <OfflinePdf item={item} />}
  </div>;
}

function OfflinePdf({ item }: { item: SavedPdf }) {
  const copy = useCopy();
  const [url, setUrl] = useState('');
  useEffect(() => {
    const address = URL.createObjectURL(item.blob);
    setUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [item.blob]);
  if (!url) return null;
  return <div className="stack">
    <div className="button-row">
      <a className="button secondary compact" href={url} target="_blank" rel="noreferrer">Open in a new tab</a>
      <a className="button secondary compact" href={url} download={item.fileName}>Download PDF file</a>
    </div>
    <iframe className="resource-frame" title={copy(item.title)} src={url} sandbox="" />
  </div>;
}

export function OfflineQuiz() {
  const { packId = '' } = useParams();
  const owner = useOfflineOwner();
  const result = useQuery({
    queryKey: quizKey(owner ?? '', packId),
    queryFn: () => owner ? getQuiz(owner, packId).then((item) => item ?? null) : Promise.resolve(null),
    enabled: Boolean(owner && packId),
    networkMode: 'always',
  });
  const copy = useCopy();
  const item = result.data;
  return <>
    <PageHeading title={copy(item?.quiz.title, 'Offline quiz')} back={{ to: '/downloads', label: 'Downloads' }} />
    {!owner ? <Empty icon={Download} title="Sign in to open your download" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={result} />
      {result.data === null && <Empty icon={Download} title="Quiz download unavailable" />}
      {item?.attemptId ? <Empty title="Attempt synced" action={<Link className="button" to={resultPath(item, item.attemptId)}>View results</Link>} />
        : item && (expired(item) ? <Empty title="This quiz pack expired" action={<Link className="button" to={`/practice/quiz/${segment(item.quiz.id)}`}>Open quiz page</Link>} />
          : <OfflineAttempt key={item.id} item={item} />)}
    </>}
  </>;
}

function OfflineAttempt({ item }: { item: SavedQuiz }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState(new Map<string, string[]>());
  const [now, setNow] = useState(Date.now);
  const run = item.run;
  const deadline = run && item.quiz.durationSec
    ? Date.parse(run.startedAt) + item.quiz.durationSec * 1000 : null;
  const timeRemaining = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const ready = Boolean(run?.finishedAt);
  const question = item.questions[index];
  const questionAnswer = question && (drafts.get(question.id) ?? run?.answers.find((answer) => answer.questionId === question.id)?.selectedKeys ?? []);
  const answered = run?.answers.filter((answer) => cleanKeys(answer.selectedKeys).length).length ?? 0;

  async function edit(update: (row: SavedQuiz) => SavedQuiz) {
    const changed = await changeQuiz(item.owner, item.id, update);
    queries.setQueryData(quizKey(item.owner, item.id), changed ?? null);
    void queries.invalidateQueries({ queryKey: downloadKey(item.owner), exact: true });
  }

  const begin = useMutation({
    networkMode: 'always',
    mutationFn: () => edit((row) => row.run ? row : {
      ...row, run: { startedAt: new Date().toISOString(), answers: [] },
    }),
  });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: ({ questionId, selectedKeys }: { questionId: string; selectedKeys: string[] }) => edit((row) => {
      if (!row.run || row.run.finishedAt) return row;
      return {
        ...row, run: { ...row.run, answers: [
          ...row.run.answers.filter((answer) => answer.questionId !== questionId),
          { questionId, selectedKeys: cleanKeys(selectedKeys) },
        ] },
      };
    }),
  });
  const finish = useMutation({
    networkMode: 'always',
    mutationFn: () => edit((row) => {
      if (!row.run || row.run.finishedAt) return row;
      return {
        ...row, run: {
          ...row.run, finishedAt: new Date(Math.min(Date.now(), deadline ?? Infinity)).toISOString(),
        },
      };
    }),
  });
  const sync = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!run?.finishedAt) throw new Error('Finish this quiz before syncing.');
      const result = await api.request<QuizResult>(`/quizzes/offline/${segment(item.id)}/submit`, {
        method: 'POST', body: {
          answers: run.answers,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
          timeTakenSec: Math.floor(Math.max(0, Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000),
        },
      });
      const url = `/quizzes/${segment(item.quiz.id)}/attempts/${segment(result.attempt.id)}/review`;
      queries.setQueryData([url, url], result);
      await edit((row) => ({ ...row, attemptId: result.attempt.id }));
      refreshPracticeProgress(queries);
    },
  });
  const { mutate: finishAttempt } = finish;

  useEffect(() => {
    if (!deadline || ready) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [deadline, ready]);
  useEffect(() => {
    if (timeRemaining === 0 && !ready && !save.isPending && !save.isError && !finish.isPending && !finish.isError) finishAttempt();
  }, [finishAttempt, finish.isError, finish.isPending, ready, save.isError, save.isPending, timeRemaining]);

  if (!run) return <section className="card block">
    <h2>Ready to start</h2>
    <p className="muted">{item.questions.length} questions{item.quiz.durationSec ? ` · ${Math.ceil(item.quiz.durationSec / 60)} min` : ' · Untimed'}</p>
    <p>Finish the quiz on this device, then sync it for your score and answer review.</p>
    {begin.error && <ErrorState error={begin.error} />}
    <div><button className="button" type="button" disabled={begin.isPending || !item.questions.length}
      onClick={() => begin.mutate()}>Start offline quiz</button></div>
  </section>;
  if (ready) return <section className="card block">
    <h2>Answers saved on this device</h2>
    <p>{answered} of {item.questions.length} answered. Connect to the internet to sync your attempt.</p>
    {sync.error && <ErrorState error={sync.error} />}
    <div><button className="button" type="button" disabled={sync.isPending}
      onClick={() => sync.mutate()}><RotateCcw size={17} />{sync.isPending ? 'Syncing…' : 'Sync and view results'}</button></div>
  </section>;
  if (!question) return <Empty title="No questions in this download" />;
  const busy = finish.isPending || timeRemaining === 0;
  const time = timeRemaining === null ? 'Untimed' : `${Math.floor(timeRemaining / 60)}:${String(timeRemaining % 60).padStart(2, '0')}`;
  return <div className="two-column attempt-layout">
    <section className="card block question-card">
      <h2>Question {index + 1} of {item.questions.length}</h2>
      <RichText value={copy(question.stem)} />
      <AnswerField id={question.id} type={question.type} options={question.options} keys={questionAnswer} disabled={busy}
        onChange={(selectedKeys) => {
          setDrafts((previous) => new Map(previous).set(question.id, selectedKeys));
          save.mutate({ questionId: question.id, selectedKeys });
        }} />
      <div className="button-row question-nav">
        <button className="button secondary" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
        <button className="button secondary" type="button" disabled={index + 1 >= item.questions.length}
          onClick={() => setIndex(index + 1)}>Next question</button>
      </div>
    </section>
    <aside className="card block">
      <span className="date-chip attempt-clock"><Clock3 size={17} />{time}</span>
      <p className="muted">{answered} of {item.questions.length} answered</p>
      {save.error && <ErrorState error={save.error} retry={() => { if (save.variables) save.mutate(save.variables); }} />}
      {finish.error && <ErrorState error={finish.error} />}
      <div><button className="button" type="button" disabled={finish.isPending || save.isPending || save.isError} onClick={() => {
        if (timeRemaining === 0 || window.confirm('Finish this offline quiz?')) finish.mutate();
      }}>{finish.isPending ? 'Saving…' : 'Finish quiz'}</button></div>
    </aside>
  </div>;
}
