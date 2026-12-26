-- create deals: «the deal of the week», a promise the user accepted: in one everyday category, spend
-- up to `week_limit` in the seven days from `start_day`, against a usual week of `usual`. The app
-- checks the result against the entries, so nothing about it is stored here. Owner-only RLS.
create table public.deals (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  start_day  date not null,
  category   text not null check (category in ('food', 'transport', 'shopping', 'fun')),
  usual      numeric(16, 2) not null check (usual > 0 and usual < 1e13),
  week_limit numeric(16, 2) not null check (week_limit > 0),
  created_at timestamptz not null default now(),
  unique (owner_id, start_day),
  constraint deals_limit_check check (week_limit < usual)
);

alter table public.deals enable row level security;

create policy "deals_select_own" on public.deals for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "deals_insert_own" on public.deals for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "deals_update_own" on public.deals for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "deals_delete_own" on public.deals for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.deals to authenticated;
