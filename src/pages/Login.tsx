import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import BoopLogo from '../components/BoopLogo';

export default function Login() {
  const navigate = useNavigate();
  const { requestOtp, verifyOtp, error, clearError } = useApp();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
      setLocalError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLoading(true);
    try {
      const result = await requestOtp(phone);
      setDemoCode(result.demoCode ?? null);
      setOtp('');
      setStep('otp');
    } catch {
      /* context */
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLoading(true);
    try {
      const profile = await verifyOtp(phone, otp);
      if (!profile.setupComplete) {
        const stepMap = { pet: '/setup/pet', parent: '/setup/parent', prefs: '/setup/prefs', done: '/discover' };
        navigate(stepMap[profile.onboardingStep ?? 'pet']);
      } else {
        navigate('/discover');
      }
    } catch {
      /* context */
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <motion.div
        className="auth-page"
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div className="auth-logo">
          <BoopLogo size={56} color="#FFBA00" className="auth-logo-mark" />
          <h1>BOOP</h1>
          <p>Sign in with your mobile number</p>
        </div>

        {demoCode && step === 'otp' && (
          <div className="demo-banner">
            Your one-time code is <strong>{demoCode}</strong>. For this alpha it appears here because SMS is not connected yet.
          </div>
        )}

        {(localError || error) && <div className="error-banner">{localError || error}</div>}

        {step === 'phone' ? (
          <form className="auth-form" onSubmit={handleSendOtp}>
            <div className="form-group">
              <label className="form-label">Mobile number</label>
              <div className="phone-row">
                <span className="phone-prefix">+91</span>
                  <input
                  className="form-input"
                  type="tel"
                  inputMode="numeric"
                  placeholder="98765 43210"
                  value={phone}
                  maxLength={10}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  required
                  pattern="[6-9][0-9]{9}"
                  title="Enter a 10-digit Indian mobile number"
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 8 }} disabled={loading}>
              {loading ? 'Sending…' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerify}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              Enter the code sent for <strong>+91 {phone.replace(/\D/g, '').slice(-10)}</strong>
            </p>
            <div className="form-group">
              <label className="form-label">Enter OTP</label>
              <input
                className="form-input"
                type="text"
                inputMode="numeric"
                placeholder="6-digit code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                maxLength={6}
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 8 }} disabled={loading}>
              {loading ? 'Verifying…' : 'Verify & Continue'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%' }}
              disabled={loading}
              onClick={async () => {
                clearError();
                setLoading(true);
                try {
                  const result = await requestOtp(phone);
                  setDemoCode(result.demoCode ?? null);
                  setOtp('');
                } catch {
                  /* context */
                } finally {
                  setLoading(false);
                }
              }}
            >
              Send a new code
            </button>
            <button type="button" className="btn btn-ghost" style={{ width: '100%' }} onClick={() => setStep('phone')}>
              Change number
            </button>
          </form>
        )}

        <div className="auth-footer">
          New here? <Link to="/signup">Create an account</Link>
        </div>
      </motion.div>
    </div>
  );
}
