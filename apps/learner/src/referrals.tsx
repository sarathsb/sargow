import { useState } from 'react';
import { Gift } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useData, useProfile, useResource } from './data';
import { CopyButton, ShareButton } from './share';
import { ErrorState, PageHeading, PendingState, SignInPrompt } from './ui';

interface Referral {
  eligible: boolean; code: string | null; rewardDays: number; maxRewarded: number;
  invited: number; rewarded: number; earnedDays: number; referredBy: boolean; referredRewarded: boolean;
}

export function InviteFriends() {
  const { preview } = useData();
  const profile = useProfile();
  const result = useResource<Referral>('/referrals/me', !preview);
  const info = result.data;
  return <>
    <PageHeading title="Invite friends" back={{ to: '/settings', label: 'Settings' }} />
    {preview ? <SignInPrompt icon={Gift} title="Sign in to invite friends" /> : <PendingState result={result} />}
    {info && !info.eligible && <p className="notice">Invite rewards are for adults. A parent can invite friends and earn free Premium days.
      {profile.data?.preference && profile.data.preference.birthYear == null && <> If you are 18 or older, <Link to="/settings">add your birth year</Link>.</>}</p>}
    {info?.eligible && <div className="two-column">
      <section className="card block">
        <h2>Your invite code</h2>
        <p>You and your friend each get {info.rewardDays} days of Premium when they finish their first quiz. You can earn this for up to {info.maxRewarded} friends.</p>
        {info.code && <>
          <strong className="share-code">{info.code}</strong>
          <div className="button-row"><CopyButton text={info.code} label="Copy code" />
            <ShareButton text={`Join me on Sargow and learn together. Use my code ${info.code} for free Premium days.`} /></div>
        </>}
        <p className="muted">{info.invited} invited · {info.rewarded} rewarded · {info.earnedDays} days earned</p>
      </section>
      <section className="card block">
        {info.referredBy ? <><h2>Your friend’s invite</h2>
          <p>{info.referredRewarded ? `Your friend’s code gave you ${info.rewardDays} free days.` : 'Finish a quiz to get your free days.'}</p></> : <RedeemCode />}
      </section>
    </div>}
  </>;
}

function RedeemCode() {
  const { api } = useData();
  const queries = useQueryClient();
  const [code, setCode] = useState('');
  const redeem = useMutation({
    mutationFn: () => api.request<Referral>('/referrals/redeem', { method: 'POST', body: { code: code.trim() } }),
    onSuccess: (info) => {
      queries.setQueryData(['/referrals/me', '/referrals/me'], info);
      return queries.invalidateQueries({ queryKey: ['/subscription'] });
    },
  });
  return <form className="stack" onSubmit={(event) => { event.preventDefault(); if (!redeem.isPending) redeem.mutate(); }}>
    <h2>Have a friend’s code?</h2>
    <p className="muted">You can use one code, within two weeks of creating your account.</p>
    <label className="field"><span>Friend’s code</span><input required minLength={4} maxLength={16} autoComplete="off" value={code}
      onChange={(event) => { setCode(event.target.value.toUpperCase()); redeem.reset(); }} /></label>
    {redeem.error && <ErrorState error={redeem.error} />}
    <div><button className="button" disabled={redeem.isPending || code.trim().length < 4}>{redeem.isPending ? 'Applying…' : 'Apply code'}</button></div>
  </form>;
}
