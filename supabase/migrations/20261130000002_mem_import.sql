-- Mem import: remember which source note an entry came from, so importing the
-- same export twice adds nothing new.
alter table public.entries add column import_key text check (import_key is null or char_length(import_key) <= 300);
create unique index entries_user_import_key_idx on public.entries (user_id, import_key) where import_key is not null;
