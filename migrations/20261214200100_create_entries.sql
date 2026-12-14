-- create entries: what the user spent or earned, by day. Owner-only, row level security.
create table public.entries (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  day        date not null,
  kind       text not null check (kind in ('expense', 'income')),
  amount     numeric(16, 2) not null check (amount > 0),
  category   text not null check (category in ('food', 'transport', 'home', 'shopping', 'fun', 'health', 'bills', 'education', 'giving', 'other', 'income')),
  note       text not null default '' check (char_length(note) <= 80),
  source     text not null default 'manual' check (source in ('text', 'photo', 'manual', 'demo')),
  created_at timestamptz not null default now()
);

create index entries_owner_day_idx on public.entries (owner_id, day);

alter table public.entries enable row level security;

create policy "entries_select_own" on public.entries for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "entries_insert_own" on public.entries for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "entries_update_own" on public.entries for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "entries_delete_own" on public.entries for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.entries to authenticated;
