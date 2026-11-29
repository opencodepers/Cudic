-- External games: a build hosted elsewhere (itch.io) listed in the gallery.
-- The row has no files; the game page frames embed_url directly, so the host
-- keeps serving its own build (and can pull it without touching Cudic).
alter table public.games add column if not exists embed_url text;
