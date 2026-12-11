export const DELETE_REASONS = [
  'I found playmates for my dog',
  'I’m not getting matches',
  'I’m taking a break',
  'I have privacy concerns',
  'I get too many notifications',
  'I had a bad experience with another user',
  'I created this account by mistake',
  'Other',
] as const;

export type DeleteReason = (typeof DELETE_REASONS)[number];
