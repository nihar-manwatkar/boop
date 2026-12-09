import type { MeetPurpose, TrainingLevel } from '../types';

/** Stable test cohort used by demo store + Supabase seed_catalog. */
export interface TestCohortProfile {
  userId: string;
  petId: string;
  phone: string;
  neighborhood: string;
  distanceKm: number;
  pet: {
    name: string;
    breed: string;
    age: number;
    size: 'small' | 'medium' | 'large';
    energy: 'chill' | 'moderate' | 'high';
    trainingLevel: TrainingLevel;
    bio: string;
    traits: string[];
    purposes: MeetPurpose[];
    photos: string[];
  };
  parent: {
    name: string;
    age: number;
    bio: string;
    photo: string;
    interests: string[];
  };
}

/**
 * Five Mumbai launch test parents — the only density profiles shipped for QA.
 * Same records are inserted into public.seed_catalog (migration 007).
 */
export const TEST_COHORT: TestCohortProfile[] = [
  {
    userId: 'user_test_bruno',
    petId: 'pet_test_bruno',
    phone: '+919800000001',
    neighborhood: 'Bandra West',
    distanceKm: 1.2,
    pet: {
      name: 'Bruno',
      breed: 'Labrador Retriever',
      age: 3,
      size: 'large',
      energy: 'high',
      trainingLevel: 'good-recall',
      bio: 'Loves tennis balls more than life itself. Will trade belly rubs for treats any day.',
      traits: ['Friendly', 'Fetch obsessed', 'Good with kids'],
      purposes: ['playdate', 'park-buddy'],
      photos: [
        'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80',
        'https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=80',
      ],
    },
    parent: {
      name: 'Priya Sharma',
      age: 28,
      bio: 'Product designer, weekend hiker. Bruno is my co-pilot around Carter Road.',
      photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
      interests: ['Hiking', 'Coffee', 'Parks'],
    },
  },
  {
    userId: 'user_test_mochi',
    petId: 'pet_test_mochi',
    phone: '+919800000002',
    neighborhood: 'Juhu',
    distanceKm: 2.4,
    pet: {
      name: 'Mochi',
      breed: 'Shiba Inu',
      age: 2,
      size: 'medium',
      energy: 'moderate',
      trainingLevel: 'leash-manners',
      bio: 'Dignified but secretly loves cuddles. Judges you silently until you earn trust.',
      traits: ['Independent', 'Loyal', 'Cat-like'],
      purposes: ['breed-social', 'owner-hangout'],
      photos: [
        'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80',
        'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=600&q=80',
      ],
    },
    parent: {
      name: 'Arjun Mehta',
      age: 32,
      bio: 'Architect near Juhu Beach. Mochi runs the household schedule.',
      photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
      interests: ['Design', 'Beach walks', 'Photography'],
    },
  },
  {
    userId: 'user_test_cookie',
    petId: 'pet_test_cookie',
    phone: '+919800000003',
    neighborhood: 'Andheri East',
    distanceKm: 0.8,
    pet: {
      name: 'Cookie',
      breed: 'Golden Retriever',
      age: 1,
      size: 'medium',
      energy: 'high',
      trainingLevel: 'puppy-basics',
      bio: 'Puppy energy in a forever-young body. Mud puddles are her spa day.',
      traits: ['Playful', 'Gentle', 'Mud lover'],
      purposes: ['playdate', 'puppy-social'],
      photos: [
        'https://images.unsplash.com/photo-1633722715463-d30f4f325e24?w=600&q=80',
        'https://images.unsplash.com/photo-1558787533-aa3d9beee8a7?w=600&q=80',
      ],
    },
    parent: {
      name: 'Sneha Iyer',
      age: 25,
      bio: 'Vet student. Cookie is my practice patient (and boss).',
      photo: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
      interests: ['Animals', 'Reading', 'Cafes'],
    },
  },
  {
    userId: 'user_test_raja',
    petId: 'pet_test_raja',
    phone: '+919800000004',
    neighborhood: 'Dadar',
    distanceKm: 3.1,
    pet: {
      name: 'Raja',
      breed: 'Indian Pariah',
      age: 4,
      size: 'medium',
      energy: 'moderate',
      trainingLevel: 'advanced',
      bio: 'Street-smart rescue with the biggest heart. Protective of his pack.',
      traits: ['Smart', 'Protective', 'Rescue'],
      purposes: ['park-buddy', 'training'],
      photos: [
        'https://images.unsplash.com/photo-1537151628337-7a05e90e005f?w=600&q=80',
        'https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80',
      ],
    },
    parent: {
      name: 'Vikram Desai',
      age: 35,
      bio: 'Teacher in Dadar. Raja found us, not the other way around.',
      photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80',
      interests: ['Teaching', 'Morning walks', 'Cricket'],
    },
  },
  {
    userId: 'user_test_luna',
    petId: 'pet_test_luna',
    phone: '+919800000005',
    neighborhood: 'Powai',
    distanceKm: 4.5,
    pet: {
      name: 'Luna',
      breed: 'Husky',
      age: 2,
      size: 'large',
      energy: 'high',
      trainingLevel: 'not-started',
      bio: 'Talks back. Literally. Needs a running buddy or she redecorates the sofa.',
      traits: ['Vocal', 'Energetic', 'Dramatic'],
      purposes: ['playdate', 'park-buddy', 'training'],
      photos: [
        'https://images.unsplash.com/photo-1605568427561-40dd23c2acea?w=600&q=80',
        'https://images.unsplash.com/photo-1477884213362-aa21b0e8aa9a?w=600&q=80',
      ],
    },
    parent: {
      name: 'Meera Kapoor',
      age: 29,
      bio: 'Marathon runner around Powai Lake. Luna is my personal trainer.',
      photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
      interests: ['Running', 'Fitness', 'Travel'],
    },
  },
];

/** Fixed UUIDs for Supabase seed_catalog rows (must match migration 007). */
export const TEST_COHORT_SEED_IDS = [
  'a1000001-0000-4000-8000-000000000001',
  'a1000001-0000-4000-8000-000000000002',
  'a1000001-0000-4000-8000-000000000003',
  'a1000001-0000-4000-8000-000000000004',
  'a1000001-0000-4000-8000-000000000005',
] as const;
