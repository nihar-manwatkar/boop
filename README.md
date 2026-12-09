# BOOP

Pet social app for playdates in Mumbai — swipe, match (“It’s a Boop!”), and chat.

## Quick start (demo mode)

No backend required. Data lives in your browser.

```bash
npm install
npm run dev
```

1. Open the app → sign in with any Indian mobile number  
2. OTP is always **`123456`**  
3. Complete pet → parent → prefs onboarding  
4. Swipe the Mumbai seed feed, match, and chat  

**Admin panel (demo):** open `/admin` → phone **`9999999999`**, password **`boopadmin`**. Lands on the dashboard (separate from consumer OTP login).

## Production (Supabase)

1. Create a project at [supabase.com](https://supabase.com)  
2. Run SQL in order:
   - [`supabase/migrations/001_initial.sql`](supabase/migrations/001_initial.sql)
   - [`supabase/migrations/002_seed_catalog.sql`](supabase/migrations/002_seed_catalog.sql)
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
| Admin | Users, verify/suspend/ban, report queue, metrics |
| Analytics | Funnel events (`otp_*`, `onboarding_*`, `swipe_*`, `match_created`, …) |

## Scripts

- `npm run dev` — local Vite server  
- `npm run build` — production build  
- `npm run preview` — preview build  
- `npm run lint` — Oxlint  

## Positioning

BOOP is a **pet social** app (playdates, park buddies, breed hangs) — not a breeding marketplace. Launch density first in Mumbai.
