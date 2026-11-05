-- Records which version of the terms each person accepted at signup, and when.
alter table public.profiles
  add column terms_version text,
  add column terms_accepted_at timestamptz;
