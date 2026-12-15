-- goal modes: a goal is for a person, a household or a startup. Households list their members;
-- startups keep customers, churn and the cap table with the goal. New family and startup goal
-- kinds, and business spending categories. Row level security is unchanged (owner-only).
alter table public.goals
  add column mode    text not null default 'personal' check (mode in ('personal', 'family', 'startup')),
  add column members text[] not null default '{}' check (cardinality(members) <= 8),
  add column startup jsonb check (startup is null or (jsonb_typeof(startup) = 'object' and pg_column_size(startup) < 8192));

alter table public.goals drop constraint goals_kind_check;
alter table public.goals add constraint goals_kind_check
  check (kind in ('million', 'home', 'safety', 'trip', 'custom', 'car', 'debt', 'education', 'runway'));

alter table public.entries drop constraint entries_category_check;
alter table public.entries add constraint entries_category_check
  check (category in ('food', 'transport', 'home', 'shopping', 'fun', 'health', 'bills', 'education', 'giving', 'other',
                      'payroll', 'software', 'marketing', 'contractors', 'taxes',
                      'income', 'transfer', 'adjustment'));
