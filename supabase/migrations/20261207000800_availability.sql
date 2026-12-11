-- Enjoy · V2 · J11 · Calendrier de dispos (+ J12 suggestions).
-- Données les plus sensibles de l'app : privées par défaut, visibles seulement avec consentement (opt-in).
-- Personne ne lit la table des autres : seules des fonctions filtrent sur le consentement.

create table public.availability_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  visible boolean not null default false,
  consented_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint consent_when_visible check (not visible or consented_at is not null)
);
alter table public.availability_prefs enable row level security;
create policy avail_prefs_own on public.availability_prefs for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.availability_prefs from anon, authenticated;
revoke all on public.availability_prefs from anon;

create table public.availability (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index availability_day on public.availability (day);
alter table public.availability enable row level security;
create policy avail_own_read on public.availability for select to authenticated using (user_id = auth.uid());
create policy avail_own_insert on public.availability for insert to authenticated
  with check (user_id = auth.uid() and public.can_write() and day between public.local_today() and public.local_today() + 28);
create policy avail_own_delete on public.availability for delete to authenticated using (user_id = auth.uid());
revoke update on public.availability from anon, authenticated;
revoke all on public.availability from anon;

-- Rendre ses dispos visibles (ou non). Le consentement est daté ; retirer le consentement cache tout de suite.
create or replace function public.set_availability_visible(p_visible boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write() then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.availability_prefs (user_id, visible, consented_at, updated_at)
    values (auth.uid(), p_visible, case when p_visible then now() end, now())
    on conflict (user_id) do update set visible = p_visible,
      consented_at = case when p_visible then now() else null end, updated_at = now();
end $$;

-- Qui est libre ce jour-là : seulement les comptes visibles (opt-in), non bannis, connectés pour lire.
create or replace function public.free_on(p_day date, p_zone text default null, p_level text default null)
returns table (user_id uuid, pseudo text, zone_id text, level text)
language sql stable security definer set search_path = public as $$
  select p.id, p.pseudo::text, p.zone_id, p.level
  from public.availability a
  join public.availability_prefs v on v.user_id = a.user_id and v.visible
  join public.profiles p on p.id = a.user_id and p.banned_at is null
  where auth.uid() is not null and a.day = p_day
    and (p_zone is null or p.zone_id = p_zone)
    and (p_level is null or p.level = p_level or p.level = 'all')
  order by p.pseudo
$$;

-- J12 · Suggestions : nombre de personnes visibles de mon niveau, libres chaque jour des 7 prochains jours.
-- Des comptes seulement, jamais d'identité ; les comptes sans opt-in ne sont jamais comptés.
create or replace function public.availability_suggestions()
returns table (day date, n integer)
language sql stable security definer set search_path = public as $$
  with me as (select id, level, zone_id from public.profiles where id = auth.uid())
  select a.day, count(distinct a.user_id)::int
  from public.availability a
  join public.availability_prefs v on v.user_id = a.user_id and v.visible
  join public.profiles p on p.id = a.user_id and p.banned_at is null
  cross join me
  where a.user_id <> me.id
    and a.day between public.local_today() and public.local_today() + 6
    and (me.level is null or p.level = me.level or p.level = 'all' or me.level = 'all')
  group by a.day
  having count(distinct a.user_id) >= 2
  order by a.day
$$;

-- Purge de fin de saison : les dispos partent aussi.
create or replace function public.purge_availability() returns void
language sql security definer set search_path = public as $$
  delete from public.availability;
  update public.availability_prefs set visible = false, consented_at = null, updated_at = now();
$$;
revoke execute on function public.purge_availability() from public, anon, authenticated;

-- La purge de fin de saison efface aussi les dispos.
create or replace function public.season_purge(p_inactive_before timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n_msg integer; n_mem integer; n_act integer; n_users integer;
begin
  delete from public.notifications;
  perform public.purge_availability();
  delete from public.chat_messages; get diagnostics n_msg = row_count;
  delete from public.chat_reads;
  delete from public.activity_members; get diagnostics n_mem = row_count;
  delete from public.activities where ends_at < now(); get diagnostics n_act = row_count;
  delete from public.hidden_content where target_type = 'message';
  delete from auth.users u where exists (
    select 1 from public.profiles p where p.id = u.id and p.last_seen_at < p_inactive_before and p.role = 'member'
  ) or not exists (select 1 from public.profiles p where p.id = u.id);
  get diagnostics n_users = row_count;
  insert into public.audit_log (action, detail) values ('season_purge',
    jsonb_build_object('messages', n_msg, 'memberships', n_mem, 'activities', n_act, 'accounts', n_users));
  return jsonb_build_object('messages', n_msg, 'memberships', n_mem, 'activities', n_act, 'accounts', n_users);
end $$;
