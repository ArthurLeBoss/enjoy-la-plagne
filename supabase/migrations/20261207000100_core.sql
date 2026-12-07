-- Enjoy · J1 · Socle : réglages, zones, profils, fonctions d'aide.
-- Aucune donnée personnelle : ni email, ni numéro, ni âge, ni employeur.
-- Toutes les tables ont la RLS activée. Les écritures sensibles passent par des fonctions.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Réglages (limites ajustables sans migration)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value integer not null,
  note text
);
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select using (true);
revoke insert, update, delete on public.app_settings from anon, authenticated;

insert into public.app_settings (key, value, note) values
  ('max_active_activities', 3, 'Activités actives par compte'),
  ('new_max_active_activities', 1, 'Activités actives pour un compte neuf'),
  ('questions_per_day', 5, 'Questions par jour'),
  ('new_questions_per_day', 2, 'Questions par jour, compte neuf'),
  ('answers_per_day', 20, 'Réponses et commentaires par jour'),
  ('new_answers_per_day', 5, 'Réponses et commentaires par jour, compte neuf'),
  ('chat_per_minute', 10, 'Messages de chat par minute'),
  ('new_chat_per_minute', 5, 'Messages de chat par minute, compte neuf'),
  ('new_account_hours', 3, 'Durée pendant laquelle un compte est considéré neuf'),
  ('recovery_max_attempts', 5, 'Essais ratés de code avant blocage'),
  ('recovery_lock_minutes', 15, 'Durée du blocage'),
  ('chat_write_hours', 12, 'Heures après la fin pendant lesquelles on peut encore écrire'),
  ('chat_read_days', 7, 'Jours après la fin pendant lesquels le chat reste lisible'),
  ('default_duration_hours', 4, 'Durée par défaut sans heure de fin'),
  ('max_days_ahead', 60, 'Une activité commence au plus tard dans N jours'),
  ('reports_auto_hide', 3, 'Signalements distincts qui masquent un contenu'),
  ('visitor_grace_days', 1, 'Jours de grâce après la fin du séjour'),
  ('visitor_max_days', 21, 'Durée maximale d''un séjour vacancier');

create or replace function public.setting(p_key text) returns integer
language sql stable security definer set search_path = public as $$
  select value from public.app_settings where key = p_key
$$;

-- Date du jour à La Plagne.
create or replace function public.local_today() returns date
language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;

-- ---------------------------------------------------------------------------
-- Zones
-- ---------------------------------------------------------------------------
create table public.zones (
  id text primary key,
  name text not null,
  grouping text,
  to_confirm boolean not null default false,
  sort integer not null default 0
);
alter table public.zones enable row level security;
create policy zones_read on public.zones for select using (true);
revoke insert, update, delete on public.zones from anon, authenticated;

insert into public.zones (id, name, grouping, to_confirm, sort) values
  ('aime2000', 'Aime 2000', null, false, 1),
  ('centre', 'Plagne Centre', 'Plagne', false, 2),
  ('1800', 'Plagne 1800', 'Plagne', false, 3),
  ('village', 'Plagne Village', 'Plagne', false, 4),
  ('soleil', 'Plagne Soleil', 'Plagne', false, 5),
  ('bellecote', 'Plagne Bellecôte', 'Plagne', false, 6),
  ('belleplagne', 'Belle Plagne', null, false, 7),
  ('montchavin', 'Montchavin', null, true, 8),
  ('coches', 'Les Coches', null, true, 9),
  ('montalbert', 'Montalbert', null, true, 10),
  ('champagny', 'Champagny', null, true, 11);

-- ---------------------------------------------------------------------------
-- Profils
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  pseudo extensions.citext not null unique
    check (char_length(pseudo) between 3 and 20 and pseudo::text ~ '^[A-Za-z0-9._-]+$'),
  zone_id text not null references public.zones (id),
  status text not null check (status in ('seasonal', 'visitor')),
  stay_from date,
  stay_to date,
  level text check (level in ('all', 'intermediate', 'confirmed')),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  banned_at timestamptz,
  ban_reason text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint visitor_dates check (
    (status = 'seasonal' and stay_from is null and stay_to is null)
    or (status = 'visitor' and stay_from is not null and stay_to is not null and stay_to >= stay_from)
  )
);
alter table public.profiles enable row level security;

-- Fonctions d'aide. security definer : elles lisent le profil sans dépendre de la RLS.
create or replace function public.my_profile() returns public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid()
$$;

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('moderator', 'admin') and p.banned_at is null)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.banned_at is null)
$$;

-- Un vacancier est en lecture seule après sa date de départ plus le délai de grâce.
create or replace function public.profile_expired(p public.profiles) returns boolean
language sql stable as $$
  select p.status = 'visitor' and public.local_today() > p.stay_to + public.setting('visitor_grace_days')
$$;

-- Peut écrire quoi que ce soit : profil existant, non banni, séjour non terminé.
create or replace function public.can_write() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.banned_at is null and not public.profile_expired(p)
  )
$$;

-- Peut publier (activités, questions, réponses) : saisonnier qui peut écrire.
create or replace function public.can_publish() returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_write() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'seasonal')
$$;

create or replace function public.is_new_account() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.created_at > now() - make_interval(hours => public.setting('new_account_hours'))
  )
$$;

-- Limite applicable : valeur normale ou valeur « compte neuf ».
create or replace function public.limit_for(p_key text) returns integer
language sql stable security definer set search_path = public as $$
  select case when public.is_new_account() then public.setting('new_' || p_key) else public.setting(p_key) end
$$;

-- Lecture des profils : chacun voit le sien, la modération voit tout.
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_moderator());

create policy profiles_self_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());

create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

revoke delete on public.profiles from anon, authenticated;
revoke all on public.profiles from anon;

-- Le compte ne choisit jamais son rôle, son bannissement, ses dates après coup, ni son statut après coup.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('enjoy.system', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.role := 'member';
    new.banned_at := null;
    new.ban_reason := null;
    new.created_at := now();
    new.last_seen_at := now();
    if new.status = 'visitor' then
      if new.stay_to < public.local_today() then
        raise exception 'stay_in_past' using errcode = 'P0001';
      end if;
      if new.stay_to - new.stay_from + 1 > public.setting('visitor_max_days') then
        raise exception 'stay_too_long' using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;
  -- UPDATE par le compte lui-même
  if new.role is distinct from old.role
     or new.banned_at is distinct from old.banned_at
     or new.ban_reason is distinct from old.ban_reason
     or new.status is distinct from old.status
     or new.stay_from is distinct from old.stay_from
     or new.stay_to is distinct from old.stay_to
     or new.created_at is distinct from old.created_at then
    raise exception 'forbidden_field' using errcode = '42501';
  end if;
  if old.banned_at is not null or public.profile_expired(old) then
    if new.pseudo is distinct from old.pseudo or new.zone_id is distinct from old.zone_id or new.level is distinct from old.level then
      raise exception 'read_only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.profiles_guard();

-- Vue publique des auteurs : pseudo et statut, rien d'autre (affichés avec les contenus publics).
create view public.authors as
  select p.id, p.pseudo::text as pseudo, p.status from public.profiles p;
-- Vue des membres pour les comptes connectés : pseudo et zone (plan : « pseudo et zone seulement »).
create view public.members as
  select p.id, p.pseudo::text as pseudo, p.status, p.zone_id from public.profiles p where auth.uid() is not null;
revoke all on public.authors, public.members from anon, authenticated;
grant select on public.authors to anon, authenticated;
grant select on public.members to authenticated;

-- Pseudo libre ? (insensible à la casse)
create or replace function public.pseudo_available(p_pseudo text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where pseudo = p_pseudo::extensions.citext)
$$;

-- Deux propositions libres quand le pseudo est pris.
create or replace function public.pseudo_suggestions(p_pseudo text) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  base text := left(regexp_replace(p_pseudo, '[^A-Za-z0-9._-]', '', 'g'), 17);
  out text[] := '{}';
  cand text;
  i int := 0;
begin
  if char_length(base) < 3 then base := rpad(base, 3, 'x'); end if;
  foreach cand in array array[base || '2', base || '73', base || '.lp', base || '_bp', base || '_' || (10 + floor(random() * 89))::int::text] loop
    exit when array_length(out, 1) = 2;
    if char_length(cand) <= 20 and public.pseudo_available(cand) then out := out || cand; end if;
  end loop;
  while coalesce(array_length(out, 1), 0) < 2 and i < 20 loop
    cand := left(base, 16) || (100 + floor(random() * 899))::int::text;
    if public.pseudo_available(cand) and not cand = any(out) then out := out || cand; end if;
    i := i + 1;
  end loop;
  return out;
end $$;

-- Dernière visite (sert à la purge des comptes inactifs).
create or replace function public.touch_last_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid()
$$;

-- Journal de modération (rempli par les fonctions serveur uniquement).
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy audit_read on public.audit_log for select to authenticated using (public.is_moderator());
revoke insert, update, delete on public.audit_log from anon, authenticated;

create or replace function public.audit(p_action text, p_type text, p_id text, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, detail)
  values ((select id from public.profiles where id = auth.uid()), p_action, p_type, p_id, p_detail)
$$;
revoke execute on function public.audit(text, text, text, jsonb) from public, anon, authenticated;
