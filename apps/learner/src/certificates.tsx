import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { segment } from './api';
import { dateLabel, useCopy, useData, useResource } from './data';
import { ShareButton } from './share';
import type { Localized } from './types';
import { Empty, PageHeading, PendingState, SignInPrompt } from './ui';

interface Certificate {
  id: string; code: string; title: Localized; detail: Localized; issuedAt: string; verifyUrl: string;
}

export function Certificates() {
  const { preview } = useData();
  const copy = useCopy();
  const result = useResource<Certificate[]>('/me/certificates', !preview);
  return <>
    <PageHeading title="Certificates" subtitle="Anyone can check a certificate by scanning its QR code or opening its link."
      back={{ to: '/progress', label: 'My progress' }} />
    {preview ? <SignInPrompt icon={ScrollText} title="Sign in to see your certificates" /> : <PendingState result={result} />}
    {result.data && (result.data.length ? <div className="tile-grid">{result.data.map((item) => (
      <article className="card block" key={item.id}>
        <h2>{copy(item.title)}</h2>
        <p>{copy(item.detail)}</p>
        <p className="muted">Awarded {dateLabel(item.issuedAt)} · {item.code}</p>
        <CertificateQr code={item.code} />
        <div className="button-row">
          <a className="button secondary" href={item.verifyUrl} target="_blank" rel="noreferrer">Open certificate</a>
          <ShareButton text={`My Sargow certificate: ${copy(item.title)}. Check it: ${item.verifyUrl}`} />
        </div>
      </article>
    ))}</div> : <Empty icon={ScrollText} title="No certificates yet" detail="Win your weekly league or reach the Diamond tier to earn one." />)}
  </>;
}

/** Fetched rather than linked: the API's resource policy stops other sites embedding its images. */
function CertificateQr({ code }: { code: string }) {
  const { api } = useData();
  const path = `/public/certificates/${segment(code)}/qr.png`;
  const image = useQuery({ queryKey: [path], queryFn: ({ signal }) => api.file(path, signal), staleTime: Infinity });
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!image.data) return;
    const next = URL.createObjectURL(image.data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image.data]);
  if (image.error) return <p className="muted">The QR code could not be loaded. The link below still works.</p>;
  return url ? <img className="certificate-qr" src={url} width="150" height="150" alt={`QR code to check certificate ${code}`} /> : null;
}
