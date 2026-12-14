-- create quiet_days: days the user marked «no spending today»; they keep the streak alive.
create table public.quiet_days (
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, day)
);

alter table public.quiet_days enable row level security;

create policy "quiet_days_select_own" on public.quiet_days for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "quiet_days_insert_own" on public.quiet_days for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "quiet_days_update_own" on public.quiet_days for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "quiet_days_delete_own" on public.quiet_days for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.quiet_days to authenticated;
