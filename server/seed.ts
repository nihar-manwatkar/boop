import { sql } from './db.js';
import { newId } from './ids.js';

type SeedUser = {
  email: string;
  name: string;
  dogName: string;
  dogBreed: string;
  dogAge: number;
  dogBio: string;
  dogPhoto: string;
  purposes: string[];
  ownerAge: number;
  ownerBio: string;
  neighborhood: string;
  ownerPhoto: string;
};

const SEED_USERS: SeedUser[] = [
  {
    email: 'priya@example.com',
    name: 'Priya',
    dogName: 'Bruno',
    dogBreed: 'Labrador Retriever',
    dogAge: 3,
    dogBio: 'Fetch-obsessed beach pup.',
    dogPhoto: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80',
    purposes: ['playdate', 'park-buddy'],
    ownerAge: 28,
    ownerBio: 'Software engineer in Bandra.',
    neighborhood: 'Bandra West',
    ownerPhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
  },
  {
    email: 'arjun@example.com',
    name: 'Arjun',
    dogName: 'Mochi',
    dogBreed: 'Shiba Inu',
    dogAge: 2,
    dogBio: 'Independent and loyal.',
    dogPhoto: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80',
    purposes: ['breed-social', 'owner-hangout'],
    ownerAge: 32,
    ownerBio: 'Architect. Mochi runs the house.',
    neighborhood: 'Juhu',
    ownerPhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
  },
  {
    email: 'neha@example.com',
    name: 'Neha',
    dogName: 'Cookie',
    dogBreed: 'Golden Retriever',
    dogAge: 1,
    dogBio: 'Puppy energy forever.',
    dogPhoto: 'https://images.unsplash.com/photo-1633722715463-d30f4f325e24?w=600&q=80',
    purposes: ['puppy-social', 'playdate'],
    ownerAge: 26,
    ownerBio: 'Product designer who loves early walks.',
    neighborhood: 'Powai',
    ownerPhoto: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
  },
  {
    email: 'rahul@example.com',
    name: 'Rahul',
    dogName: 'Pepper',
    dogBreed: 'Beagle',
    dogAge: 4,
    dogBio: 'Nose first, questions later.',
    dogPhoto: 'https://images.unsplash.com/photo-1505628346881-b72b27e84530?w=600&q=80',
    purposes: ['park-buddy', 'training'],
    ownerAge: 35,
    ownerBio: 'Runs a cafe near Linking Road.',
    neighborhood: 'Khar',
    ownerPhoto: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80',
  },
  {
    email: 'sara@example.com',
    name: 'Sara',
    dogName: 'Nimbus',
    dogBreed: 'Husky Mix',
    dogAge: 2,
    dogBio: 'Needs long walks and cool shade.',
    dogPhoto: 'https://images.unsplash.com/photo-1605568427561-40dd23c2acea?w=600&q=80',
    purposes: ['park-buddy', 'owner-hangout'],
    ownerAge: 29,
    ownerBio: 'Photographer, sunrise person.',
    neighborhood: 'Versova',
    ownerPhoto: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80',
  },
  {
    email: 'vikram@example.com',
    name: 'Vikram',
    dogName: 'Tofu',
    dogBreed: 'Indie',
    dogAge: 5,
    dogBio: 'Street-smart softie.',
    dogPhoto: 'https://images.unsplash.com/photo-1518717758536-85ae29035b6d?w=600&q=80',
    purposes: ['playdate', 'owner-hangout'],
    ownerAge: 31,
    ownerBio: 'Rescue advocate in Andheri.',
    neighborhood: 'Andheri West',
    ownerPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80',
  },
];

export async function ensureSeedData(): Promise<void> {
  const existing = await sql<{ count: string }>('select count(*)::text as count from users');
  if (Number(existing[0]?.count ?? 0) > 0) return;

  const userIds: string[] = [];
  for (const user of SEED_USERS) {
    const id = newId('user');
    userIds.push(id);
    await sql(
      `insert into users (
        id, email, name, dog_name, dog_breed, dog_age, dog_bio, dog_photo, purposes,
        owner_age, owner_bio, neighborhood, owner_photo, setup_complete, created_at, last_active_at
      ) values (
        $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,true,
        now() - ($14 || ' days')::interval,
        now() - ($15 || ' hours')::interval
      )`,
      [
        id,
        user.email,
        user.name,
        user.dogName,
        user.dogBreed,
        user.dogAge,
        user.dogBio,
        user.dogPhoto,
        JSON.stringify(user.purposes),
        user.ownerAge,
        user.ownerBio,
        user.neighborhood,
        user.ownerPhoto,
        String(Math.floor(Math.random() * 14) + 1),
        String(Math.floor(Math.random() * 48)),
      ],
    );

    await sql(
      `insert into events (id, user_id, name, properties, created_at)
       values ($1,$2,'user_signed_up',$3::jsonb, now() - ($4 || ' days')::interval)`,
      [newId('evt'), id, JSON.stringify({ email: user.email }), String(Math.floor(Math.random() * 14) + 1)],
    );
    await sql(
      `insert into events (id, user_id, name, properties, created_at)
       values ($1,$2,'profile_completed','{}'::jsonb, now() - ($3 || ' days')::interval)`,
      [newId('evt'), id, String(Math.floor(Math.random() * 12) + 1)],
    );
  }

  const demoDogs = [
    { id: '1', name: 'Bruno', breed: 'Labrador Retriever', photo: SEED_USERS[0].dogPhoto, owner: 'Priya', neighborhood: 'Bandra West' },
    { id: '2', name: 'Mochi', breed: 'Shiba Inu', photo: SEED_USERS[1].dogPhoto, owner: 'Arjun', neighborhood: 'Juhu' },
    { id: '3', name: 'Cookie', breed: 'Golden Retriever', photo: SEED_USERS[2].dogPhoto, owner: 'Neha', neighborhood: 'Powai' },
    { id: '4', name: 'Pepper', breed: 'Beagle', photo: SEED_USERS[3].dogPhoto, owner: 'Rahul', neighborhood: 'Khar' },
    { id: '5', name: 'Nimbus', breed: 'Husky Mix', photo: SEED_USERS[4].dogPhoto, owner: 'Sara', neighborhood: 'Versova' },
  ];

  for (let i = 0; i < userIds.length; i++) {
    const userId = userIds[i];
    for (let s = 0; s < 8; s++) {
      const dog = demoDogs[s % demoDogs.length];
      const liked = Math.random() > 0.35;
      await sql(
        `insert into swipes (id, user_id, target_dog_id, liked, created_at)
         values ($1,$2,$3,$4, now() - ($5 || ' hours')::interval)`,
        [newId('swipe'), userId, dog.id, liked, String(Math.floor(Math.random() * 72) + 1)],
      );
      await sql(
        `insert into events (id, user_id, name, properties, created_at)
         values ($1,$2,'swipe',$3::jsonb, now() - ($4 || ' hours')::interval)`,
        [
          newId('evt'),
          userId,
          JSON.stringify({ liked, targetDogId: dog.id }),
          String(Math.floor(Math.random() * 72) + 1),
        ],
      );
    }
  }

  const matchPairs = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [4, 5],
    [5, 0],
  ] as const;

  for (const [userIdx, dogIdx] of matchPairs) {
    const userId = userIds[userIdx];
    const dog = demoDogs[dogIdx % demoDogs.length];
    const matchId = newId('match');
    await sql(
      `insert into matches (
        id, user_id, dog_id, dog_name, dog_breed, dog_photo, owner_name, neighborhood, matched_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8, now() - ($9 || ' hours')::interval)`,
      [
        matchId,
        userId,
        dog.id,
        dog.name,
        dog.breed,
        dog.photo,
        dog.owner,
        dog.neighborhood,
        String(Math.floor(Math.random() * 60) + 2),
      ],
    );
    await sql(
      `insert into events (id, user_id, name, properties, created_at)
       values ($1,$2,'match_created',$3::jsonb, now() - ($4 || ' hours')::interval)`,
      [
        newId('evt'),
        userId,
        JSON.stringify({ matchId, dogId: dog.id }),
        String(Math.floor(Math.random() * 60) + 2),
      ],
    );

    const welcome = `Hey! ${dog.owner} here — ${dog.name} would love to meet up!`;
    await sql(
      `insert into messages (id, match_id, user_id, sender, body, created_at)
       values ($1,$2,$3,'them',$4, now() - ($5 || ' hours')::interval)`,
      [newId('msg'), matchId, userId, welcome, String(Math.floor(Math.random() * 48) + 2)],
    );
    await sql(
      `insert into messages (id, match_id, user_id, sender, body, created_at)
       values ($1,$2,$3,'me',$4, now() - ($5 || ' hours')::interval)`,
      [
        newId('msg'),
        matchId,
        userId,
        'Would love that — free this weekend?',
        String(Math.floor(Math.random() * 36) + 1),
      ],
    );
    await sql(
      `insert into events (id, user_id, name, properties, created_at)
       values ($1,$2,'message_sent',$3::jsonb, now() - ($4 || ' hours')::interval)`,
      [newId('evt'), userId, JSON.stringify({ matchId }), String(Math.floor(Math.random() * 36) + 1)],
    );
  }

  console.log('seed: inserted demo users, swipes, matches, and messages');
}
