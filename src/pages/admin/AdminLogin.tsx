import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminLogin } from '../../lib/api';
import { setAdminToken } from './adminSession';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { token } = await adminLogin(passcode);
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
        <p className="admin-subtitle">See signups, matches, and activity across the product.</p>
        <label className="form-label" htmlFor="admin-passcode">
          Passcode
        </label>
        <input
          id="admin-passcode"
          className="form-input"
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Enter ops passcode"
          autoFocus
        />
        {error && <p className="admin-error">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 12 }}>
          {loading ? 'Checking…' : 'Enter dashboard'}
        </button>
        <p className="admin-hint">Local default passcode: boop-ops</p>
      </form>
    </div>
  );
}
