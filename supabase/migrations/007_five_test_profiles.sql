-- Replace the large frontend-style seed dump with exactly 5 QA profiles.
-- IDs are stable so discover/matches stay predictable across environments.

delete from public.seed_messages;
delete from public.seed_matches;
delete from public.seed_catalog;

insert into public.seed_catalog (
  id, name, breed, age, size, energy, bio, traits, purposes, photos,
  owner_name, owner_age, owner_bio, owner_photo, neighborhood, distance_km
) values
(
  'a1000001-0000-4000-8000-000000000001',
  'Bruno', 'Labrador Retriever', 3, 'large', 'high',
  'Loves tennis balls more than life itself. Will trade belly rubs for treats any day.',
  array['Friendly','Fetch obsessed','Good with kids'],
  array['playdate','park-buddy'],
  array['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80','https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=80'],
  'Priya Sharma', 28,
  'Product designer, weekend hiker. Bruno is my co-pilot around Carter Road.',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
  'Bandra West', 1.2
),
(
  'a1000001-0000-4000-8000-000000000002',
  'Mochi', 'Shiba Inu', 2, 'medium', 'moderate',
  'Dignified but secretly loves cuddles. Judges you silently until you earn trust.',
  array['Independent','Loyal','Cat-like'],
  array['breed-social','owner-hangout'],
  array['https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80','https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=600&q=80'],
  'Arjun Mehta', 32,
  'Architect near Juhu Beach. Mochi runs the household schedule.',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
  'Juhu', 2.4
),
(
  'a1000001-0000-4000-8000-000000000003',
  'Cookie', 'Golden Retriever', 1, 'medium', 'high',
  'Puppy energy in a forever-young body. Mud puddles are her spa day.',
  array['Playful','Gentle','Mud lover'],
  array['playdate','puppy-social'],
  array['https://images.unsplash.com/photo-1633722715463-d30f4f325e24?w=600&q=80','https://images.unsplash.com/photo-1558787533-aa3d9beee8a7?w=600&q=80'],
  'Sneha Iyer', 25,
  'Vet student. Cookie is my practice patient (and boss).',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
  'Andheri East', 0.8
),
(
  'a1000001-0000-4000-8000-000000000004',
  'Raja', 'Indian Pariah', 4, 'medium', 'moderate',
  'Street-smart rescue with the biggest heart. Protective of his pack.',
  array['Smart','Protective','Rescue'],
  array['park-buddy','training'],
  array['https://images.unsplash.com/photo-1537151628337-7a05e90e005f?w=600&q=80','https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80'],
  'Vikram Desai', 35,
  'Teacher in Dadar. Raja found us, not the other way around.',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80',
  'Dadar', 3.1
),
(
  'a1000001-0000-4000-8000-000000000005',
  'Luna', 'Husky', 2, 'large', 'high',
  'Talks back. Literally. Needs a running buddy or she redecorates the sofa.',
  array['Vocal','Energetic','Dramatic'],
  array['playdate','park-buddy','training'],
  array['https://images.unsplash.com/photo-1605568427561-40dd23c2acea?w=600&q=80','https://images.unsplash.com/photo-1477884213362-aa21b0e8aa9a?w=600&q=80'],
  'Meera Kapoor', 29,
  'Marathon runner around Powai Lake. Luna is my personal trainer.',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
  'Powai', 4.5
);
