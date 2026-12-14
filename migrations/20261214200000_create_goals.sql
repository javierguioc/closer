-- create goals: the user's North Star. Owner-only, row level security.
create table public.goals (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  kind            text not null check (kind in ('million', 'home', 'safety', 'trip', 'custom')),
  title           text not null check (char_length(title) between 1 and 80),
  target          numeric(16, 2) not null check (target > 0),
  currency        text not null check (currency in ('COP', 'USD', 'MXN', 'EUR')),
  starting_amount numeric(16, 2) not null default 0 check (starting_amount >= 0),
  monthly_income  numeric(16, 2) not null default 0 check (monthly_income >= 0),
  savings_rate    numeric(4, 3) not null default 0.2 check (savings_rate between 0 and 0.9),
  start_date      date not null default current_date,
  target_date     date,
  pledge_rate     numeric(4, 3) not null default 0.01 check (pledge_rate between 0 and 0.1),
  cause           text check (char_length(cause) <= 80),
  created_at      timestamptz not null default now()
);

create index goals_owner_id_idx on public.goals (owner_id);

alter table public.goals enable row level security;

create policy "goals_select_own" on public.goals for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "goals_insert_own" on public.goals for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "goals_update_own" on public.goals for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "goals_delete_own" on public.goals for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.goals to authenticated;
