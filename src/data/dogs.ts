import { TEST_COHORT } from './testCohort';
import type { DogProfile } from '../types';

/** Thin adapter over the 5-person TEST_COHORT (no extra frontend-only dogs). */
export const DOG_PROFILES: DogProfile[] = TEST_COHORT.map((c) => ({
  id: c.petId,
  name: c.pet.name,
  breed: c.pet.breed,
  age: c.pet.age,
  size: c.pet.size,
  energy: c.pet.energy,
  trainingLevel: c.pet.trainingLevel,
  bio: c.pet.bio,
  photos: c.pet.photos,
  traits: c.pet.traits,
  purposes: c.pet.purposes,
  distanceKm: c.distanceKm,
  ownerId: c.userId,
  owner: {
    name: c.parent.name,
    age: c.parent.age,
    bio: c.parent.bio,
    photos: [c.parent.photo],
    neighborhood: c.neighborhood,
  },
  isSeed: false,
}));
