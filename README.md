# BOOP

Pet social app for playdates in Mumbai — swipe, match (“It’s a Boop!”), and chat.

## Live URL

**Production:** [https://boop-rho.vercel.app](https://boop-rho.vercel.app)

Do **not** use `boop.vercel.app` — that is a different/old project and will not show up in this admin.

Live still runs in demo mode (no Supabase keys on Vercel yet). Parent accounts — including photos and onboarding — sync through `/api/directory` into a shared directory. That means:

- `/admin` → **Users** shows live signups from every device  
- Logging in with the same phone on another device restores the existing profile (no re-onboarding)  
- Signup/onboarding fails loudly if that sync cannot complete

## Quick start (local)

```bash
npm install
npm run dev
```

1. Open the app → sign in with any Indian mobile number  
2. Use the one-time code shown on screen after you request OTP  
3. Complete pet → parent → prefs onboarding  
4. Swipe the **5 real Mumbai test parents** (Bruno, Mochi, Cookie, Raja, Luna) — they live in the demo backend and show up in `/admin` Users  

**Admin panel:** open `/admin` → sign in with a staff admin mobile number (primary: `9999999999`). The first login sets your password; later logins reuse that password. Use **Admins** in the sidebar to add more staff — they are not Boop parent accounts and do not appear under Users.

## Production (Supabase)

1. Create a project at [supabase.com](https://supabase.com)  
2. Run SQL in order:
   - [`supabase/migrations/001_initial.sql`](supabase/migrations/001_initial.sql)
   - [`supabase/migrations/002_seed_catalog.sql`](supabase/migrations/002_seed_catalog.sql)
   - later migrations through [`007_five_test_profiles.sql`](supabase/migrations/007_five_test_profiles.sql) (trims seed catalog to 5 QA profiles)
3. Enable **Phone** auth and connect Twilio / MSG91 (or another SMS provider)  
4. Copy `.env.example` → `.env.local` and set:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
```

5. Promote an admin (SQL editor):

```sql
update public.profiles set role = 'admin' where phone = '+91XXXXXXXXXX';
```

6. `npm run build` → deploy to Vercel (SPA rewrites already in `vercel.json`)

## What’s included

| Area | Features |
|------|----------|
| Auth | Phone OTP (Supabase) or demo OTP |
| Onboarding | Pet (4 photos) → Parent (1 photo) → Discover prefs |
| Discover | Like / pass / super like / save · filters · mutual match |
| Chat | Realtime (Supabase) or seeded auto-replies · icebreakers |
| Safety | Report · block · unmatch |
| Admin | App health dashboard (growth, funnel, engagement, density, trust), users, report queue |
| Analytics | Funnel events (`otp_*`, `onboarding_*`, `swipe_*`, `match_created`, …) powering admin health |

## Scripts

- `npm run dev` — local Vite server  
- `npm run build` — production build  
- `npm run preview` — preview build  
- `npm run lint` — Oxlint  

## Positioning

BOOP is a **pet social** app (playdates, park buddies, breed hangs) — not a breeding marketplace. Launch density first in Mumbai.
