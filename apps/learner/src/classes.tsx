import { useState } from 'react';
import { CalendarDays, GraduationCap, Search, Star, Video } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, segment, withQuery } from './api';
import { CheckoutButton, type CheckoutOrder } from './checkout';
import { dateLabel, dateTime, rupees, secureUrl, useCopy, useData, useResource } from './data';
import { useGroups } from './groups';
import type { Booking, LiveClass, Offering, Page, Tutor } from './types';
import { Empty, ErrorState, FilterGroup, IconTile, PageHeading, Pagination, PendingState, SectionHeading, titleCase } from './ui';

const classTabs = [['live', 'Live classes'], ['tutors', 'Find a tutor'], ['bookings', 'My bookings']] as const;
type ClassTab = typeof classTabs[number][0];

export function Classes() {
  const [params, setParams] = useSearchParams();
  const tab = classTabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'live';
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const scope = params.get('scope') === 'past' ? 'past' : 'upcoming';
  const search = (params.get('search') ?? '').trim().slice(0, 100);
  const kind = ['GROUP', 'WEBINAR'].find((value) => value === params.get('kind'));
  const language = (params.get('language') ?? '').trim().slice(0, 30);
  const catalog = useGroups();
  const level = params.get('level')?.slice(0, 40) || undefined;
  const maxPrice = params.get('maxPrice') ?? '';
  const price = Number(maxPrice);
  const maxPriceInPaise = maxPrice.trim() && price >= 0 && price <= 10000 ? Math.round(price * 100) : undefined;
  const classes = useResource<Page<LiveClass>>(withQuery('/live-classes', { page, search, kind }), tab === 'live');
  const tutors = useResource<Page<Tutor>>(withQuery('/teachers', { page, search, language, level, maxPriceInPaise }), tab === 'tutors');
  const bookings = useResource<Page<Booking>>(withQuery('/bookings/mine', { scope, page }), tab === 'bookings');
  const list = tab === 'live' ? classes : tab === 'tutors' ? tutors : bookings;
  const copy = useCopy();

  return <>
    <PageHeading title="Classes" subtitle="Find a live class, browse tutors and manage your bookings."
      action={<Link className="button secondary" to="/teach">Teach on Sargow</Link>} />
    <FilterGroup items={classTabs} value={tab} label="Class sections" onChange={(next: ClassTab) => setParams({ tab: next })} />
    {tab !== 'bookings' && <form className="card form-card" key={[tab, search, kind, language, level, maxPrice, catalog.groups.length].join('/')} onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const next = new URLSearchParams({ tab });
      for (const key of ['search', 'kind', 'language', 'level', 'maxPrice']) {
        const value = String(fields.get(key) ?? '').trim();
        if (value) next.set(key, value);
      }
      setParams(next);
    }}>
      <div className="care-grid">
        <label className="field"><span>{tab === 'tutors' ? 'Tutor name or subject' : 'Class title or subject'}</span>
          <input type="search" name="search" defaultValue={search} maxLength={100} />
        </label>
        {tab === 'live' ? <label className="field"><span>Class format</span>
          <select name="kind" defaultValue={kind ?? ''}><option value="">All formats</option><option value="GROUP">Group class</option><option value="WEBINAR">Webinar</option></select>
        </label> : <>
          <label className="field"><span>Tutoring language</span><input name="language" maxLength={30} list="tutor-languages" defaultValue={language} /></label>
          <datalist id="tutor-languages">{['Malayalam', 'English', 'Hindi', 'Tamil'].map((value) => <option key={value} value={value} />)}</datalist>
          <label className="field"><span>Education level</span><select name="level" defaultValue={level ?? ''}>
            <option value="">All levels</option>{catalog.groups.map(({ code }) => <option key={code} value={code}>{catalog.label(code)}</option>)}
          </select></label>
          <label className="field"><span>Maximum session price (₹)</span><input type="number" name="maxPrice" min={0} max={10000} step={0.01} defaultValue={maxPrice} /></label>
        </>}
      </div>
      <div className="button-row"><button className="button secondary" type="submit"><Search size={17} />Search {tab === 'tutors' ? 'tutors' : 'classes'}</button>
        {(search || kind || language || level || maxPrice) && <button type="button" className="button secondary" onClick={() => setParams({ tab })}>Clear filters</button>}
      </div>
    </form>}
    {tab === 'bookings' && <FilterGroup items={[[ 'upcoming', 'Upcoming' ], [ 'past', 'Past' ]]} value={scope} label="Booking history"
      onChange={(next) => setParams({ tab, scope: next })} />}
    <PendingState result={list} />
    {tab === 'live' && classes.data && (classes.data.items.length ? (
      <div className="tile-grid">{classes.data.items.map((item) => <ClassCard key={item.id} item={item} />)}</div>
    ) : <Empty icon={Video} title="No live classes scheduled" />)}
    {tab === 'tutors' && tutors.data && (tutors.data.items.length ? (
      <div className="tile-grid">{tutors.data.items.map((tutor) => (
        <Link className="card tile-link" key={tutor.id} to={`/classes/tutor/${segment(tutor.id)}`}>
          <IconTile icon={GraduationCap} tone="purple" /><h2>{tutor.name}</h2><p>{tutor.headline || tutor.subjects.join(' · ')}</p>
          {tutor.ratingCount > 0 && <span className="tag"><Star size={14} />{Number(tutor.ratingAvg).toFixed(1)} ({tutor.ratingCount})</span>}
          {tutor.fromPriceInPaise != null && <p>{tutor.fromPriceInPaise ? `From ${rupees(tutor.fromPriceInPaise)}` : 'Free sessions available'}</p>}
          {tutor.hasFreeTrial && <span className="tag">Free trial</span>}
        </Link>
      ))}</div>
    ) : <Empty icon={GraduationCap} title="No tutors available yet" />)}
    {tab === 'bookings' && bookings.data && (bookings.data.items.length ? (
      <div className="card list">{bookings.data.items.map((booking) => (
        <Link className="list-row" to={`/classes/booking/${segment(booking.id)}`} key={booking.id}>
          <IconTile icon={CalendarDays} /><div><strong>{copy(booking.session.title)}</strong><small>{dateTime(booking.session.startsAt)}</small></div>
          <span className={`tag push ${booking.status === 'CONFIRMED' ? 'success' : ''}`}>{titleCase(booking.status)}</span>
        </Link>
      ))}</div>
    ) : <Empty icon={CalendarDays} title={scope === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'} />)}
    {list.data && <Pagination meta={list.data.meta} onPage={(next) => {
      const updated = new URLSearchParams(params);
      updated.set('page', String(next));
      setParams(updated);
    }} />}
  </>;
}

function ClassCard({ item }: { item: LiveClass }) {
  const copy = useCopy();
  return <Link className="card tile-link" to={`/classes/live/${segment(item.id)}`}>
    <IconTile icon={Video} tone="teal" />
    <h2>{copy(item.title)}</h2><p>{item.kind === 'WEBINAR' ? 'Webinar · ' : ''}{dateTime(item.startsAt)}</p>
    {item.teacher?.user?.displayName && <p>{item.teacher.user.displayName}</p>}
    <span className="tag">{item.myBooking?.status === 'CONFIRMED' ? 'Booked' : item.priceInPaise ? rupees(item.priceInPaise) : 'Free'}</span>
  </Link>;
}

export function ClassPage() {
  const { id = '' } = useParams();
  const copy = useCopy();
  const { api, preview } = useData();
  const queries = useQueryClient();
  const navigate = useNavigate();
  const path = `/live-classes/${segment(id)}`;
  const info = useResource<LiveClass>(path);
  const item = info.data;
  const enroll = useMutation({
    mutationFn: () => api.request<{ booking: Booking }>(`${path}/enroll`, { method: 'POST' }),
    onSuccess: async ({ booking }) => {
      await Promise.all([path, '/live-classes', '/bookings/mine'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
      navigate(`/classes/booking/${segment(booking.id)}`);
    },
  });
  const booking = item?.myBooking;
  const ended = item && (Date.parse(item.endsAt) <= Date.now() || (item.status && item.status !== 'SCHEDULED'));
  return <>
    <PageHeading title={copy(item?.title, 'Live class')} subtitle={copy(item?.description)} back={{ label: 'Classes', to: '/classes' }} />
    <PendingState result={info} />
    {item && <section className="card block">
      <IconTile icon={Video} tone="teal" />
      <h2>Class details</h2>
      <div className="button-row"><span className="tag">{dateTime(item.startsAt)}</span>
        <span className="tag">{Math.max(0, Math.round((Date.parse(item.endsAt) - Date.parse(item.startsAt)) / 60_000))} minutes</span>
        <span className="tag">{item.priceInPaise ? rupees(item.priceInPaise) : 'Free'}</span>
      </div>
      {item.teacher?.user?.displayName && <Link className="text-link" to={`/classes/tutor/${segment(item.teacher.id)}`}>{item.teacher.user.displayName}</Link>}
      {typeof item.seatsLeft === 'number' && !ended && <p className="muted">{item.seatsLeft} seats available</p>}
      {enroll.error && <ErrorState error={enroll.error} />}
      {booking && ['CONFIRMED', 'HOLD'].includes(booking.status) ? <div><Link className="button" to={`/classes/booking/${segment(booking.id)}`}>Open booking</Link></div>
        : ended ? <p className="muted">This class is no longer available.</p>
        : <div><button type="button" className="button" onClick={() => enroll.mutate()} disabled={enroll.isPending || item.seatsLeft === 0}>
          {enroll.isPending ? 'Booking…' : preview ? 'Try a sample booking' : item.priceInPaise ? 'Reserve seat' : 'Book free seat'}
        </button></div>}
    </section>}
  </>;
}

function BookingReview({ path, booking }: { path: string; booking: Booking }) {
  const { api } = useData();
  const queries = useQueryClient();
  const review = useMutation({
    mutationFn: (body: { rating: number; comment: string }) => api.request(`${path}/review`, { method: 'POST', body }),
    onSuccess: () => Promise.all([path, '/teachers', ...(booking.session.teacher?.id ? [`/teachers/${segment(booking.session.teacher.id)}`] : [])]
      .map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  if (booking.review) return <section className="card block"><h2>Your class review</h2>
    <p>{booking.review.rating}/5 stars</p>
    {booking.review.comment && <p className="preline">{booking.review.comment}</p>}
    {booking.review.teacherReply && <p className="preline">Teacher reply · {booking.review.teacherReply}</p>}
  </section>;
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    if (review.isPending) return;
    const fields = new FormData(event.currentTarget);
    review.mutate({ rating: Number(fields.get('rating')), comment: String(fields.get('comment') ?? '').trim() });
  }}>
    <h2>Review this class</h2>
    <label className="field"><span>Rating</span><select name="rating" defaultValue="5">{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} out of 5</option>)}</select></label>
    <label className="field"><span>Comment (optional)</span><textarea name="comment" rows={3} maxLength={1000} /></label>
    {review.error && <ErrorState error={review.error} />}
    <div><button className="button" disabled={review.isPending}>Submit review</button></div>
  </form>;
}

export function TutorPage() {
  const { id = '' } = useParams();
  const [offeringId, setOfferingId] = useState('');
  const catalog = useGroups();
  const info = useResource<Tutor>(`/teachers/${segment(id)}`);
  const tutor = info.data;
  const offering = tutor?.offerings?.find((item) => item.id === offeringId);
  return <>
    <PageHeading title={tutor?.name ?? 'Tutor'} subtitle={tutor?.headline ?? undefined}
      back={{ label: 'Tutors', to: '/classes?tab=tutors' }} />
    <PendingState result={info} />
    {tutor && <>
      <section className="card block">
        <IconTile icon={GraduationCap} tone="purple" /><h2>About {tutor.name.split(' ')[0]}</h2>
        {tutor.bio && <p className="preline muted">{tutor.bio}</p>}
        <div className="button-row">
          {tutor.experienceYears > 0 && <span className="tag">{tutor.experienceYears} years of experience</span>}
          {Boolean(tutor.sessionsTaught) && <span className="tag">{tutor.sessionsTaught} sessions taught</span>}
          {[...new Set([...tutor.subjects, ...tutor.languages])].map((item) => <span className="tag" key={item}>{item}</span>)}
          {tutor.levels?.map((level) => <span className="tag" key={level}>{catalog.label(level)}</span>)}
        </div>
        {Boolean(tutor.qualifications?.length) && <div><h3>Qualifications</h3><ul className="clean-list">
          {tutor.qualifications?.map((item, index) => <li key={index}>{[item.title, item.institution, item.year].filter(Boolean).join(' · ')}</li>)}
        </ul></div>}
      </section>
      <SectionHeading title="One-to-one sessions" />
      {tutor.offerings?.length ? <section className="card block">
        <label className="field filter-field"><span>Session</span>
          <select value={offeringId} onChange={(event) => setOfferingId(event.target.value)}>
            <option value="">Choose a session</option>
            {tutor.offerings.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.durationMinutes} min · {item.priceInPaise ? rupees(item.priceInPaise) : 'Free'}</option>)}
          </select>
        </label>
        {offering && <Slots key={offering.id} tutor={tutor} offering={offering} />}
      </section> : <Empty title="No one-to-one sessions available" />}
      {Boolean(tutor.upcomingClasses?.length) && <><SectionHeading title="Upcoming group classes" />
        <div className="tile-grid">{tutor.upcomingClasses?.map((item) => <ClassCard key={item.id} item={item} />)}</div></>}
      {tutor.reviews && <><SectionHeading title="Tutor reviews" action={tutor.ratingCount > 0 && <span className="tag"><Star size={14} />{Number(tutor.ratingAvg).toFixed(1)} ({tutor.ratingCount})</span>} />
        {tutor.reviews.length ? <div className="card list">{tutor.reviews.map((row) => <article className="list-row" key={row.id}>
          <IconTile icon={Star} tone="warm" /><div><strong>{row.studentName || 'Learner'} · {row.rating}/5 stars</strong>
            <small>{dateLabel(row.createdAt)}</small>{row.comment && <p className="preline">{row.comment}</p>}
            {row.teacherReply && <p className="muted preline">Tutor reply · {row.teacherReply}</p>}</div>
        </article>)}</div> : <Empty title="No tutor reviews yet" />}
      </>}
    </>}
  </>;
}

function Slots({ tutor, offering }: { tutor: Tutor; offering: Offering }) {
  const { api, preview } = useData();
  const [slot, setSlot] = useState('');
  const navigate = useNavigate();
  const queries = useQueryClient();
  const path = withQuery(`/teachers/${segment(tutor.id)}/slots`, { offeringId: offering.id });
  const slots = useResource<{ days: { date: string; slots: string[] }[] }>(path);
  const book = useMutation({
    mutationFn: () => api.request<{ booking: Booking }>('/bookings', { method: 'POST', body: { offeringId: offering.id, startsAt: slot } }),
    onSuccess: async ({ booking }) => {
      await Promise.all([path.split('?')[0], '/bookings/mine'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
      navigate(`/classes/booking/${segment(booking.id)}`);
    },
  });
  return <>
    <PendingState result={slots} />
    {slots.data && (slots.data.days.length ? <>
      <label className="field filter-field"><span>Available time (IST)</span><select value={slot} onChange={(event) => setSlot(event.target.value)}>
        <option value="">Choose a time</option>
        {slots.data.days.map((day) => <optgroup label={dateLabel(`${day.date}T00:00:00+05:30`, { weekday: 'long', day: 'numeric', month: 'short' })} key={day.date}>
          {day.slots.map((start) => <option value={start} key={start}>{dateTime(start)}</option>)}
        </optgroup>)}
      </select></label>
      {book.error && <ErrorState error={book.error} retry={() => { void slots.refetch(); book.reset(); setSlot(''); }} />}
      <div><button className="button" type="button" disabled={!slot || book.isPending} onClick={() => book.mutate()}>
        {book.isPending ? 'Booking…' : preview ? 'Try a sample booking' : 'Book this session'}
      </button></div>
    </> : <Empty title="No open times for this session" />)}
  </>;
}

export function BookingPage() {
  const { id = '' } = useParams();
  const path = `/bookings/${segment(id)}`;
  const { api, preview } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const info = useResource<Booking>(path);
  const booking = info.data;
  const [room, setRoom] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => api.request(`${path}/cancel`, { method: 'POST', body: {} }),
    onSuccess: () => Promise.all([path, '/bookings/mine', '/live-classes', `/live-classes/${segment(booking?.sessionId ?? '')}`]
      .map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  const join = useMutation({
    mutationFn: async (sessionId: string) => {
      const result = await api.request<{ url: string }>(`/live-sessions/${segment(sessionId)}/join`, { method: 'POST' });
      const url = secureUrl(result.url);
      if (!url) throw new ApiError('The classroom link is unavailable.', 0);
      return url;
    },
    onSuccess: setRoom,
  });
  return <>
    <PageHeading title={copy(booking?.session.title, 'Booking')} subtitle={booking ? dateTime(booking.session.startsAt) : undefined}
      back={{ label: 'My bookings', to: '/classes?tab=bookings' }} />
    <PendingState result={info} />
    {booking && <section className="card block">
      <IconTile icon={CalendarDays} /><h2>Booking details</h2>
      <div className="button-row"><span className={`tag ${booking.status === 'CONFIRMED' ? 'success' : ''}`}>{titleCase(booking.status)}</span>
        <span className="tag">{booking.priceInPaise ? rupees(booking.priceInPaise) : 'Free'}</span></div>
      {booking.status === 'HOLD' && <CheckoutButton description={copy(booking.session.title, 'Class booking')}
        order={async (client) => {
          const result = await client.request<{ checkout: CheckoutOrder | null }>(`${path}/checkout`, { method: 'POST' });
          if (!result.checkout) throw new Error('This booking no longer needs payment. Refresh to see its status.');
          return result.checkout;
        }}
        onPaid={() => Promise.all([path, '/bookings/mine', '/live-classes', `/live-classes/${segment(booking.sessionId)}`, '/payments/mine']
          .map((key) => queries.invalidateQueries({ queryKey: [key] })))}>Pay {rupees(booking.priceInPaise)} to confirm</CheckoutButton>}
      {booking.canJoin && !booking.join?.open && booking.join?.opensAt && <p className="muted">Classroom opens {dateTime(booking.join.opensAt)}.</p>}
      {preview && booking.status === 'CONFIRMED' && <p className="muted">You booked a sample class in the preview.</p>}
      {(cancel.error || join.error) && <ErrorState error={cancel.error ?? join.error} />}
      <div className="button-row">
        {booking.canJoin && booking.join?.open && (room
          ? <a className="button" href={room} target="_blank" rel="noreferrer">Open classroom</a>
          : <button className="button" type="button" disabled={join.isPending} onClick={() => join.mutate(booking.sessionId)}>{join.isPending ? 'Getting classroom link…' : 'Join class'}</button>)}
        {booking.canJoin && !booking.join?.open && <button className="button secondary" type="button" onClick={() => { void info.refetch(); }}>Check if class is open</button>}
        {booking.cancel?.allowed && <button className="button danger" type="button" disabled={cancel.isPending}
          onClick={() => { if (window.confirm(booking.cancel?.refundInPaise ? `Cancel this booking? Refund: ${rupees(booking.cancel.refundInPaise)}.` : 'Cancel this booking?')) cancel.mutate(); }}>
          {cancel.isPending ? 'Cancelling…' : 'Cancel booking'}
        </button>}
      </div>
    </section>}
    {booking && (booking.canReview || booking.review) && <BookingReview key={id} path={path} booking={booking} />}
  </>;
}
