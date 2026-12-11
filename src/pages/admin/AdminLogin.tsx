import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BoopLogo from '../../components/BoopLogo';
import { useApp } from '../../context/AppContext';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { loginAdmin } = useApp();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginAdmin(phone, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">
      <form className="admin-login-card" onSubmit={handleSubmit}>
        <div className="admin-login-brand">
          <BoopLogo size={48} color="var(--forest)" />
          <h1>BOOP Admin</h1>
          <p>Sign in to manage users and reports</p>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <p className="admin-login-hint">
          Use the admin mobile number 9999999999. The first login on the shared dashboard sets the password (min 8 characters). Later logins, including from another phone or computer, must use that same password.
        </p>

        <div className="form-group">
          <label className="form-label">Mobile number</label>
          <div className="phone-row">
            <span className="phone-prefix">+91</span>
            <input
              className="form-input"
              type="tel"
              inputMode="numeric"
              placeholder="10-digit number"
              value={phone}
              maxLength={10}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              required
              autoComplete="username"
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Password</label>
          <input
            className="form-input"
            type="password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="current-password"
          />
        </div>

        <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Signing in…' : 'Open dashboard'}
        </button>
      </form>
    </div>
  );
}
