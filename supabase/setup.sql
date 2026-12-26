-- Run this in the Supabase SQL editor for the Free Shitty Mouse project.
-- The browser uses the publishable key and may only call these two functions.

create table if not exists public.play_stats (
  id integer primary key default 1 check (id = 1),
  play_count bigint not null default 0
);

insert into public.play_stats (id, play_count)
values (1, 0)
on conflict (id) do nothing;

alter table public.play_stats enable row level security;

revoke all on table public.play_stats from anon, authenticated, public;

create or replace function public.get_play_count()
returns bigint
language sql
security definer
set search_path = public
as $$
  select play_count from public.play_stats where id = 1;
$$;

create or replace function public.increment_play_count()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count bigint;
begin
  update public.play_stats
    set play_count = play_count + 1
    where id = 1
    returning play_count into new_count;
  return new_count;
end;
$$;

revoke all on function public.get_play_count() from public;
revoke all on function public.increment_play_count() from public;
grant execute on function public.get_play_count() to anon, authenticated;
grant execute on function public.increment_play_count() to anon, authenticated;
