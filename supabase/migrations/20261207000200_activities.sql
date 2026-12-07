-- Enjoy · J1 · Activités, inscriptions, liste d'attente.

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  category text not null check (category in ('ski', 'sport', 'bar', 'soiree', 'autre')),
  zone_id text not null references public.zones (id),
  place text not null check (char_length(btrim(place)) between 2 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer check (capacity is null or capacity between 2 and 30),
  level text not null default 'all' check (level in ('all', 'intermediate', 'confirmed')),
  description text check (description is null or char_length(description) <= 500),
  visitors_allowed boolean not null default true,
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 200),
  cancelled_at timestamptz,
  going_count integer not null default 0,
  waitlist_count integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint ends_after_start check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours')
);
create index activities_upcoming on public.activities (ends_at) where status = 'active' and not hidden;
create index activities_creator on public.activities (creator_id);
alter table public.activities enable row level security;

-- Lien externe : visible seulement des inscrits (table à part, RLS dédiée).
create table public.activity_links (
  activity_id uuid primary key references public.activities (id) on delete cascade,
  external_url text not null check (external_url ~ '^https://[^\s]+$' and char_length(external_url) <= 300)
);
alter table public.activity_links enable row level security;

create table public.activity_members (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  state text not null check (state in ('going', 'waitlist', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index activity_members_user on public.activity_members (user_id, state);
create index activity_members_wait on public.activity_members (activity_id, state, joined_at);
alter table public.activity_members enable row level security;

-- Activité visible (non masquée) ?
create or replace function public.activity_ended(a public.activities) returns boolean
language sql stable as $$ select now() >= a.ends_at $$;

-- Inscrit (ou organisateur) de cette activité ?
create or replace function public.is_going(p_activity uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activity_members m
    where m.activity_id = p_activity and m.user_id = auth.uid() and m.state = 'going'
  )
$$;

-- Lecture : tout le monde voit les activités non masquées ; la modération voit tout.
create policy activities_read on public.activities for select
  using (not hidden or public.is_moderator());

-- Création directe interdite : passer par create_activity() (atomique, règles vérifiées).
revoke insert, update, delete on public.activities from anon, authenticated;

create policy links_read on public.activity_links for select to authenticated
  using (public.is_going(activity_id) or public.is_moderator());
revoke insert, update, delete on public.activity_links from anon, authenticated;
revoke all on public.activity_links from anon;

-- Participants : visibles seulement par les inscrits de l'activité (et la modération).
-- Chacun voit aussi sa propre ligne (liste d'attente, retrait).
create policy members_read on public.activity_members for select to authenticated
  using (user_id = auth.uid() or public.is_going(activity_id) or public.is_moderator());
revoke insert, update, delete on public.activity_members from anon, authenticated;
revoke all on public.activity_members from anon;

-- ---------------------------------------------------------------------------
-- Messages système du chat (définis ici, table créée dans la migration chat)
-- ---------------------------------------------------------------------------

-- Recalcule les compteurs publics d'une activité.
create or replace function public.refresh_activity_counts(p_activity uuid) returns void
language sql security definer set search_path = public as $$
  update public.activities a set
    going_count = (select count(*) from public.activity_members m where m.activity_id = a.id and m.state = 'going'),
    waitlist_count = (select count(*) from public.activity_members m where m.activity_id = a.id and m.state = 'waitlist')
  where a.id = p_activity
$$;

-- Fait passer la liste d'attente en inscrits tant qu'il reste des places.
create or replace function public.promote_waitlist(p_activity uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.activities;
  free_places integer;
  m record;
begin
  select * into a from public.activities where id = p_activity for update;
  if not found then return; end if;
  if a.status <> 'active' or now() >= a.ends_at then
    perform public.refresh_activity_counts(p_activity);
    return;
  end if;
  free_places := case when a.capacity is null then 1000000
    else a.capacity - (select count(*) from public.activity_members where activity_id = p_activity and state = 'going') end;
  for m in
    select user_id from public.activity_members
    where activity_id = p_activity and state = 'waitlist'
    order by joined_at, user_id
    limit greatest(free_places, 0)
  loop
    update public.activity_members set state = 'going', updated_at = now() where activity_id = p_activity and user_id = m.user_id;
    perform public.chat_system(p_activity, 'joined', m.user_id);
  end loop;
  perform public.refresh_activity_counts(p_activity);
end $$;

-- ---------------------------------------------------------------------------
-- Créer une activité
-- ---------------------------------------------------------------------------
create or replace function public.create_activity(
  p_title text,
  p_category text,
  p_zone text,
  p_place text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_capacity integer default 8,
  p_level text default 'all',
  p_description text default null,
  p_external_url text default null,
  p_visitors_allowed boolean default true,
  p_lang text default 'fr'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  active_count integer;
  new_id uuid;
begin
  if uid is null then raise exception 'auth_required' using errcode = '42501'; end if;
  if not public.can_publish() then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- Une activité à la fois par compte : verrou pour éviter de dépasser la limite en parallèle.
  perform pg_advisory_xact_lock(hashtext('activities:' || uid::text));
  select count(*) into active_count from public.activities
    where creator_id = uid and status = 'active' and ends_at > now();
  if active_count >= public.limit_for('max_active_activities') then
    raise exception 'activity_limit' using errcode = 'P0001', detail = active_count::text;
  end if;
  if p_starts_at < now() - interval '5 minutes' then
    raise exception 'starts_in_past' using errcode = 'P0001';
  end if;
  if p_starts_at > now() + make_interval(days => public.setting('max_days_ahead')) then
    raise exception 'starts_too_far' using errcode = 'P0001';
  end if;
  insert into public.activities (creator_id, title, category, zone_id, place, starts_at, ends_at, capacity, level, description, visitors_allowed, lang)
  values (
    uid, btrim(p_title), p_category, p_zone, btrim(p_place), p_starts_at,
    coalesce(p_ends_at, p_starts_at + make_interval(hours => public.setting('default_duration_hours'))),
    p_capacity, coalesce(p_level, 'all'), nullif(btrim(coalesce(p_description, '')), ''), coalesce(p_visitors_allowed, true), coalesce(p_lang, 'fr')
  ) returning id into new_id;
  if nullif(btrim(coalesce(p_external_url, '')), '') is not null then
    insert into public.activity_links (activity_id, external_url) values (new_id, btrim(p_external_url));
  end if;
  -- L'organisateur est inscrit d'office.
  insert into public.activity_members (activity_id, user_id, state) values (new_id, uid, 'going');
  perform public.chat_system(new_id, 'opened', null);
  perform public.refresh_activity_counts(new_id);
  return new_id;
end $$;

-- Modifier sa propre activité (champs éditables seulement).
create or replace function public.update_activity(
  p_id uuid, p_title text, p_place text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_capacity integer, p_level text, p_description text, p_external_url text, p_visitors_allowed boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare a public.activities;
begin
  select * into a from public.activities where id = p_id for update;
  if not found or a.creator_id <> auth.uid() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not public.can_publish() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if a.status <> 'active' or now() >= a.ends_at then raise exception 'activity_closed' using errcode = 'P0001'; end if;
  if p_capacity is not null and p_capacity < a.going_count and a.capacity is distinct from p_capacity then
    raise exception 'capacity_below_going' using errcode = 'P0001';
  end if;
  update public.activities set
    title = btrim(p_title), place = btrim(p_place), starts_at = p_starts_at,
    ends_at = coalesce(p_ends_at, p_starts_at + make_interval(hours => public.setting('default_duration_hours'))),
    capacity = p_capacity, level = coalesce(p_level, 'all'), description = nullif(btrim(coalesce(p_description, '')), ''),
    visitors_allowed = coalesce(p_visitors_allowed, true)
  where id = p_id;
  delete from public.activity_links where activity_id = p_id;
  if nullif(btrim(coalesce(p_external_url, '')), '') is not null then
    insert into public.activity_links (activity_id, external_url) values (p_id, btrim(p_external_url));
  end if;
  perform public.promote_waitlist(p_id);
end $$;

-- Annuler sa propre activité, avec un motif. Pas de suppression avant la purge de fin de saison.
create or replace function public.cancel_activity(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a public.activities;
begin
  select * into a from public.activities where id = p_id for update;
  if not found or a.creator_id <> auth.uid() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not public.can_write() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if a.status = 'cancelled' then return; end if;
  update public.activities set status = 'cancelled', cancelled_at = now(), cancel_reason = nullif(btrim(coalesce(p_reason, '')), '')
    where id = p_id;
  perform public.chat_system(p_id, 'cancelled', auth.uid());
end $$;

-- ---------------------------------------------------------------------------
-- Je viens / je ne viens plus
-- ---------------------------------------------------------------------------
create or replace function public.join_activity(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  a public.activities;
  existing public.activity_members;
  going integer;
  new_state text;
begin
  if uid is null then raise exception 'auth_required' using errcode = '42501'; end if;
  select * into me from public.profiles where id = uid;
  if not found or not public.can_write() then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into a from public.activities where id = p_id for update;
  if not found or (a.hidden and not public.is_moderator()) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if a.status <> 'active' then raise exception 'activity_cancelled' using errcode = 'P0001'; end if;
  if now() >= a.ends_at then raise exception 'activity_ended' using errcode = 'P0001'; end if;
  if me.status = 'visitor' and not a.visitors_allowed then raise exception 'seasonal_only' using errcode = '42501'; end if;
  select * into existing from public.activity_members where activity_id = p_id and user_id = uid;
  if found then
    if existing.state in ('going', 'waitlist') then return existing.state; end if;
    if existing.state = 'removed' then raise exception 'removed' using errcode = '42501'; end if;
  end if;
  select count(*) into going from public.activity_members where activity_id = p_id and state = 'going';
  new_state := case when a.capacity is null or going < a.capacity then 'going' else 'waitlist' end;
  -- clock_timestamp() : l'heure réelle d'arrivée départage la liste d'attente, même dans une transaction.
  insert into public.activity_members (activity_id, user_id, state, joined_at, updated_at)
  values (p_id, uid, new_state, clock_timestamp(), now())
  on conflict (activity_id, user_id) do update set state = excluded.state, joined_at = clock_timestamp(), updated_at = now();
  if new_state = 'going' then perform public.chat_system(p_id, 'joined', uid); end if;
  perform public.refresh_activity_counts(p_id);
  return new_state;
end $$;

create or replace function public.leave_activity(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  a public.activities;
begin
  if uid is null then raise exception 'auth_required' using errcode = '42501'; end if;
  select * into a from public.activities where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if a.creator_id = uid then raise exception 'organizer_cannot_leave' using errcode = 'P0001'; end if;
  update public.activity_members set state = 'left', updated_at = now()
    where activity_id = p_id and user_id = uid and state in ('going', 'waitlist');
  perform public.promote_waitlist(p_id);
  perform public.refresh_activity_counts(p_id);
end $$;

-- Retirer un inscrit : l'organisateur ou la modération. La personne ne peut plus revenir.
create or replace function public.remove_member(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.activities;
begin
  select * into a from public.activities where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not ((a.creator_id = auth.uid() and public.can_write()) or public.is_moderator()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_user = a.creator_id then raise exception 'organizer_cannot_leave' using errcode = 'P0001'; end if;
  update public.activity_members set state = 'removed', updated_at = now() where activity_id = p_id and user_id = p_user;
  perform public.audit('remove_member', 'activity', p_id::text, jsonb_build_object('user', p_user));
  perform public.promote_waitlist(p_id);
  perform public.refresh_activity_counts(p_id);
end $$;

-- Rang dans la liste d'attente (1 = prochain).
create or replace function public.waitlist_rank(p_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  select r from (
    select user_id, row_number() over (order by joined_at, user_id)::int as r
    from public.activity_members where activity_id = p_id and state = 'waitlist'
  ) x where user_id = auth.uid()
$$;

-- Lien externe d'une activité, pour un inscrit.
create or replace function public.activity_link(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select l.external_url from public.activity_links l
  where l.activity_id = p_id and (public.is_going(p_id) or public.is_moderator())
$$;

-- L'activité a-t-elle un lien externe ? (sans le révéler)
create or replace function public.activity_has_link(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.activity_links where activity_id = p_id)
$$;

-- Activités à venir par zone (pastilles du schéma).
create or replace function public.upcoming_by_zone() returns table (zone_id text, n integer)
language sql stable security definer set search_path = public as $$
  select zone_id, count(*)::int from public.activities
  where status = 'active' and not hidden and ends_at > now()
  group by zone_id
$$;

-- Une inscription qui disparaît (compte supprimé) libère sa place : compteurs et liste d'attente à jour.
create or replace function public.members_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.state = 'going' or old.state = 'waitlist' then
    perform public.promote_waitlist(old.activity_id);
  end if;
  return null;
end $$;
create trigger members_after_delete after delete on public.activity_members
  for each row execute function public.members_after_delete();
