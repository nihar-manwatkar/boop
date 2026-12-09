import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminLogin, fetchSetupStatus } from '../../lib/api';
import { setAdminToken } from './adminSession';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [setupMessage, setSetupMessage] = useState('Checking if the dashboard is ready…');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const setup = await fetchSetupStatus();
        if (cancelled) return;
        setReady(setup.ready);
        setSetupMessage(setup.message);
      } catch {
        if (cancelled) return;
        setReady(false);
        setSetupMessage(
          'Boop is live, but the backend is still finishing setup. Confirm Publish in Cursor, add your ops username/password in the secure form, then refresh.',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { token } = await adminLogin(username, password);
      setAdminToken(token);
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-shell admin-login-shell">
      <form className="admin-login-card" onSubmit={handleSubmit}>
        <p className="admin-kicker">BOOP Ops</p>
        <h1>Business dashboard</h1>
        <p className="admin-subtitle">Sign in with your username and password.</p>

        <div className={`admin-setup-banner ${ready ? 'ready' : 'waiting'}`}>
          {setupMessage}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="admin-username">
            Username
          </label>
          <input
            id="admin-username"
            className="form-input"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin"
            autoComplete="username"
            autoFocus
            required
            disabled={!ready}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="admin-password">
            Password
          </label>
          <input
            id="admin-password"
            className="form-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
            disabled={!ready}
          />
        </div>

        {error && <p className="admin-error">{error}</p>}
        <button
          className="btn btn-primary"
          type="submit"
          disabled={loading || !ready}
          style={{ width: '100%', marginTop: 12 }}
        >
          {loading ? 'Signing in…' : ready ? 'Enter dashboard' : 'Waiting for setup…'}
        </button>
      </form>
    </div>
  );
}
