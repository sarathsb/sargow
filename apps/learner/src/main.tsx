import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiConfigured, createLiveApi, readTokens, storeTokens, type LearnerApi, type Tokens } from './api';
import { DataProvider, dateLabel } from './data';
import { createDemoApi } from './demo';
import { AuthPage, EmailCodePage } from './auth';
import { DeleteAccount, PendingDeletion, SignedInDevices } from './account-security';
import { Shell } from './shell';
import { Home } from './dashboard';
import { Chapter, Learn, Library, TrackPage } from './learn';
import { MaterialPage } from './material';
import { Practice, QuizPage, ReviewPage } from './practice';
import { Planner } from './planner';
import { Leaderboard, Progress } from './progress';
import { BookingPage, Classes, ClassPage, TutorPage } from './classes';
import { ArticlePage, Bookmarks, Feed, Notifications, SearchPage } from './library';
import { Family, Payments, Premium, Settings } from './account';
import { Empty } from './ui';
import { CareProvider } from './care';
import { clearDiaryLock, Diary } from './diary';
import { JoinFamily, Parent, ParentPrivacy } from './family-views';
import { MemoryGarden, Partner, StudyRoom } from './habits';
import { Institute, Institutes } from './institute';
import { TeacherToday } from './teacher';
import { TeacherHomework } from './teacher-homework';
import { TeacherStudio } from './studio';
import { Mithru, StudyCoach, StudyTools } from './study-tools';
import { ReferenceLookups } from './reference-lookups';
import { WrittenPractice } from './written';
import { Downloads, OfflineQuiz } from './downloads';
import { MistakeBook } from './mistakes';
import { GuestQuiz } from './guest-quiz';
import { ExamPrep } from './exam-prep';
import { Revision } from './revision';
import { Dictionary, ExamNotices, Support } from './learner-support';
import { StudyPlan } from './study-plan';
import { Badges } from './rewards';
import { NotificationPreferences } from './notification-preferences';
import { Battles, League } from './contests';
import { Certificates } from './certificates';
import { InviteFriends } from './referrals';
import { BackToParent, ChildProfiles, ParentOnly } from './child-profiles';
import { LiveGate } from './live-gate';
import { MaintenanceGate } from './maintenance';
import { OfflineTool } from './offline-tools';
import { Arcade, ArcadeGame } from './arcade';
import './style.css';

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  function expired() {
    clearDiaryLock();
    setPendingDeletion(undefined);
    setLive(null);
    navigate('/sign-in?expired=1', { replace: true });
  }
  const [live, setLive] = useState(() => {
    const initial = apiConfigured && readTokens();
    return initial ? createLiveApi(initial, expired) : null;
  });
  const [demo] = useState(createDemoApi);
  const [pendingDeletion, setPendingDeletion] = useState(() => live ? readTokens()?.deletionPendingAt : undefined);
  // A new number for every sign-in and profile switch, so nothing cached for one person reaches the next.
  const [session, setSession] = useState(0);
  const preview = live === null;

  const next: unknown = location.state?.next;
  const authDestination = typeof next === 'string' && /^\/(?!\/)[\w/-]+(?:\?[^#\\]*)?$/.test(next)
    ? next : location.pathname === '/register' ? '/settings' : '/';

  function signIn(tokens: Tokens) {
    clearDiaryLock();
    storeTokens(tokens);
    setPendingDeletion(tokens.deletionPendingAt);
    setLive(createLiveApi(tokens, expired));
    setSession((current) => current + 1);
  }

  function switchProfile(tokens: Tokens) {
    live?.clearSession();
    signIn(tokens);
    navigate('/', { replace: true });
  }

  function clearAccount(message = '') {
    live?.clearSession();
    clearDiaryLock();
    setPendingDeletion(undefined);
    setLive(null);
    navigate(`/sign-in${message}`, { replace: true });
  }

  async function signOut() {
    try { await live?.signOut(); }
    finally { clearAccount(); }
  }

  if (live && pendingDeletion) return <AppData api={live} preview={false}>
    <PendingDeletion date={pendingDeletion} keep={async () => {
      await live.keepAccount();
      setPendingDeletion(undefined);
    }} signOut={signOut} />
  </AppData>;

  return <AppData api={live ?? demo} preview={preview} key={preview ? 'preview' : `account-${session}`}>
    <Routes>
      <Route path="sign-in" element={preview ? <AuthPage mode="login" key="login" onSuccess={signIn} /> : <Navigate to={authDestination} replace />} />
      <Route path="register" element={preview ? <AuthPage mode="register" key="register" onSuccess={signIn} /> : <Navigate to={authDestination} replace />} />
      <Route path="forgot-password" element={preview ? <EmailCodePage key="reset" reset onSuccess={signIn} /> : <Navigate to={authDestination} replace />} />
      <Route path="email-sign-in" element={preview ? <EmailCodePage key="otp" reset={false} onSuccess={signIn} /> : <Navigate to={authDestination} replace />} />
      <Route element={<Shell signOut={async () => { await signOut().catch(() => undefined); }} />}>
        <Route index element={<Home />} />
        <Route path="learn" element={<Learn />} />
        <Route path="learn/track/:slug" element={<TrackPage />} />
        <Route path="learn/library" element={<Library />} />
        <Route path="chapter/:slug/:topicId" element={<Chapter />} />
        <Route path="materials/:id" element={<MaterialPage />} />
        <Route path="practice" element={<Practice />} />
        <Route path="practice/:kind/:id" element={<QuizPage />} />
        <Route path="practice/:kind/:id/attempts/:attemptId/review" element={<ReviewPage />} />
        <Route path="written/:id" element={<WrittenPractice />} />
        <Route path="downloads" element={<Downloads />} />
        <Route path="downloads/quiz/:packId" element={<OfflineQuiz />} />
        <Route path="mistakes" element={<MistakeBook />} />
        <Route path="try" element={<GuestQuiz />} />
        <Route path="tools" element={<StudyTools />} />
        <Route path="tools/:tool" element={<OfflineTool />} />
        <Route path="arcade" element={<Arcade />} />
        <Route path="arcade/:game" element={<ArcadeGame />} />
        <Route path="tools/lookups" element={<ReferenceLookups />} />
        <Route path="mithru" element={<Mithru />} />
        <Route path="coach" element={<StudyCoach />} />
        <Route path="exam-prep" element={<ExamPrep />} />
        <Route path="exam-notices" element={<ExamNotices />} />
        <Route path="exam-dates" element={<ExamNotices />} />
        <Route path="dictionary" element={<Dictionary />} />
        <Route path="revision" element={<Revision />} />
        <Route path="classes" element={<LiveGate title="Classes"><Classes /></LiveGate>} />
        <Route path="classes/live/:id" element={<LiveGate title="Classes"><ClassPage /></LiveGate>} />
        <Route path="classes/tutor/:id" element={<LiveGate title="Classes"><TutorPage /></LiveGate>} />
        <Route path="classes/booking/:id" element={<LiveGate title="Classes"><BookingPage /></LiveGate>} />
        <Route path="progress" element={<Progress />} />
        <Route path="planner" element={<Planner />} />
        <Route path="study-plan/*" element={<StudyPlan />} />
        <Route path="certificates" element={<Certificates />} />
        <Route path="league" element={<League />} />
        <Route path="battles" element={<Battles />} />
        <Route path="invite" element={<InviteFriends />} />
        <Route path="badges" element={<Badges />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="bookmarks" element={<Bookmarks />} />
        <Route path="feed" element={<Feed />} />
        <Route path="feed/article/:slug" element={<ArticlePage />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="notification-preferences" element={<NotificationPreferences />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="support" element={<Support />} />
        <Route path="devices" element={<ParentOnly><SignedInDevices onEndSession={() => clearAccount()} /></ParentOnly>} />
        <Route path="delete-account" element={<ParentOnly><DeleteAccount onScheduled={(at) => clearAccount(`?deleteAfter=${encodeURIComponent(dateLabel(at))}`)} /></ParentOnly>} />
        <Route path="family" element={<ParentOnly><Family /></ParentOnly>} />
        <Route path="family/children" element={<ParentOnly><ChildProfiles onSwitch={switchProfile} /></ParentOnly>} />
        <Route path="back-to-parent" element={<BackToParent onSwitch={switchProfile} />} />
        <Route path="join/:code" element={<ParentOnly><JoinFamily /></ParentOnly>} />
        <Route path="parent" element={<Parent />} />
        <Route path="parent/child/:childId" element={<Parent />} />
        <Route path="parent/privacy/:childId" element={<ParentPrivacy />} />
        <Route path="teach-today" element={<TeacherToday />} />
        <Route path="teach-today/:orgId" element={<TeacherToday />} />
        <Route path="teach-today/:orgId/batch/:batchId" element={<TeacherToday />} />
        <Route path="teach-today/:orgId/batch/:batchId/homework" element={<TeacherHomework />} />
        <Route path="teach-today/:orgId/batch/:batchId/homework/:assignmentId" element={<TeacherHomework />} />
        <Route path="teach" element={<ParentOnly><LiveGate title="Teach on Sargow"><TeacherStudio /></LiveGate></ParentOnly>} />
        <Route path="partner" element={<Partner />} />
        <Route path="garden" element={<MemoryGarden />} />
        <Route path="room" element={<StudyRoom />} />
        <Route path="diary" element={<Diary />} />
        <Route path="institute" element={<Institutes />} />
        <Route path="institute/:orgId" element={<Institute />} />
        <Route path="institute/:orgId/:view" element={<Institute />} />
        <Route path="institute/:orgId/:view/:itemId" element={<Institute />} />
        <Route path="institute/:orgId/:view/:itemId/review/:attemptId" element={<Institute />} />
        <Route path="premium" element={<Premium />} />
        <Route path="payments" element={<Payments />} />
        <Route path="*" element={<Empty title="Page unavailable" action={<Link className="button" to="/">Back to overview</Link>} />} />
      </Route>
    </Routes>
  </AppData>;
}

function AppData({ api, preview, children }: { api: LearnerApi; preview: boolean; children: ReactNode }) {
  const [queries] = useState(() => new QueryClient({ defaultOptions: {
    queries: { staleTime: 25_000, retry: false },
  } }));
  return <QueryClientProvider client={queries}><DataProvider api={api} preview={preview}>{children}<MaintenanceGate /></DataProvider></QueryClientProvider>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><CareProvider><App /></CareProvider></HashRouter></StrictMode>);
