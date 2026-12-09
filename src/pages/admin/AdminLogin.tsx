import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminLogin } from '../../lib/api';
import { setAdminToken } from './adminSession';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { token } = await adminLogin(email, password);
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
        <p className="admin-subtitle">Sign in with your ops account to see users, matches, and growth.</p>

        <div className="form-group">
          <label className="form-label" htmlFor="admin-email">
            Email
          </label>
          <input
            id="admin-email"
            className="form-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@boop.app"
            autoComplete="username"
            autoFocus
            required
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
          />
        </div>

        {error && <p className="admin-error">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 12 }}>
          {loading ? 'Signing in…' : 'Enter dashboard'}
        </button>
        <p className="admin-hint">
          Local bootstrap account: admin@boop.app / boop-ops-local. Production uses ADMIN_EMAIL and ADMIN_PASSWORD.
        </p>
      </form>
    </div>
  );
}
