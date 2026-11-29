import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiConfigured, createLiveApi, readTokens, storeTokens, type LearnerApi, type Tokens } from './api';
import { DataProvider } from './data';
import { createDemoApi } from './demo';
import { AuthPage } from './auth';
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
import { Partner } from './habits';
import { Institute, Institutes } from './institute';
import { TeacherToday } from './teacher';
import { TeacherStudio } from './studio';
import './style.css';

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  function expired() {
    clearDiaryLock();
    setLive(null);
    navigate('/sign-in?expired=1', { replace: true });
  }
  const [live, setLive] = useState(() => {
    const initial = apiConfigured && readTokens();
    return initial ? createLiveApi(initial, expired) : null;
  });
  const [demo] = useState(createDemoApi);
  const preview = live === null;

  function signIn(tokens: Tokens, mode: 'login' | 'register') {
    const next: unknown = location.state?.next;
    clearDiaryLock();
    storeTokens(tokens);
    setLive(createLiveApi(tokens, expired));
    navigate(typeof next === 'string' && /^\/join\/[A-Za-z0-9-]+$/.test(next) ? next : mode === 'register' ? '/settings' : '/', { replace: true });
  }

  async function signOut() {
    try { await live?.signOut(); }
    finally {
      clearDiaryLock();
      setLive(null);
      navigate('/sign-in', { replace: true });
    }
  }

  return <AppData api={live ?? demo} preview={preview} key={preview ? 'preview' : 'account'}>
    <Routes>
      <Route path="sign-in" element={preview ? <AuthPage mode="login" key="login" onSuccess={signIn} /> : <Navigate to="/" replace />} />
      <Route path="register" element={preview ? <AuthPage mode="register" key="register" onSuccess={signIn} /> : <Navigate to="/" replace />} />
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
        <Route path="classes" element={<Classes />} />
        <Route path="classes/live/:id" element={<ClassPage />} />
        <Route path="classes/tutor/:id" element={<TutorPage />} />
        <Route path="classes/booking/:id" element={<BookingPage />} />
        <Route path="progress" element={<Progress />} />
        <Route path="planner" element={<Planner />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="bookmarks" element={<Bookmarks />} />
        <Route path="feed" element={<Feed />} />
        <Route path="feed/article/:slug" element={<ArticlePage />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="family" element={<Family />} />
        <Route path="join/:code" element={<JoinFamily />} />
        <Route path="parent" element={<Parent />} />
        <Route path="parent/child/:childId" element={<Parent />} />
        <Route path="parent/privacy/:childId" element={<ParentPrivacy />} />
        <Route path="teach-today" element={<TeacherToday />} />
        <Route path="teach-today/:orgId" element={<TeacherToday />} />
        <Route path="teach-today/:orgId/batch/:batchId" element={<TeacherToday />} />
        <Route path="teach" element={<TeacherStudio />} />
        <Route path="partner" element={<Partner />} />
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
  return <QueryClientProvider client={queries}><DataProvider api={api} preview={preview}>{children}</DataProvider></QueryClientProvider>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><CareProvider><App /></CareProvider></HashRouter></StrictMode>);
