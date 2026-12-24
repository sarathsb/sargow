import { useEffect, useState } from 'react';
import { Download, LockKeyhole, MoveRight } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, segment } from './api';
import { ContentReviews } from './content-reviews';
import { secureUrl, useCopy, useData, useResource } from './data';
import { SaveOfflinePdf } from './downloads';
import { ReadAloud } from './read-aloud';
import { RichText } from './rich-text';
import type { ConceptMap, Material, MaterialAccess } from './types';
import { BookmarkButton, Empty, ErrorState, Loading, PageHeading, PendingState } from './ui';

export function MaterialPage() {
  const { id = '' } = useParams();
  const material = useResource<Material>(`/study-materials/${segment(id)}`);
  const access = useResource<MaterialAccess>(`/study-materials/${segment(id)}/access`, Boolean(material.data));
  const copy = useCopy();
  const item = material.data;
  const locked = [material.error, access.error].some((error) => error instanceof ApiError && error.status === 403 && item?.isPremium !== false);
  const back = item?.exam?.slug && item.topic?.id
    ? { to: `/chapter/${segment(item.exam.slug)}/${segment(item.topic.id)}`, label: copy(item.topic.name, 'Chapter') }
    : { to: '/learn/library', label: 'Study materials' };

  return <>
    <PageHeading title={item ? copy(item.title) : 'Study material'} subtitle={copy(item?.description)} back={back}
      action={item && <BookmarkButton id={item.id} type="MATERIAL" title={item.title} />} />
    {locked ? <Empty icon={LockKeyhole} title="Premium material" detail="This resource is included in a Premium plan."
      action={<Link to="/premium" className="button">View Premium plans</Link>} /> : <>
      <PendingState result={material} />
      {item && <PendingState result={access} />}
    </>}
    {access.data?.delivery === 'text' && <article className="card block">
      {copy(access.data.body) && <ReadAloud value={copy(access.data.body)} />}
      <RichText value={copy(access.data.body, 'This note is empty.')} />
    </article>}
    {access.data?.delivery === 'map' && <MapReader map={access.data.conceptMap} />}
    {access.data?.delivery === 'embed' && <Interactive url={access.data.url} title={copy(item?.title, 'Activity')} />}
    {access.data?.delivery === 'file' && <FileReader access={access.data} id={id} title={copy(item?.title, 'Study resource')} renew={() => { void access.refetch(); }} />}
    {item && access.data && !locked && <ContentReviews key={item.id} entityId={item.id} entityType="MATERIAL" />}
  </>;
}

function MapReader({ map }: { map: ConceptMap }) {
  const copy = useCopy();
  const labels = new Map(map.nodes.map((node) => [node.id, copy(node.label)]));
  return <article className="card block">
    <h2>Concept map</h2>
    <div className="map-board">{map.nodes.map((node) => <span key={node.id} className="tag">{labels.get(node.id)}</span>)}</div>
    <div className="map-board">{map.edges.map((edge, index) => (
      <div key={index} className="map-edge"><strong>{labels.get(edge.from)}</strong><span>{copy(edge.label)}</span>
        <MoveRight size={17} aria-label="towards" /><strong>{labels.get(edge.to)}</strong></div>
    ))}</div>
  </article>;
}

function Interactive({ url, title }: { url: string; title: string }) {
  const address = secureUrl(url);
  if (!address) return <Empty title="Activity link unavailable" />;
  return <article className="card block">
    <a className="button secondary" href={address} target="_blank" rel="noreferrer">Open activity in a new tab</a>
    {new URL(address).origin !== window.location.origin && <iframe className="resource-frame" title={title} src={address} sandbox="allow-scripts allow-same-origin allow-forms" referrerPolicy="no-referrer" />}
  </article>;
}

function FileReader({ access, id, title, renew }: {
  access: Extract<MaterialAccess, { delivery: 'file' }>; id: string; title: string; renew: () => void;
}) {
  const { api } = useData();
  const [file, setFile] = useState<{ url: string } | { error: unknown } | null>(null);
  const [retry, setRetry] = useState(0);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setFile(null);
    setMediaError(false);
    if (!access.requiresAuth) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void api.file(`/study-materials/${segment(id)}/file`, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setFile({ url: objectUrl });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFile({ error });
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [access, api, id, retry]);

  if (file && 'error' in file) return <ErrorState error={file.error} retry={() => setRetry(retry + 1)} />;
  const url = access.requiresAuth ? (file && 'url' in file ? file.url : null) : secureUrl(access.url);
  if (!url) return access.requiresAuth ? <Loading label="Opening the resource…" /> : <Empty title="File link unavailable" />;
  return <article className="card block">
    <div className="button-row">
      <a href={url} className="button secondary" download={access.requiresAuth ? (access.fileName ?? 'study-resource') : undefined}
        target={access.requiresAuth ? undefined : '_blank'} rel="noreferrer">
        <Download size={17} />{access.requiresAuth ? 'Download file' : 'Open file in a new tab'}
      </a>
      {!access.requiresAuth && <button className="button secondary" type="button" onClick={renew}>Refresh file link</button>}
    </div>
    {access.mimeType === 'application/pdf' && <SaveOfflinePdf id={id} title={title} url={url} fileName={access.fileName ?? 'study-resource.pdf'} />}
    {mediaError && <p className="muted" role="status">The browser couldn’t display this file. Use the file link above.</p>}
    {access.mimeType === 'video/mp4' && <video className="video-player" controls playsInline src={url} aria-label={title} onError={() => setMediaError(true)} />}
    {access.mimeType.startsWith('image/') && <img className="resource-image" src={url} alt={title} onError={() => setMediaError(true)} />}
    {access.mimeType === 'application/pdf' && <iframe className="resource-frame" src={url} title={title} sandbox="" referrerPolicy="no-referrer" />}
  </article>;
}
