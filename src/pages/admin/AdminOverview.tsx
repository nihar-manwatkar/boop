import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../../lib/api';
import { pct } from '../../lib/adminHealth';
import type { AdminDailyPoint, AdminStats } from '../../types';

function formatWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

function shortDay(dateKey: string) {
  const d = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(d);
}

function MiniBars({
  points,
  field,
  accent = 'var(--sky)',
}: {
  points: AdminDailyPoint[];
  field: keyof Omit<AdminDailyPoint, 'date'>;
  accent?: string;
}) {
  const values = points.map((p) => Number(p[field]));
  const max = Math.max(1, ...values);
  return (
    <div className="admin-mini-bars" aria-hidden>
      {points.map((p) => (
        <div key={`${field}-${p.date}`} className="admin-mini-bar-col">
          <div
            className="admin-mini-bar"
            style={{ height: `${Math.max(6, (Number(p[field]) / max) * 100)}%`, background: accent }}
            title={`${p.date}: ${p[field]}`}
          />
          <span>{shortDay(p.date)}</span>
        </div>
      ))}
    </div>
  );
}

function FunnelRow({ label, value, max }: { label: string; value: number; max: number }) {
  const width = max <= 0 ? 0 : Math.max(value > 0 ? 4 : 0, (value / max) * 100);
  return (
    <div className="admin-funnel-row">
      <div className="admin-funnel-meta">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="admin-funnel-track">
        <div className="admin-funnel-fill" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}) {
  return (
    <div className={`admin-metric admin-metric-${tone}`}>
      <div className="admin-metric-label">{label}</div>
      <div className="admin-metric-value">{value}</div>
      {hint ? <div className="admin-metric-hint">{hint}</div> : null}
    </div>
  );
}

function healthTone(label: AdminStats['healthLabel']): 'good' | 'warn' | 'bad' | 'default' {
  if (label === 'Strong') return 'good';
  if (label === 'Stable') return 'default';
  if (label === 'Watch') return 'warn';
  return 'bad';
}

export default function AdminOverview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await api.adminStats());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load health metrics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div>
        <h1>App health</h1>
        <div className="error-banner">{error}</div>
        <button className="btn btn-primary" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  if (loading || !stats) {
    return (
      <div>
        <h1>App health</h1>
        <p className="admin-sub">Loading the pulse of BOOP…</p>
      </div>
    );
  }

  const funnel = [
    { label: 'OTP requested', value: stats.funnel7d.otpRequested },
    { label: 'OTP verified', value: stats.funnel7d.otpVerified },
    { label: 'Pet profile done', value: stats.funnel7d.onboardingPet },
    { label: 'Parent profile done', value: stats.funnel7d.onboardingParent },
    { label: 'Prefs done', value: stats.funnel7d.onboardingPrefs },
    { label: 'Likes / super likes', value: stats.funnel7d.swipeLike },
    { label: 'Matches created', value: stats.funnel7d.matchCreated },
    { label: 'Chats sent', value: stats.funnel7d.chatSent },
  ];
  const funnelMax = Math.max(1, ...funnel.map((f) => f.value));
  const onboardingTotal =
    stats.onboarding.pet + stats.onboarding.parent + stats.onboarding.prefs + stats.onboarding.done;

  return (
    <div className="admin-health">
      {stats.databaseClaimUrl ? (
        <div className="demo-banner" style={{ marginBottom: 16 }}>
          Shared alpha data is on a temporary database
          {stats.databaseExpiresAt
            ? ` until ${new Date(stats.databaseExpiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`
            : ''}
          . Claim it to keep tester accounts:{' '}
          <a href={stats.databaseClaimUrl} target="_blank" rel="noreferrer">
            Keep this database
          </a>
        </div>
      ) : null}
      <header className="admin-health-header">
        <div>
          <h1>App health</h1>
          <p className="admin-sub">
            Mumbai launch pulse — growth, engagement, density, and trust in one place. Updated{' '}
            {formatWhen(stats.generatedAt)} (IST).
          </p>
        </div>
        <div className="admin-health-actions">
          <button className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
          <Link
            className={`btn ${stats.openReports > 0 ? 'btn-primary' : 'btn-ghost'}`}
            to="/admin/reports"
          >
            {stats.openReports > 0 ? `Review ${stats.openReports} open reports` : 'Reports queue'}
          </Link>
        </div>
      </header>

      <motion.section
        className={`admin-pulse admin-pulse-${healthTone(stats.healthLabel)}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div>
          <div className="admin-pulse-kicker">Composite health score</div>
          <div className="admin-pulse-score">{stats.healthScore}</div>
          <div className="admin-pulse-label">{stats.healthLabel}</div>
        </div>
        <p className="admin-pulse-copy">
          Weighted from onboarding completion, chat activation after match, trust & safety load, 7-day
          active parents, and like→match quality. Treat this like a park checkup — not a vanity number.
        </p>
        <div className="admin-pulse-grid">
          <div>
            <strong>{stats.onboardingCompletionRate}%</strong>
            <span>Profiles complete</span>
          </div>
          <div>
            <strong>{stats.chatActivationRate}%</strong>
            <span>Matches that chat</span>
          </div>
          <div>
            <strong>{stats.dau7d}</strong>
            <span>Active parents (7d)</span>
          </div>
          <div>
            <strong>{stats.openReports}</strong>
            <span>Open reports</span>
          </div>
        </div>
      </motion.section>

      {stats.users <= 1 && (
        <div className="admin-empty-callout">
          You’re looking at a nearly empty park. As parents sign up, complete onboarding, swipe, and chat,
          this board fills with the real health of BOOP — no vanity placeholders.
        </div>
      )}

      <section className="admin-section">
        <div className="admin-section-head">
          <h2>North-star KPIs</h2>
          <p>The four numbers that tell you if the park is filling up and people are connecting.</p>
        </div>
        <div className="admin-metric-grid">
          <MetricCard
            label="Parents"
            value={stats.users}
            hint={`+${stats.newUsers7d} in 7d · ${stats.newUsers30d} in 30d`}
          />
          <MetricCard
            label="Active accounts"
            value={stats.activeUsers}
            hint={`${pct(stats.activeUsers, stats.users)}% of users · ${stats.verifiedUsers} verified`}
            tone="good"
          />
          <MetricCard
            label="Matches (7d)"
            value={stats.matches7d}
            hint={`${stats.matches} live · ${stats.realMatches} real / ${stats.seedMatches} seed`}
          />
          <MetricCard
            label="Chat activation"
            value={`${stats.chatActivationRate}%`}
            hint={`${stats.matchesWithChat} chatting · avg ${stats.avgMessagesPerMatch} msgs/match`}
            tone={stats.chatActivationRate >= 40 ? 'good' : stats.chatActivationRate >= 20 ? 'warn' : 'bad'}
          />
        </div>
      </section>

      <div className="admin-split">
        <section className="admin-section">
          <div className="admin-section-head">
            <h2>Acquisition & onboarding funnel (7d)</h2>
            <p>Where parents drop off before their first Boop.</p>
          </div>
          <div className="admin-panel">
            {funnel.map((row) => (
              <FunnelRow key={row.label} label={row.label} value={row.value} max={funnelMax} />
            ))}
            <div className="admin-inline-stats">
              <span>
                Stuck on pet: <strong>{stats.onboarding.pet}</strong>
              </span>
              <span>
                Stuck on parent: <strong>{stats.onboarding.parent}</strong>
              </span>
              <span>
                Stuck on prefs: <strong>{stats.onboarding.prefs}</strong>
              </span>
              <span>
                Live in discover: <strong>{stats.onboarding.done}</strong>
                {onboardingTotal > 0 ? ` (${pct(stats.onboarding.done, onboardingTotal)}%)` : ''}
              </span>
            </div>
          </div>
        </section>

        <section className="admin-section">
          <div className="admin-section-head">
            <h2>Engagement quality</h2>
            <p>Are swipes turning into real conversations?</p>
          </div>
          <div className="admin-metric-grid admin-metric-grid-dense">
            <MetricCard
              label="Swipes"
              value={stats.swipes}
              hint={`${stats.likes} likes · ${stats.passes} passes total`}
            />
            <MetricCard label="Likes" value={stats.likes} hint={`${stats.superlikes} super · ${stats.saves} saved`} />
            <MetricCard label="Passes" value={stats.passes} />
            <MetricCard
              label="Like → match"
              value={`${stats.likeToMatchRate}%`}
              tone={stats.likeToMatchRate >= 15 ? 'good' : 'warn'}
            />
            <MetricCard label="Messages (7d)" value={stats.messages7d} hint={`${stats.messages} all-time`} />
            <MetricCard label="Pet profiles" value={stats.pets} />
          </div>
        </section>
      </div>

      <div className="admin-split">
        <section className="admin-section">
          <div className="admin-section-head">
            <h2>Trust & safety</h2>
            <p>Keep the park friendly — escalate open reports before they rot.</p>
          </div>
          <div className="admin-metric-grid admin-metric-grid-dense">
            <MetricCard
              label="Open reports"
              value={stats.openReports}
              tone={stats.openReports === 0 ? 'good' : stats.openReports < 5 ? 'warn' : 'bad'}
              hint="Needs a human decision"
            />
            <MetricCard label="Resolved" value={stats.resolvedReports} tone="good" />
            <MetricCard label="Dismissed" value={stats.dismissedReports} />
            <MetricCard label="Blocks" value={stats.blocks} />
            <MetricCard
              label="Suspended"
              value={stats.suspendedUsers}
              tone={stats.suspendedUsers ? 'warn' : 'default'}
            />
            <MetricCard
              label="Banned"
              value={stats.bannedUsers}
              tone={stats.bannedUsers ? 'bad' : 'default'}
            />
            <MetricCard
              label="Reports / 1k users"
              value={stats.reportRatePer1k}
              hint="Lower is healthier"
              tone={stats.reportRatePer1k > 20 ? 'bad' : stats.reportRatePer1k > 8 ? 'warn' : 'good'}
            />
          </div>
        </section>

        <section className="admin-section">
          <div className="admin-section-head">
            <h2>Mumbai density</h2>
            <p>Where parents actually live — density beats vanity city-wide totals.</p>
          </div>
          <div className="admin-panel">
            {stats.neighborhoods.length === 0 ? (
              <p className="muted">No neighborhood data yet. Onboarding will fill this map.</p>
            ) : (
              <div className="admin-density-list">
                {stats.neighborhoods.map((n) => {
                  const max = stats.neighborhoods[0]?.count || 1;
                  return (
                    <div key={n.name} className="admin-density-row">
                      <div className="admin-funnel-meta">
                        <span>{n.name}</span>
                        <strong>{n.count}</strong>
                      </div>
                      <div className="admin-funnel-track">
                        <div
                          className="admin-funnel-fill admin-funnel-fill-density"
                          style={{ width: `${(n.count / max) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="admin-section">
        <div className="admin-section-head">
          <h2>Last 7 days</h2>
          <p>Daily rhythm of signups, swipes, matches, chats, and active parents.</p>
        </div>
        <div className="admin-trend-grid">
          <div className="admin-panel">
            <div className="admin-trend-title">New parents</div>
            <MiniBars points={stats.daily} field="signups" />
          </div>
          <div className="admin-panel">
            <div className="admin-trend-title">Swipes</div>
            <MiniBars points={stats.daily} field="swipes" accent="var(--sky-deep)" />
          </div>
          <div className="admin-panel">
            <div className="admin-trend-title">Matches</div>
            <MiniBars points={stats.daily} field="matches" accent="#2f9e76" />
          </div>
          <div className="admin-panel">
            <div className="admin-trend-title">Messages</div>
            <MiniBars points={stats.daily} field="messages" accent="#d97706" />
          </div>
          <div className="admin-panel">
            <div className="admin-trend-title">Active parents</div>
            <MiniBars points={stats.daily} field="activeUsers" accent="#64748b" />
          </div>
        </div>
      </section>
    </div>
  );
}
