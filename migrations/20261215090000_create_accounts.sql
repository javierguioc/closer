-- create accounts: where money lives (cash, bank, savings, investments, crypto, property, cards,
-- loans). Entries gain an account, a destination account for transfers, and labels; two new
-- entry kinds: «transfer» between accounts and «adjustment» (a change of value). Owner-only RLS.
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  kind            text not null check (kind in ('cash', 'checking', 'savings', 'investment', 'crypto', 'retirement', 'property', 'credit', 'loan')),
  opening_balance numeric(16, 2) not null default 0 check (abs(opening_balance) < 1e13),
  created_at      timestamptz not null default now()
);

create index accounts_owner_idx on public.accounts (owner_id);

alter table public.accounts enable row level security;

create policy "accounts_select_own" on public.accounts for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "accounts_insert_own" on public.accounts for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "accounts_update_own" on public.accounts for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "accounts_delete_own" on public.accounts for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.accounts to authenticated;

alter table public.entries
  add column account_id    uuid references public.accounts(id) on delete set null,
  add column to_account_id uuid references public.accounts(id) on delete set null,
  add column tags          text[] not null default '{}' check (cardinality(tags) <= 5);

alter table public.entries drop constraint entries_kind_check;
alter table public.entries add constraint entries_kind_check
  check (kind in ('expense', 'income', 'transfer', 'adjustment'));

-- An adjustment carries its sign (a fall in value is negative); everything else stays positive.
alter table public.entries drop constraint entries_amount_check;
alter table public.entries add constraint entries_amount_check
  check (amount <> 0 and (kind = 'adjustment' or amount > 0));

alter table public.entries drop constraint entries_category_check;
alter table public.entries add constraint entries_category_check
  check (category in ('food', 'transport', 'home', 'shopping', 'fun', 'health', 'bills', 'education', 'giving', 'other', 'income', 'transfer', 'adjustment'));

-- A transfer needs both ends, and they differ.
alter table public.entries add constraint entries_transfer_check
  check (kind <> 'transfer' or (account_id is not null and to_account_id is not null and account_id <> to_account_id));

-- An entry can only point at the owner's own accounts.
create or replace function public.entries_own_accounts() returns trigger
  language plpgsql security invoker set search_path = public as $$
begin
  if new.account_id is not null and not exists (select 1 from public.accounts a where a.id = new.account_id and a.owner_id = new.owner_id) then
    raise exception 'account not found' using errcode = '23503';
  end if;
  if new.to_account_id is not null and not exists (select 1 from public.accounts a where a.id = new.to_account_id and a.owner_id = new.owner_id) then
    raise exception 'account not found' using errcode = '23503';
  end if;
  return new;
end $$;

create trigger entries_own_accounts before insert or update on public.entries
  for each row execute function public.entries_own_accounts();
