-- Enjoy · Lot 2 · Étape 3B : idées d'activités selon la zone, et lien entre une activité et un lieu.
-- Interface derrière VITE_FLAG_IDEES (désactivé en production).

-- ---------------------------------------------------------------------------
-- Idées : écrites dans idees.csv et importées avec la clé serveur. Pas d'écran d'admin.
-- ---------------------------------------------------------------------------
create table public.idees (
  id uuid primary key default gen_random_uuid(),
  titre text not null check (char_length(btrim(titre)) between 3 and 80),
  categorie text not null check (categorie in ('ski', 'sport', 'bar', 'soiree', 'resto', 'balade', 'autre')),
  type_lieu_suggere text check (type_lieu_suggere is null or type_lieu_suggere in ('bar', 'restaurant', 'magasin', 'location', 'service', 'point_de_vue', 'autre')),
  zone_id text references public.zones (id), -- vide = toutes les zones
  moment text not null default 'indifferent' check (moment in ('jour', 'soir', 'indifferent')),
  description text not null check (char_length(btrim(description)) between 3 and 140),
  places_suggerees integer check (places_suggerees is null or places_suggerees between 2 and 30),
  actif boolean not null default true,
  created_at timestamptz not null default now()
);
-- Clé d'import : même titre dans la même zone (ou « toutes ») = même idée.
create unique index idees_titre_zone on public.idees (lower(titre), coalesce(zone_id, '*'));
alter table public.idees enable row level security;

-- Lecture pour tous (vacanciers et visiteurs compris), idées actives seulement. Aucune écriture côté client.
create policy idees_read on public.idees for select using (actif);
revoke insert, update, delete on public.idees from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Lien activité → lieu : seulement vers un lieu publié (vérifié en base).
-- Le libellé `place` reste celui de l'activité ; si le lieu est masqué ou supprimé, le lien saute.
-- ---------------------------------------------------------------------------
alter table public.activities add column lieu_id uuid references public.lieux (id) on delete set null;
create index activities_lieu on public.activities (lieu_id) where lieu_id is not null;

create or replace function public.activities_lieu_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lieu_id is not null and not exists (select 1 from public.lieux where id = new.lieu_id and statut = 'publie') then
    raise exception 'lieu_not_published' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger activities_lieu_check before insert or update of lieu_id on public.activities
  for each row execute function public.activities_lieu_check();

-- Un lieu qui n'est plus publié perd ses liens (les activités gardent leur libellé).
create or replace function public.lieux_unlink() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.statut <> 'publie' and old.statut = 'publie' then
    update public.activities set lieu_id = null where lieu_id = new.id;
  end if;
  return new;
end $$;
create trigger lieux_unlink after update of statut on public.lieux for each row execute function public.lieux_unlink();
revoke execute on function public.lieux_unlink() from public, anon, authenticated;
revoke execute on function public.activities_lieu_check() from public, anon, authenticated;

-- create_activity : même corps et mêmes règles, avec un paramètre de plus (p_lieu_id, facultatif).
drop function public.create_activity(text, text, text, text, timestamptz, timestamptz, integer, text, text, text, boolean, text);
create function public.create_activity(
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
  p_lang text default 'fr',
  p_lieu_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  active_count integer;
  new_id uuid;
begin
  if uid is null then raise exception 'auth_required' using errcode = '42501'; end if;
  if not public.can_publish() then raise exception 'not_allowed' using errcode = '42501'; end if;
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
  insert into public.activities (creator_id, title, category, zone_id, place, starts_at, ends_at, capacity, level, description, visitors_allowed, lang, lieu_id)
  values (
    uid, btrim(p_title), p_category, p_zone, btrim(p_place), p_starts_at,
    coalesce(p_ends_at, p_starts_at + make_interval(hours => public.setting('default_duration_hours'))),
    p_capacity, coalesce(p_level, 'all'), nullif(btrim(coalesce(p_description, '')), ''), coalesce(p_visitors_allowed, true), coalesce(p_lang, 'fr'),
    p_lieu_id
  ) returning id into new_id;
  if nullif(btrim(coalesce(p_external_url, '')), '') is not null then
    insert into public.activity_links (activity_id, external_url) values (new_id, btrim(p_external_url));
  end if;
  insert into public.activity_members (activity_id, user_id, state) values (new_id, uid, 'going');
  perform public.chat_system(new_id, 'opened', null);
  perform public.refresh_activity_counts(new_id);
  return new_id;
end $$;
