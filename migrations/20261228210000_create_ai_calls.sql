-- create ai_calls: how many AI calls each caller made today, one count for every server that is running.
-- Server only: no policies and no grants for people, so neither a visitor nor a signed-in user can read
-- or reset a count. `caller` is a keyed hash that changes every day, never an address or a user id, and
-- the rows of past days are deleted by the next call.
create table public.ai_calls (
  day    date not null,
  caller text not null check (length(caller) between 1 and 80),
  used   integer not null check (used > 0),
  primary key (day, caller)
);

alter table public.ai_calls enable row level security;
grant select, insert, update, delete on public.ai_calls to service_role;

-- Counts one call and says whether it fits. The check and the count are one statement, so calls that
-- arrive together cannot both take the last place. The demo also shares a cap among all its visitors.
create function public.take_ai_call(p_caller text, p_cap integer, p_shared text default null, p_shared_cap integer default null)
  returns boolean language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if p_cap < 1 or p_shared_cap < 1 then
    return false;
  end if;
  delete from public.ai_calls c where c.day < today;
  insert into public.ai_calls as c (day, caller, used) values (today, p_caller, 1)
    on conflict (day, caller) do update set used = c.used + 1 where c.used < p_cap;
  if not found then
    return false;
  end if;
  if p_shared is not null and p_shared_cap is not null then
    insert into public.ai_calls as c (day, caller, used) values (today, p_shared, 1)
      on conflict (day, caller) do update set used = c.used + 1 where c.used < p_shared_cap;
    return found;
  end if;
  return true;
end $$;

-- Postgres lets everybody run a new function; this one is for the server.
revoke all on function public.take_ai_call(text, integer, text, integer) from public, anon, authenticated;
grant execute on function public.take_ai_call(text, integer, text, integer) to service_role;
