-- Dy. Wardens (e.g. Block RT who can also oversee all same-gender blocks)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_view_all_blocks BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.can_view_all_blocks IS
  'When true, warden UI can toggle between assigned block and all same-gender blocks.';
