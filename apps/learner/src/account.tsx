import { useState, type FormEvent } from 'react';
import { Baby, Bell, CreditCard, Download, Gift, GraduationCap, Headphones, Laptop, Link2, Plus, Settings2, Sparkles, Trash2, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CareSettings } from './care';
import { CheckoutButton, type CheckoutOrder } from './checkout';
import { FamilyConsent, useRoles } from './family-views';
import { Avatar, avatars } from './avatar';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { segment } from './api';
import { dateLabel, dateTime, rupees, secureUrl, useCopy, useData, useProfile, useResource } from './data';
import type { Localized, Plan, Preferences, Profile, Subscription, Track, Page } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

export function Settings() {
  const { preview } = useData();
  const profile = useProfile();
  const prefs = useResource<Preferences>('/users/me/preferences', Boolean(profile.data));
  const managed = useRoles().data?.managed;
  return <>
    <PageHeading title="Settings" subtitle="Manage your Sargow account and study preferences." />
    <PendingState result={profile} />
    {profile.data && <PendingState result={prefs} />}
    <div className="two-column settings-columns">
      {profile.data && <ProfileForm profile={profile.data} />}
      {prefs.data && <PreferenceForm preferences={prefs.data} />}
    </div>
    <CareSettings />
    <div className="card list">
      {!managed && <>
        <Link className="list-row" to="/family"><IconTile icon={UsersRound} tone="teal" /><div><strong>Family</strong><small>Manage parent and guardian links.</small></div></Link>
        <Link className="list-row" to="/family/children"><IconTile icon={Baby} tone="purple" /><div><strong>Child profiles</strong><small>Add a young child and open their profile with your PIN.</small></div></Link>
        <Link className="list-row" to="/invite"><IconTile icon={Gift} tone="warm" /><div><strong>Invite friends</strong><small>Share your code and earn free Premium days.</small></div></Link>
      </>}
      <Link className="list-row" to="/premium"><IconTile icon={Sparkles} tone="purple" /><div><strong>Premium</strong><small>View plans and subscription status.</small></div></Link>
      <Link className="list-row" to="/payments"><IconTile icon={CreditCard} /><div><strong>Payment history</strong><small>See payments and download receipts.</small></div></Link>
      <Link className="list-row" to="/notification-preferences"><IconTile icon={Bell} /><div><strong>Notification preferences</strong><small>Choose your reminders and quiet hours.</small></div></Link>
      <Link className="list-row" to="/support"><IconTile icon={Headphones} /><div><strong>Support</strong><small>Send a support request to Sargow.</small></div></Link>
      {!preview && !managed && <>
        <Link className="list-row" to="/devices"><IconTile icon={Laptop} /><div><strong>Signed-in devices</strong><small>Review and sign out of active sessions.</small></div></Link>
        <Link className="list-row" to="/delete-account"><IconTile icon={Trash2} /><div><strong>Delete account</strong><small>Request permanent account removal.</small></div></Link>
      </>}
    </div>
  </>;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { api } = useData();
  const queries = useQueryClient();
  const save = useMutation({
    mutationFn: (displayName: string) => api.request('/users/me', { method: 'PATCH', body: { displayName } }),
    onSuccess: () => Promise.all(['/users/me', '/home'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('displayName') ?? '').trim();
    if (name) save.mutate(name);
  }}>
    <IconTile icon={Settings2} />
    <h2>Profile</h2>
    <label className="field"><span>Display name</span><input name="displayName" defaultValue={profile.displayName ?? ''} required maxLength={80} /></label>
    {profile.email && <p className="muted">{profile.email}</p>}
    {profile.phone && <p className="muted">{profile.phone}</p>}
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Profile saved.</p>}
    <div><button className="button" type="submit" disabled={save.isPending}>Save profile</button></div>
  </form>;
}

function PreferenceForm({ preferences }: { preferences: Preferences }) {
  const { api, preview } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const exams = useResource<Page<Track>>('/exams?limit=100');
  const save = useMutation({
    mutationFn: (body: object) => api.request('/users/me/preferences', { method: 'PATCH', body }),
    onSuccess: () => Promise.all(['/users/me', '/users/me/preferences', '/home', '/me/roles']
      .map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const year = fields.get('birthYear');
    const exam = fields.get('preferredExam');
    const existing = preferences.preferredExamIds ?? [];
    const avatar = fields.get('avatar');
    save.mutate({
      dailyStudyTargetMin: Number(fields.get('target')),
      preferMalayalam: fields.get('language') === 'ml',
      streakReminders: fields.has('streakReminders'),
      onboardingCompleted: true,
      ...(typeof avatar === 'string' && (avatar || null) !== (preferences.avatar ?? null) ? { avatar: avatar || null } : {}),
      ...(year && preferences.birthYear == null ? { birthYear: Number(year) } : {}),
      ...(!preview && exams.data && typeof exam === 'string' && exam !== (existing[0] ?? '') ? {
        preferredExamIds: exam ? [exam, ...existing.filter((id) => id !== exam && id !== existing[0])] : [],
      } : {}),
    });
  }

  return <form className="card form-card" onSubmit={submit}>
    <IconTile icon={GraduationCap} tone="purple" />
    <h2>Study preferences</h2>
    <label className="field"><span>Daily study target (minutes)</span><input name="target" type="number" min={5} max={480} required defaultValue={preferences.dailyStudyTargetMin} /></label>
    <label className="field"><span>Preferred content language</span>
      <select name="language" defaultValue={preferences.preferMalayalam ? 'ml' : 'en'}>
        <option value="en">English</option><option value="ml">Malayalam · മലയാളം</option>
      </select>
    </label>
    {!preview && exams.data && <label className="field"><span>Preferred course</span>
      <select name="preferredExam" defaultValue={preferences.preferredExamIds?.[0] ?? ''}>
        <option value="">No preference</option>
        {preferences.preferredExamIds?.[0] && !exams.data.items.some((exam) => exam.id === preferences.preferredExamIds?.[0])
          && <option value={preferences.preferredExamIds[0]}>Currently selected course</option>}
        {exams.data.items.map((exam) => <option key={exam.id} value={exam.id}>{copy(exam.name, exam.slug)}</option>)}
      </select>
    </label>}
    {!preview && <label className="field"><span>Year of birth</span>
      <input name="birthYear" type="number" min={1900} max={new Date().getFullYear()} placeholder="YYYY"
        defaultValue={preferences.birthYear ?? undefined} readOnly={preferences.birthYear != null} />
      {preferences.birthYear == null && <small className="muted">You can enter this once. Some features depend on your age.</small>}
    </label>}
    <label className="check-field"><input type="checkbox" name="streakReminders" defaultChecked={preferences.streakReminders} />Study streak reminders</label>
    <fieldset className="field avatar-field">
      <legend>Profile avatar</legend>
      <div className="avatar-options">
        <label title="Use initials"><input type="radio" name="avatar" value="" defaultChecked={!avatars.some(([id]) => id === preferences.avatar)}
          aria-label="Use initials" /><Avatar fallback="Aa" /></label>
        {avatars.map(([id]) => <label key={id} title={titleCase(id)}>
          <input type="radio" name="avatar" value={id} defaultChecked={preferences.avatar === id} aria-label={titleCase(id)} />
          <Avatar id={id} />
        </label>)}
      </div>
    </fieldset>
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Preferences saved.</p>}
    <div><button className="button" type="submit" disabled={save.isPending}>Save preferences</button></div>
  </form>;
}

interface Invite { id: string; code: string; expiresAt: string; }
interface FamilyLink {
  id: string; status: string; parentUserId: string;
  parentUser: { displayName: string | null }; studentUser: { displayName: string | null };
}

export function Family() {
  const { api, preview } = useData();
  const profile = useProfile();
  const roles = useRoles();
  const invites = useResource<Invite[]>('/family/invites', !preview);
  const links = useResource<FamilyLink[]>('/family/links', !preview);
  const queries = useQueryClient();
  const edit = useMutation({
    mutationFn: (path: string) => path ? api.request(path, { method: 'DELETE' }) : api.request('/family/invites', { method: 'POST' }),
    onSuccess: () => Promise.all(['/family/invites', '/family/links', '/me/roles'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  return <>
    <PageHeading title="Family" subtitle="Invite a parent or guardian to see your learning progress." back={{ to: '/settings', label: 'Settings' }}
      action={<Link className="button secondary" to="/family/children"><Baby size={17} />Child profiles</Link>} />
    {preview ? <Empty icon={UsersRound} title="Family links are available with an account" action={<Link to="/sign-in" className="button">Sign in</Link>} /> : <>
      <p className="notice">Share the invite with your parent or guardian. They can enter its code below or open the link in the Sargow app.</p>
      {roles.data?.needsBirthYear && <p className="notice">Parents and guardians must add their birth year before confirming consent. <Link to="/settings">Open settings</Link></p>}
      {edit.error && <ErrorState error={edit.error} />}
      <div className="two-column">
        <section>
          <SectionHeading title="Invite links" action={<button className="button" type="button" disabled={edit.isPending}
            onClick={() => edit.mutate('')}><Plus size={16} />New invite</button>} />
          <PendingState result={invites} />
          {invites.data && (invites.data.length ? <div className="stack">{invites.data.map((item) => (
            <InviteCard key={item.id} item={item} busy={edit.isPending} remove={() => edit.mutate(`/family/invites/${segment(item.id)}`)} />
          ))}</div> : <Empty icon={Link2} title="No open invites" />)}
        </section>
        <section>
          <SectionHeading title="Linked family" />
          <PendingState result={links} />
          {links.data && (links.data.length ? <div className="card list">{links.data.map((item) => (
            <div className="list-row" key={item.id}>
              <div><strong>{(item.parentUserId === profile.data?.id ? item.studentUser.displayName : item.parentUser.displayName) || 'Family member'}</strong>
                <small>{titleCase(item.status)}</small></div>
              <button className="button secondary push" type="button" disabled={edit.isPending} onClick={() => {
                if (window.confirm('Remove this family link?')) edit.mutate(`/family/links/${segment(item.id)}`);
              }}>Remove</button>
            </div>
          ))}</div> : <Empty icon={UsersRound} title="No family members linked" />)}
        </section>
      </div>
      <div className="family-consent stack">
        <FamilyConsent />
        {roles.data?.pendingConfirmations.map((link) => <section key={link.linkId} className="stack" aria-label={`Consent for ${link.studentDisplayName || 'learner'}`}>
          <h2>{link.studentDisplayName || 'Learner'}</h2><FamilyConsent linkId={link.linkId} />
        </section>)}
      </div>
    </>}
  </>;
}

function InviteCard({ item, busy, remove }: { item: Invite; busy: boolean; remove: () => void }) {
  const url = `https://sargow.in/join/${segment(item.code)}`;
  const [status, setStatus] = useState('');
  return <div className="card block">
    <h2>{item.code}</h2><p className="muted">Expires {dateTime(item.expiresAt)}</p>
    <label className="field"><span>Invite link</span><input readOnly value={url} /></label>
    <div className="button-row">
      <button className="button secondary" type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setStatus('Invite link copied.'); }
        catch { setStatus('Select and copy the invite link above.'); }
      }}>Copy invite link</button>
      <button className="button secondary" type="button" disabled={busy} onClick={remove}>Revoke invite</button>
    </div>
    {status && <p className="muted" role="status">{status}</p>}
  </div>;
}

const planFeatureLabels: Record<string, Localized> = {
  premiumQuizzes: { en: 'Premium quizzes', ml: 'പ്രീമിയം ക്വിസുകൾ' },
  premiumMaterials: { en: 'Premium notes and PDFs', ml: 'പ്രീമിയം നോട്ടുകളും PDF-കളും' },
  advancedMocks: { en: 'Full mock tests', ml: 'മുഴുവൻ മോക്ക് ടെസ്റ്റുകൾ' },
  analytics: { en: 'Detailed progress reports', ml: 'വിശദമായ പുരോഗതി റിപ്പോർട്ടുകൾ' },
  adFree: { en: 'No ads', ml: 'പരസ്യങ്ങളില്ല' },
};

export function Premium() {
  const { api, preview } = useData();
  const copy = useCopy();
  const plans = useResource<Plan[]>('/subscription/plans');
  const current = useResource<Subscription | null>('/subscription', !preview);
  const queries = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api.request('/subscription/autopay/cancel', { method: 'POST' }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/subscription'] }),
  });
  return <>
    <PageHeading title="Premium" subtitle="Check which plans unlock premium quizzes and study materials."
      action={<Link className="button secondary" to="/payments"><CreditCard size={17} />Payment history</Link>} />
    {!preview && <PendingState result={current} />}
    {current.data && <div className="card block">
      <h2>{copy(current.data.plan.name, 'Your subscription')}</h2>
      <p>{titleCase(current.data.status)}{current.data.status !== 'PENDING' && ` · Until ${dateLabel(current.data.endsAt)}`}</p>
      {current.data.autoRenew && <div><button className="button secondary" type="button" disabled={cancel.isPending} onClick={() => {
        if (window.confirm('Stop automatic renewal for your subscription?')) cancel.mutate();
      }}>Stop automatic renewal</button></div>}
      {cancel.error && <ErrorState error={cancel.error} />}
    </div>}
    <PendingState result={plans} />
    {plans.data && (plans.data.length ? <>
      <div className="tile-grid">{plans.data.map((plan) => {
        const features = (Array.isArray(plan.features) ? plan.features : Object.entries(plan.features ?? {})
          .filter(([key, enabled]) => enabled === true && Object.hasOwn(planFeatureLabels, key)).map(([key]) => planFeatureLabels[key]))
          .map((feature) => copy(feature)).filter(Boolean);
        return <article className="card tile-link" key={plan.id}><IconTile icon={Sparkles} tone="purple" />
          <h2>{copy(plan.name)}</h2><strong>{plan.priceInPaise ? `${rupees(plan.priceInPaise)} / ${plan.interval}` : 'Free'}</strong>
          {plan.description && <p>{copy(plan.description)}</p>}
          {plan.priceInPaise > 0 && plan.durationDays && <small className="muted">{plan.durationDays} days of access per payment</small>}
          {features.length > 0 && <ul className="clean-list">{features.map((feature, index) => <li key={index}>{feature}</li>)}</ul>}
          {!preview && plan.priceInPaise > 0 && (plan.purchasable === false ? <p className="muted">Purchases are currently unavailable.</p>
            : <PlanCheckout plan={plan} hasAutoPay={current.data?.autoRenew === true} />)}
        </article>;
      })}</div>
    </> : <Empty icon={Sparkles} title={preview ? 'Sign in to see Premium plans' : 'No plans available'} action={preview && <Link to="/sign-in" className="button">Sign in</Link>} />)}
  </>;
}

function PlanCheckout({ plan, hasAutoPay }: { plan: Plan; hasAutoPay: boolean }) {
  const { api } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const [couponCode, setCoupon] = useState('');
  const coupon = useMutation({
    mutationFn: (code: string) => api.request<{ code: string }>('/coupons/validate', { method: 'POST', body: { code } }),
  });
  const sync = () => Promise.all(['/subscription', '/payments/mine', '/users/me', '/home'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
  const autoPay = useMutation({
    mutationFn: () => api.request<{ shortUrl: string | null; stub: boolean }>('/subscription/create', {
      method: 'POST', body: { planCode: plan.code, mode: 'AUTOPAY' },
    }),
    onSuccess: sync,
  });
  const mandate = secureUrl(autoPay.data?.shortUrl);
  const isProvider = mandate && /(^|\.)(rzp\.io|razorpay\.com)$/.test(new URL(mandate).hostname);
  return <div className="stack">
    <label className="field"><span>Coupon for one-time payment (optional)</span><input value={couponCode} maxLength={80} onChange={(event) => { setCoupon(event.target.value); coupon.reset(); }} /></label>
    {couponCode.trim() && <div><button type="button" className="button secondary compact" disabled={coupon.isPending}
      onClick={() => coupon.mutate(couponCode.trim())}>{coupon.isPending ? 'Checking…' : 'Check coupon'}</button></div>}
    {coupon.variables === couponCode.trim() && (coupon.error ? <ErrorState error={coupon.error} /> : coupon.data &&
      <p className="muted" role="status">Coupon {coupon.data.code} is active. Checkout checks eligibility and shows the final total.</p>)}
    <CheckoutButton description={copy(plan.name, 'Sargow Premium')} order={(client) => client.request<CheckoutOrder>('/subscription/create', {
      method: 'POST', body: { planCode: plan.code, mode: 'ONE_TIME', ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}) },
    })} onPaid={sync}>Pay once</CheckoutButton>
    {plan.allowAutopay && plan.razorpayPlanId && !hasAutoPay && !autoPay.data && <button className="button secondary" type="button"
      disabled={autoPay.isPending} onClick={() => { if (window.confirm(`Set up automatic renewal for ${rupees(plan.priceInPaise)} per ${plan.interval}?`)) autoPay.mutate(); }}>Set up auto-pay</button>}
    {autoPay.error && <ErrorState error={autoPay.error} />}
    {mandate && isProvider && <a className="button secondary" href={mandate} target="_blank" rel="noreferrer">Approve auto-pay on Razorpay</a>}
    {autoPay.data?.stub && <p className="muted">This test setup does not charge you.</p>}
  </div>;
}

interface Payment {
  id: string; purpose: string; status: string; amountInPaise: number;
  receiptNumber: string | null; paidAt: string | null; createdAt: string;
  planName: Localized; refundedInPaise: number;
}

export function Payments() {
  const { api } = useData();
  const copy = useCopy();
  const list = useResource<Payment[]>('/payments/mine');
  const receipt = useMutation({
    mutationFn: async (id: string) => {
      const blob = await api.file(`/payments/${segment(id)}/receipt.pdf`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sargow-receipt.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  return <>
    <PageHeading title="Payment history" back={{ to: '/premium', label: 'Premium' }} />
    <PendingState result={list} />
    {receipt.error && <ErrorState error={receipt.error} />}
    {list.data && (list.data.length ? <div className="card list">{list.data.map((item) => (
      <div className="list-row" key={item.id}>
        <IconTile icon={CreditCard} /><div><strong>{copy(item.planName, titleCase(item.purpose))}</strong>
          <small>{dateLabel(item.paidAt ?? item.createdAt)} · {rupees(item.amountInPaise)} · {titleCase(item.status)}</small>
          {item.refundedInPaise > 0 && <small>{rupees(item.refundedInPaise)} refunded</small>}</div>
        {item.receiptNumber && <button className="button secondary push" type="button" disabled={receipt.isPending}
          onClick={() => receipt.mutate(item.id)}><Download size={17} />Receipt</button>}
      </div>
    ))}</div> : <Empty icon={CreditCard} title="No payments to show" />)}
  </>;
}
