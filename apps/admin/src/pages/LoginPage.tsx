import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { Icon } from '../components/Icon';
import { api, setTokens } from '../lib/api';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (localStorage.getItem('vm_access_token')) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const tokens = await api<{
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setTokens(tokens.accessToken, tokens.refreshToken);
      navigate('/');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(
        /failed to fetch|networkerror|load failed/i.test(message)
          ? "Can't reach the server. If it was idle, it can take a minute to wake up; try again."
          : message || 'Sign-in failed. Check your email and password.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-visual">
        <div className="login-brand">
          <BrandMark size={48} onDark />
          <span>Sargow</span>
        </div>

        <div className="login-copy">
          <p className="eyebrow">Learn Today · Lead Tomorrow</p>
          <h1>Everything your learners need, run from one place.</h1>
          <p>
            Publish classes and notes, run online classes with verified teachers,
            and watch every learner grow from KG to career.
          </p>
          <ul className="login-points">
            <li>
              <span className="tile-icon"><Icon name="layers" /></span>
              Classes, notes, quizzes and PYQs
            </li>
            <li>
              <span className="tile-icon"><Icon name="video" /></span>
              Live classes and 1:1 teacher bookings
            </li>
            <li>
              <span className="tile-icon"><Icon name="chart" /></span>
              Learner progress, plans and growth
            </li>
          </ul>
        </div>

        <p className="login-foot">Admin panel · Institute CRM is an optional add-on</p>
      </section>

      <div className="login-form-wrap">
        <form className="login-card" onSubmit={onSubmit} noValidate>
          <h2>Welcome back</h2>
          <p>Sign in to your Sargow workspace.</p>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              placeholder="you@example.com"
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="pw-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>
          <button className="btn" disabled={loading || !email || !password}>
            {loading ? 'Signing in…' : 'Sign in'}
            {loading ? null : <Icon name="arrow" />}
          </button>
          {error ? (
            <div className="error" role="alert">
              {error}
            </div>
          ) : null}
          {import.meta.env.DEV ? (
            <div className="demo-hint">
              Local demo: <code>admin@sargow.local</code> / <code>Admin@12345</code>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}
