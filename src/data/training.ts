import type { TrainingLevel } from '../types';

export const TRAINING_LEVELS: { id: TrainingLevel; label: string; hint: string }[] = [
  { id: 'not-started', label: 'Not started', hint: 'No formal training yet' },
  { id: 'puppy-basics', label: 'Puppy basics', hint: 'Sit, stay, and their name' },
  { id: 'leash-manners', label: 'Leash manners', hint: 'Walks without pulling' },
  { id: 'good-recall', label: 'Good recall', hint: 'Comes when called' },
  { id: 'advanced', label: 'Advanced', hint: 'Reliable off leash' },
];

export function trainingLabel(level?: TrainingLevel) {
  return TRAINING_LEVELS.find((item) => item.id === level)?.label;
}
