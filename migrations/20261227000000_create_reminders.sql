-- create reminders: one row per device that asked for a daily reminder. `endpoint` is the address the
-- browser's push service gave that device; `next_at` is when it is due, so the hourly clock reads only
-- the rows it needs. The clock (server, service_role) moves `next_at` on before it sends, so nobody is
-- reminded twice. Owner-only RLS, like every other table.
create table public.reminders (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  endpoint   text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  hour       smallint not null check (hour between 0 and 23),
  zone       text not null check (length(zone) between 1 and 64),
  next_at    timestamptz not null,
  created_at timestamptz not null default now()
);

create index reminders_next_at_idx on public.reminders (next_at);
create index reminders_owner_idx on public.reminders (owner_id);

alter table public.reminders enable row level security;

create policy "reminders_select_own" on public.reminders for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "reminders_insert_own" on public.reminders for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "reminders_update_own" on public.reminders for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "reminders_delete_own" on public.reminders for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.reminders to authenticated;
grant select, update, delete on public.reminders to service_role;

-- Ten devices are plenty for a person; more would only make the clock call out for nothing.
create function public.reminders_limit() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.reminders r where r.owner_id = new.owner_id) >= 10 then
    raise exception 'too many devices' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger reminders_limit before insert on public.reminders
  for each row execute function public.reminders_limit();
