import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDatabaseMode, hasDatabaseUrl, sql } from './db.js';
import { newId } from './ids.js';
import { ensureSeedData } from './seed.js';
import { ensureAdminBootstrap, loginAdmin, logoutAdmin, requireAdmin } from './adminAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const onVercel = process.env.VERCEL === '1';

type SetupStatus = {
  ready: boolean;
  database: 'postgres' | 'pglite' | 'missing';
  adminReady: boolean;
  message: string;
};

type UserRow = {
  id: string;
  email: string;
  name: string;
  dog_name: string | null;
  dog_breed: string | null;
  dog_age: number | null;
  dog_bio: string | null;
  dog_photo: string | null;
  purposes: unknown;
  owner_age: number | null;
  owner_bio: string | null;
  neighborhood: string | null;
  owner_photo: string | null;
  setup_complete: boolean;
  created_at: string;
  last_active_at: string;
};

type MatchRow = {
  id: string;
  user_id: string;
  dog_id: string;
  dog_name: string;
  dog_breed: string | null;
  dog_photo: string | null;
  owner_name: string | null;
  neighborhood: string | null;
  matched_at: string;
};

type MessageRow = {
  id: string;
  match_id: string;
  user_id: string;
  sender: 'me' | 'them';
  body: string;
  created_at: string;
};

function parsePurposes(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toUserProfile(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    dog: {
      name: row.dog_name ?? undefined,
      breed: row.dog_breed ?? undefined,
      age: row.dog_age ?? undefined,
      bio: row.dog_bio ?? undefined,
      photos: row.dog_photo ? [row.dog_photo] : [],
      purposes: parsePurposes(row.purposes),
    },
    owner: {
      name: row.name,
      age: row.owner_age ?? undefined,
      bio: row.owner_bio ?? undefined,
      neighborhood: row.neighborhood ?? undefined,
      photos: row.owner_photo ? [row.owner_photo] : [],
    },
    setupComplete: row.setup_complete,
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
  };
}

async function trackEvent(name: string, userId: string | null, properties: Record<string, unknown> = {}) {
  await sql(
    `insert into events (id, user_id, name, properties) values ($1,$2,$3,$4::jsonb)`,
    [newId('evt'), userId, name, JSON.stringify(properties)],
  );
}

async function touchUser(userId: string) {
  await sql(`update users set last_active_at = now() where id = $1`, [userId]);
}

async function getSetupStatus(): Promise<SetupStatus> {
  const database = getDatabaseMode();
  if (database === 'missing') {
    return {
      ready: false,
      database,
      adminReady: false,
      message:
        'Boop is live, but the shared database is not connected yet. Confirm Publish in Cursor, then add your ops username and password in the secure form.',
    };
  }

  try {
    const admins = await sql<{ count: string }>('select count(*)::text as count from admin_users');
    const adminReady = Number(admins[0]?.count ?? 0) > 0;
    return {
      ready: adminReady,
      database,
      adminReady,
      message: adminReady
        ? 'Ops dashboard is ready.'
        : 'Database is connected. Add ADMIN_USERNAME and ADMIN_PASSWORD in the secure form, then refresh.',
    };
  } catch (error) {
    console.error('setup status failed', error);
    return {
      ready: false,
      database,
      adminReady: false,
      message: 'Could not reach the database yet. Confirm Publish, then refresh this page.',
    };
  }
}

export async function createApp(options: { serveStatic?: boolean } = {}) {
  const serveStatic = options.serveStatic ?? !onVercel;

  // Demo seed is local-only. Production should start empty and grow from real users.
  if (getDatabaseMode() === 'pglite') {
    try {
      await ensureSeedData();
      await ensureAdminBootstrap();
    } catch (error) {
      console.error('local bootstrap failed', error);
    }
  } else if (hasDatabaseUrl()) {
    try {
      await ensureAdminBootstrap();
    } catch (error) {
      console.error('admin bootstrap failed', error);
    }
  }

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const setup = await getSetupStatus();
    res.status(setup.database === 'missing' ? 503 : 200).json({
      ok: setup.database !== 'missing',
      ...setup,
    });
  });

  app.get('/api/setup', async (_req, res) => {
    res.json(await getSetupStatus());
  });

  app.post('/api/auth/signup', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const name = String(req.body?.name || '').trim() || email.split('@')[0] || 'Pet Parent';
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'A valid email is required' });
        return;
      }

      const existing = await sql<UserRow>(`select * from users where email = $1`, [email]);
      if (existing[0]) {
        await touchUser(existing[0].id);
        res.json({ user: toUserProfile(existing[0]), existing: true });
        return;
      }

      const id = newId('user');
      await sql(
        `insert into users (id, email, name) values ($1,$2,$3)`,
        [id, email, name],
      );
      await trackEvent('user_signed_up', id, { email });
      const rows = await sql<UserRow>(`select * from users where id = $1`, [id]);
      res.status(201).json({ user: toUserProfile(rows[0]), existing: false });
    } catch (error) {
      console.error('signup failed', error);
      res.status(500).json({ error: 'Could not create account' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'A valid email is required' });
        return;
      }

      let rows = await sql<UserRow>(`select * from users where email = $1`, [email]);
      if (!rows[0]) {
        const id = newId('user');
        const name = email.split('@')[0] || 'Pet Parent';
        await sql(`insert into users (id, email, name) values ($1,$2,$3)`, [id, email, name]);
        await trackEvent('user_signed_up', id, { email, via: 'login' });
        rows = await sql<UserRow>(`select * from users where id = $1`, [id]);
      } else {
        await touchUser(rows[0].id);
        await trackEvent('user_logged_in', rows[0].id, {});
      }

      res.json({ user: toUserProfile(rows[0]) });
    } catch (error) {
      console.error('login failed', error);
      res.status(500).json({ error: 'Could not log in' });
    }
  });

  app.get('/api/users/:id', async (req, res) => {
    try {
      const rows = await sql<UserRow>(`select * from users where id = $1`, [req.params.id]);
      if (!rows[0]) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json({ user: toUserProfile(rows[0]) });
    } catch (error) {
      console.error('get user failed', error);
      res.status(500).json({ error: 'Could not load user' });
    }
  });

  app.patch('/api/users/:id', async (req, res) => {
    try {
      const rows = await sql<UserRow>(`select * from users where id = $1`, [req.params.id]);
      if (!rows[0]) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const dog = req.body?.dog ?? {};
      const owner = req.body?.owner ?? {};
      const setupComplete = Boolean(req.body?.setupComplete ?? true);
      const purposes = Array.isArray(dog.purposes) ? dog.purposes : parsePurposes(rows[0].purposes);
      const dogPhoto = Array.isArray(dog.photos) && dog.photos[0] ? dog.photos[0] : rows[0].dog_photo;
      const ownerPhoto = Array.isArray(owner.photos) && owner.photos[0] ? owner.photos[0] : rows[0].owner_photo;

      await sql(
        `update users set
          name = coalesce($2, name),
          dog_name = coalesce($3, dog_name),
          dog_breed = coalesce($4, dog_breed),
          dog_age = coalesce($5, dog_age),
          dog_bio = coalesce($6, dog_bio),
          dog_photo = coalesce($7, dog_photo),
          purposes = $8::jsonb,
          owner_age = coalesce($9, owner_age),
          owner_bio = coalesce($10, owner_bio),
          neighborhood = coalesce($11, neighborhood),
          owner_photo = coalesce($12, owner_photo),
          setup_complete = $13,
          last_active_at = now()
        where id = $1`,
        [
          req.params.id,
          owner.name ? String(owner.name) : null,
          dog.name ? String(dog.name) : null,
          dog.breed ? String(dog.breed) : null,
          dog.age != null ? Number(dog.age) : null,
          dog.bio != null ? String(dog.bio) : null,
          dogPhoto,
          JSON.stringify(purposes),
          owner.age != null ? Number(owner.age) : null,
          owner.bio != null ? String(owner.bio) : null,
          owner.neighborhood ? String(owner.neighborhood) : null,
          ownerPhoto,
          setupComplete,
        ],
      );

      if (setupComplete) {
        await trackEvent('profile_completed', req.params.id, {});
      }

      const updated = await sql<UserRow>(`select * from users where id = $1`, [req.params.id]);
      res.json({ user: toUserProfile(updated[0]) });
    } catch (error) {
      console.error('update user failed', error);
      res.status(500).json({ error: 'Could not update profile' });
    }
  });

  app.get('/api/users/:id/matches', async (req, res) => {
    try {
      const matches = await sql<MatchRow>(
        `select * from matches where user_id = $1 order by matched_at desc`,
        [req.params.id],
      );
      const messages = await sql<MessageRow>(
        `select * from messages where user_id = $1 order by created_at asc`,
        [req.params.id],
      );

      const chats: Record<string, Array<{ id: string; matchId: string; sender: 'me' | 'them'; text: string; timestamp: string }>> = {};
      for (const message of messages) {
        chats[message.match_id] ??= [];
        chats[message.match_id].push({
          id: message.id,
          matchId: message.match_id,
          sender: message.sender,
          text: message.body,
          timestamp: message.created_at,
        });
      }

      res.json({
        matches: matches.map((m) => ({
          id: m.id,
          matchedAt: m.matched_at,
          dog: {
            id: m.dog_id,
            name: m.dog_name,
            breed: m.dog_breed || '',
            age: 0,
            size: 'medium',
            energy: 'moderate',
            bio: '',
            photos: m.dog_photo ? [m.dog_photo] : [],
            traits: [],
            purposes: [],
            distanceKm: 0,
            owner: {
              name: m.owner_name || 'Pet Parent',
              age: 0,
              bio: '',
              photos: [],
              neighborhood: m.neighborhood || '',
            },
          },
        })),
        chats,
        swipedIds: (
          await sql<{ target_dog_id: string }>(
            `select distinct target_dog_id from swipes where user_id = $1`,
            [req.params.id],
          )
        ).map((s) => s.target_dog_id),
      });
    } catch (error) {
      console.error('list matches failed', error);
      res.status(500).json({ error: 'Could not load matches' });
    }
  });

  app.post('/api/swipes', async (req, res) => {
    try {
      const userId = String(req.body?.userId || '');
      const liked = Boolean(req.body?.liked);
      const dog = req.body?.dog;
      if (!userId || !dog?.id) {
        res.status(400).json({ error: 'userId and dog are required' });
        return;
      }

      const users = await sql<UserRow>(`select * from users where id = $1`, [userId]);
      if (!users[0]) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      await sql(
        `insert into swipes (id, user_id, target_dog_id, liked) values ($1,$2,$3,$4)`,
        [newId('swipe'), userId, String(dog.id), liked],
      );
      await touchUser(userId);
      await trackEvent('swipe', userId, { liked, targetDogId: dog.id });

      const isMatch = liked && Math.random() < 0.4;
      if (!isMatch) {
        res.json({ isMatch: false });
        return;
      }

      const matchId = newId('match');
      await sql(
        `insert into matches (
          id, user_id, dog_id, dog_name, dog_breed, dog_photo, owner_name, neighborhood
        ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          matchId,
          userId,
          String(dog.id),
          String(dog.name || 'Pup'),
          dog.breed ? String(dog.breed) : null,
          Array.isArray(dog.photos) && dog.photos[0] ? String(dog.photos[0]) : null,
          dog.owner?.name ? String(dog.owner.name) : null,
          dog.owner?.neighborhood ? String(dog.owner.neighborhood) : null,
        ],
      );
      await trackEvent('match_created', userId, { matchId, dogId: dog.id });

      const welcome = `Hey! ${dog.owner?.name || 'A pet parent'} here — ${dog.name} would love to meet up! When works for you? 🐾`;
      const messageId = newId('msg');
      await sql(
        `insert into messages (id, match_id, user_id, sender, body) values ($1,$2,$3,'them',$4)`,
        [messageId, matchId, userId, welcome],
      );

      res.json({
        isMatch: true,
        match: {
          id: matchId,
          matchedAt: new Date().toISOString(),
          dog,
        },
        welcomeMessage: {
          id: messageId,
          matchId,
          sender: 'them' as const,
          text: welcome,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('swipe failed', error);
      res.status(500).json({ error: 'Could not record swipe' });
    }
  });

  app.post('/api/matches/:id/messages', async (req, res) => {
    try {
      const matchId = req.params.id;
      const userId = String(req.body?.userId || '');
      const text = String(req.body?.text || '').trim();
      if (!userId || !text) {
        res.status(400).json({ error: 'userId and text are required' });
        return;
      }

      const matches = await sql<MatchRow>(`select * from matches where id = $1 and user_id = $2`, [matchId, userId]);
      if (!matches[0]) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }

      const messageId = newId('msg');
      await sql(
        `insert into messages (id, match_id, user_id, sender, body) values ($1,$2,$3,'me',$4)`,
        [messageId, matchId, userId, text],
      );
      await touchUser(userId);
      await trackEvent('message_sent', userId, { matchId });

      const replies = [
        'Saturday morning at the park sounds perfect!',
        'How about 10am at Juhu Beach? Bruno loves it there.',
        'I can bring treats — what does your pup like?',
        'Let me check my calendar and get back to you!',
        'Sounds great! Should we exchange numbers?',
      ];
      const replyText = replies[Math.floor(Math.random() * replies.length)];
      const replyId = newId('msg');
      await sql(
        `insert into messages (id, match_id, user_id, sender, body) values ($1,$2,$3,'them',$4)`,
        [replyId, matchId, userId, replyText],
      );

      res.status(201).json({
        message: {
          id: messageId,
          matchId,
          sender: 'me' as const,
          text,
          timestamp: new Date().toISOString(),
        },
        reply: {
          id: replyId,
          matchId,
          sender: 'them' as const,
          text: replyText,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('send message failed', error);
      res.status(500).json({ error: 'Could not send message' });
    }
  });

  app.post('/api/events', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Event name is required' });
        return;
      }
      const userId = req.body?.userId ? String(req.body.userId) : null;
      const properties = req.body?.properties && typeof req.body.properties === 'object' ? req.body.properties : {};
      await trackEvent(name, userId, properties);
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('track event failed', error);
      res.status(500).json({ error: 'Could not track event' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    try {
      const setup = await getSetupStatus();
      if (!setup.ready) {
        res.status(503).json({ error: setup.message, setup });
        return;
      }

      const username = String(req.body?.username || req.body?.email || '');
      const password = String(req.body?.password || '');
      const session = await loginAdmin(username, password);
      if (!session) {
        res.status(401).json({ error: 'Invalid username or password' });
        return;
      }
      await trackEvent('admin_dashboard_viewed', null, { via: 'login', username: session.username });
      res.json({ token: session.token, username: session.username, name: session.name });
    } catch (error) {
      console.error('admin login failed', error);
      res.status(500).json({ error: 'Could not log in to admin' });
    }
  });

  app.post('/api/admin/logout', requireAdmin, async (req, res) => {
    try {
      const header = req.header('authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      await logoutAdmin(token);
      res.json({ ok: true });
    } catch (error) {
      console.error('admin logout failed', error);
      res.status(500).json({ error: 'Could not log out' });
    }
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const [users] = await sql<{ count: string }>(`select count(*)::text as count from users`);
      const [matches] = await sql<{ count: string }>(`select count(*)::text as count from matches`);
      const [swipes] = await sql<{ count: string }>(`select count(*)::text as count from swipes`);
      const [likes] = await sql<{ count: string }>(`select count(*)::text as count from swipes where liked = true`);
      const [messages] = await sql<{ count: string }>(`select count(*)::text as count from messages where sender = 'me'`);
      const [active7d] = await sql<{ count: string }>(
        `select count(*)::text as count from users where last_active_at >= now() - interval '7 days'`,
      );
      const [signups7d] = await sql<{ count: string }>(
        `select count(*)::text as count from users where created_at >= now() - interval '7 days'`,
      );
      const [likes7d] = await sql<{ count: string }>(
        `select count(*)::text as count from swipes where liked = true and created_at >= now() - interval '7 days'`,
      );
      const [matches7d] = await sql<{ count: string }>(
        `select count(*)::text as count from matches where matched_at >= now() - interval '7 days'`,
      );

      const likeCount = Number(likes.count);
      const matchCount = Number(matches.count);
      const matchRate = likeCount === 0 ? 0 : Math.round((matchCount / likeCount) * 1000) / 10;
      const likes7dCount = Number(likes7d.count);
      const matches7dCount = Number(matches7d.count);
      const matchRate7d =
        likes7dCount === 0 ? 0 : Math.round((matches7dCount / likes7dCount) * 1000) / 10;

      const signupsByDay = await sql<{ day: string; count: string }>(
        `select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*)::text as count
         from users
         where created_at >= now() - interval '13 days'
         group by 1
         order by 1 asc`,
      );

      const topNeighborhoods = await sql<{ neighborhood: string; count: string }>(
        `select coalesce(nullif(neighborhood, ''), 'Unknown') as neighborhood, count(*)::text as count
         from users
         group by 1
         order by count(*) desc
         limit 5`,
      );

      const recentEvents = await sql<{ id: string; user_id: string | null; name: string; created_at: string }>(
        `select id, user_id, name, created_at from events order by created_at desc limit 12`,
      );

      res.json({
        northStar: {
          key: 'match_rate_7d',
          label: 'Weekly match rate',
          value: matchRate7d,
          unit: '%',
          detail: `${matches7dCount} matches from ${likes7dCount} likes in the last 7 days`,
          why: 'This is the product heartbeat: how often interest turns into a real meetup opportunity.',
        },
        metrics: {
          totalUsers: Number(users.count),
          activeUsers7d: Number(active7d.count),
          signups7d: Number(signups7d.count),
          totalMatches: matchCount,
          matches7d: matches7dCount,
          totalSwipes: Number(swipes.count),
          totalLikes: likeCount,
          likes7d: likes7dCount,
          matchRate,
          matchRate7d,
          messagesSent: Number(messages.count),
        },
        signupsByDay: signupsByDay.map((row) => ({ day: row.day, count: Number(row.count) })),
        topNeighborhoods: topNeighborhoods.map((row) => ({
          neighborhood: row.neighborhood,
          count: Number(row.count),
        })),
        recentEvents,
      });
    } catch (error) {
      console.error('admin overview failed', error);
      res.status(500).json({ error: 'Could not load overview' });
    }
  });

  app.get('/api/admin/users', requireAdmin, async (_req, res) => {
    try {
      const users = await sql<UserRow & { match_count: string; swipe_count: string }>(
        `select u.*,
          (select count(*)::text from matches m where m.user_id = u.id) as match_count,
          (select count(*)::text from swipes s where s.user_id = u.id) as swipe_count
         from users u
         order by u.created_at desc
         limit 200`,
      );

      res.json({
        users: users.map((user) => ({
          ...toUserProfile(user),
          matchCount: Number(user.match_count),
          swipeCount: Number(user.swipe_count),
        })),
      });
    } catch (error) {
      console.error('admin users failed', error);
      res.status(500).json({ error: 'Could not load users' });
    }
  });

  app.get('/api/admin/matches', requireAdmin, async (_req, res) => {
    try {
      const matches = await sql<
        MatchRow & { user_name: string; user_email: string; message_count: string }
      >(
        `select m.*, u.name as user_name, u.email as user_email,
          (select count(*)::text from messages msg where msg.match_id = m.id) as message_count
         from matches m
         join users u on u.id = m.user_id
         order by m.matched_at desc
         limit 200`,
      );

      res.json({
        matches: matches.map((match) => ({
          id: match.id,
          matchedAt: match.matched_at,
          userName: match.user_name,
          userEmail: match.user_email,
          dogName: match.dog_name,
          dogBreed: match.dog_breed,
          dogPhoto: match.dog_photo,
          ownerName: match.owner_name,
          neighborhood: match.neighborhood,
          messageCount: Number(match.message_count),
        })),
      });
    } catch (error) {
      console.error('admin matches failed', error);
      res.status(500).json({ error: 'Could not load matches' });
    }
  });

  if (serveStatic) {
    const distPath = path.resolve(__dirname, '../dist');
    app.use(express.static(distPath));
    app.get(/^\/(?!api).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'), (err) => {
        if (err) res.status(404).json({ error: 'Not found' });
      });
    });
  }

  return app;
}
