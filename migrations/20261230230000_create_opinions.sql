-- create opinions: what people who tried Closer say about it, from the card at the end of Today.
-- Anonymous on purpose: no user id, no address, nothing that leads back to a person. Server only, like
-- `ai_calls`: no policies and no grants for people, so nobody can read what others wrote. `place` tells
-- the demo from a signed-in session; 'check' is our own live check, never counted as a person.
create table public.opinions (
  id         uuid primary key default gen_random_uuid(),
  helps      text not null check (helps in ('yes', 'maybe', 'no')),
  words      text check (length(words) between 1 and 400),
  lang       text not null check (lang in ('en', 'es')),
  place      text not null check (place in ('demo', 'account', 'check')),
  created_at timestamptz not null default now()
);

alter table public.opinions enable row level security;
grant select, insert, update, delete on public.opinions to service_role;
