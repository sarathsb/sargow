import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, setTokens } from '../lib/api';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-visual">
        <div>
          <div className="chip chip-accent" style={{ marginBottom: '1.25rem' }}>
            Institute + exam-prep platform
          </div>
          <h1>Sargow</h1>
          <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Learn Today · Lead Tomorrow</p>
          <p>
            Run coaching institutes, publish question banks, and track learner
            progress from one calm control room.
          </p>
          <div className="pill-row">
            <span className="pill">PSC · SSC · Banking</span>
            <span className="pill">Fees & attendance</span>
            <span className="pill">Live exam ops</span>
          </div>
        </div>
        {import.meta.env.DEV ? (
        <div className="muted" style={{ color: 'rgba(245,251,248,0.65)' }}>
          Demo: admin@sargow.local / Admin@12345
        </div>
        ) : null}
      </section>

      <div className="login-form-wrap">
        <form className="login-card" onSubmit={onSubmit}>
          <h2>Welcome back</h2>
          <p>Sign in to manage content, institutes, and operations.</p>
          <label className="field">
            <span>Email</span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <button className="btn" disabled={loading}>
            {loading ? 'Signing in…' : 'Enter workspace'}
          </button>
          {error ? <div className="error">{error}</div> : null}
        </form>
      </div>
    </div>
  );
}
