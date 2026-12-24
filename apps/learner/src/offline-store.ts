import { readTokens } from './api';
import { useData, useProfile } from './data';
import type { Answer, Localized, Question, Quiz } from './types';

type DownloadBase = { owner: string; id: string; expiresAt: string };
export type OfflinePack = {
  packId: string;
  expiresAt: string;
  quiz: Quiz;
  questions: Question[];
};
export type OfflineRun = { startedAt: string; answers: Answer[]; finishedAt?: string };
export type SavedQuiz = DownloadBase & OfflinePack & { kind: 'quiz'; run?: OfflineRun; attemptId?: string };
export type SavedPdf = DownloadBase & { kind: 'pdf'; title: Localized; fileName: string; blob: Blob };
export type DownloadItem = SavedQuiz | SavedPdf;

const storeName = 'downloads';
let opening: Promise<IDBDatabase> | undefined;

export function useOfflineOwner() {
  const { preview } = useData();
  const profile = useProfile();
  if (preview) return undefined;
  if (profile.data?.id) return profile.data.id;
  try {
    const token = readTokens()?.accessToken.split('.')[1] ?? '';
    const { sub } = JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string };
    return typeof sub === 'string' ? sub : undefined;
  } catch {
    return undefined;
  }
}

function openDownloads() {
  if (!opening) opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser cannot save study downloads.'));
      return;
    }
    const request = window.indexedDB.open('sargow.learner.offline', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: ['owner', 'kind', 'id'] }).createIndex('owner', 'owner');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

function complete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Could not save study downloads.'));
  });
}

async function read<T>(query: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDownloads();
  return new Promise<T>((resolve, reject) => {
    const request = query(db.transaction(storeName, 'readonly').objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listDownloads(owner: string): Promise<DownloadItem[]> {
  const db = await openDownloads();
  const tx = db.transaction(storeName, 'readwrite');
  const done = complete(tx);
  const items: DownloadItem[] = [];
  const request = tx.objectStore(storeName).index('owner').openCursor(owner);
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    const item = cursor.value as DownloadItem;
    if (item.kind === 'pdf' && expired(item)) cursor.delete();
    else items.push(item);
    cursor.continue();
  };
  await done;
  return items;
}

export function getQuiz(owner: string, id: string): Promise<SavedQuiz | undefined> {
  return read((data) => data.get([owner, 'quiz', id]));
}

export async function saveDownload(item: DownloadItem) {
  const db = await openDownloads();
  const tx = db.transaction(storeName, 'readwrite');
  const done = complete(tx);
  tx.objectStore(storeName).put(item);
  await done;
}

export async function removeDownload(item: DownloadItem) {
  const db = await openDownloads();
  const tx = db.transaction(storeName, 'readwrite');
  const done = complete(tx);
  tx.objectStore(storeName).delete([item.owner, item.kind, item.id]);
  await done;
}

export async function changeQuiz(owner: string, id: string, mutate: (quiz: SavedQuiz) => SavedQuiz) {
  const db = await openDownloads();
  const tx = db.transaction(storeName, 'readwrite');
  const done = complete(tx);
  const store = tx.objectStore(storeName);
  const request = store.get([owner, 'quiz', id]);
  let item: SavedQuiz | undefined;
  request.onsuccess = () => {
    if (!request.result) return;
    item = mutate(request.result as SavedQuiz);
    store.put(item);
  };
  await done;
  return item;
}

export function expired(item: DownloadItem) {
  return Date.parse(item.expiresAt) <= Date.now();
}

export async function prepareOfflinePage() {
  if (import.meta.env.DEV) return;
  if (!('serviceWorker' in navigator)) throw new Error('This browser cannot open the study space offline.');
  const registration = await navigator.serviceWorker.register(new URL('learner-offline.js', document.baseURI));
  if (registration.active) return;
  const worker = registration.installing ?? registration.waiting;
  if (!worker) throw new Error('Could not prepare the study space for offline use.');
  await new Promise<void>((resolve, reject) => {
    function ready() {
      if (worker?.state === 'activated') resolve();
      if (worker?.state === 'redundant') reject(new Error('Could not prepare the study space for offline use.'));
    }
    worker.addEventListener('statechange', ready);
    ready();
  });
}
