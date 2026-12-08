-- Enjoy · Lot 2 · Étape 3 · Bons plans : lieux de la station.
-- Lecture publique des lieux publiés ; proposition réservée aux saisonniers (statut « proposé ») ;
-- publication et champs de tarif saisonnier réservés aux admins. Interface derrière VITE_FLAG_BONS_PLANS.

insert into public.app_settings (key, value, note) values
  ('lieux_per_day', 3, 'Propositions de lieux par jour et par compte')
on conflict (key) do nothing;

-- Horaires : tableau de 7 jours (lundi d'abord), chaque jour = 0 à 3 plages ["HH:MM", "HH:MM"].
create or replace function public.valid_horaires(h jsonb) returns boolean
language sql immutable as $$
  select h is null or (
    jsonb_typeof(h) = 'array' and jsonb_array_length(h) = 7
    and not exists (
      select 1 from jsonb_array_elements(h) j
      where jsonb_typeof(j) <> 'array' or jsonb_array_length(j) > 3
         or exists (
           select 1 from jsonb_array_elements(j) p
           where jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> 2
              or (p ->> 0) !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
              or (p ->> 1) !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
              or (p ->> 0) = (p ->> 1)
         )
    )
  )
$$;

create table public.lieux (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 2 and 60),
  type text not null check (type in ('bar', 'restaurant', 'magasin', 'location', 'service', 'point_de_vue', 'autre')),
  zone_id text not null references public.zones (id),
  -- Secteur de La Plagne (de Champagny à Montchavin, d'Aime aux sommets).
  latitude double precision not null check (latitude between 45.40 and 45.65),
  longitude double precision not null check (longitude between 6.55 and 6.85),
  description text check (description is null or char_length(description) <= 200),
  lien text check (lien is null or (lien ~ '^https://[^\s]+$' and char_length(lien) <= 300)),
  acces text check (acces is null or char_length(acces) <= 120),
  horaires jsonb check (public.valid_horaires(horaires)),
  horaires_note text check (horaires_note is null or char_length(horaires_note) <= 120),
  tarif_saisonnier boolean not null default false,
  detail_tarif text check (detail_tarif is null or char_length(detail_tarif) <= 80),
  statut text not null default 'propose' check (statut in ('propose', 'publie', 'masque')),
  propose_par uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index lieux_nom_zone on public.lieux (zone_id, lower(nom));
create index lieux_publies on public.lieux (zone_id) where statut = 'publie';
create index lieux_propose_par on public.lieux (propose_par, created_at);
alter table public.lieux enable row level security;

-- Lecture : tout le monde voit les lieux publiés ; chacun voit aussi ses propositions ; la modération voit tout.
create policy lieux_read on public.lieux for select
  using (statut = 'publie' or propose_par = auth.uid() or public.is_moderator());
-- Proposer : comptes saisonniers qui peuvent publier (déclencheur : statut, tarif et quota).
create policy lieux_propose on public.lieux for insert to authenticated
  with check (public.can_publish() or public.is_admin());
-- Modifier, valider, masquer, supprimer : admins seulement.
create policy lieux_admin_update on public.lieux for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy lieux_admin_delete on public.lieux for delete to authenticated using (public.is_admin());
revoke insert, update, delete on public.lieux from anon;

create or replace function public.lieux_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  new.updated_at := now();
  new.nom := btrim(new.nom);
  -- En modification, la RLS réserve déjà l'écriture directe aux admins ; les fonctions de modération passent.
  if tg_op = 'UPDATE' then return new; end if;
  -- Sans compte connecté : le serveur (import, éditeur SQL). Le rôle anon ne peut pas insérer (RLS).
  if auth.uid() is null then return new; end if;
  if public.is_admin() then
    if tg_op = 'INSERT' then new.propose_par := coalesce(new.propose_par, auth.uid()); end if;
    return new;
  end if;
  -- Proposition par un saisonnier : jamais publiée d'office, jamais de tarif saisonnier.
  new.statut := 'propose';
  new.tarif_saisonnier := false;
  new.detail_tarif := null;
  new.propose_par := auth.uid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('lieux:' || auth.uid()::text));
  select count(*) into n from public.lieux where propose_par = auth.uid() and created_at >= public.local_day_start();
  if n >= public.setting('lieux_per_day') then
    raise exception 'lieu_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger lieux_guard before insert or update on public.lieux for each row execute function public.lieux_guard();

-- Journal des actions d'admin sur les lieux.
create or replace function public.lieux_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    perform public.audit('lieu_' || lower(tg_op), 'lieu', coalesce(new.id, old.id)::text,
      case when tg_op = 'UPDATE' then jsonb_build_object('statut', new.statut, 'tarif', new.tarif_saisonnier) else '{}'::jsonb end);
  end if;
  return null;
end $$;
create trigger lieux_audit after insert or update or delete on public.lieux for each row execute function public.lieux_audit();

-- ---------------------------------------------------------------------------
-- Signaler une erreur sur un lieu : même circuit que les autres contenus.
-- ---------------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('activity', 'message', 'question', 'answer', 'comment', 'lieu'));
-- Deux motifs propres aux lieux : information fausse (horaires, adresse, tarif) et lieu fermé.
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in ('spam', 'offensive', 'danger', 'private', 'other', 'wrong_info', 'closed'));

create or replace function public.content_author(p_type text, p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'activity' then (select creator_id from public.activities where id = p_id)
    when 'message' then (select author_id from public.chat_messages where id = p_id and kind = 'user')
    when 'question' then (select author_id from public.questions where id = p_id)
    when 'answer' then (select author_id from public.answers where id = p_id)
    when 'comment' then (select author_id from public.answer_comments where id = p_id)
    -- Un lieu importé n'a pas forcément d'auteur : on renvoie l'id du lieu pour qu'il reste signalable.
    when 'lieu' then (select coalesce(propose_par, id) from public.lieux where id = p_id)
  end
$$;
revoke execute on function public.content_author(text, uuid) from public, anon, authenticated;

create or replace function public.set_hidden(p_type text, p_id uuid, p_hidden boolean, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare payload jsonb;
begin
  if p_type = 'lieu' then
    -- Masquer un lieu = statut « masqué » (rien n'est effacé).
    update public.lieux set statut = case when p_hidden then 'masque' else 'publie' end where id = p_id;
    return;
  end if;
  if p_hidden then
    payload := case p_type
      when 'message' then (select jsonb_build_object('body', body) from public.chat_messages where id = p_id)
      when 'answer' then (select jsonb_build_object('body', body) from public.answers where id = p_id)
      when 'comment' then (select jsonb_build_object('body', body) from public.answer_comments where id = p_id)
      else '{}'::jsonb end;
    insert into public.hidden_content (target_type, target_id, payload, hidden_by)
      values (p_type, p_id, coalesce(payload, '{}'::jsonb), (select id from public.profiles where id = auth.uid()))
      on conflict (target_type, target_id) do nothing;
    case p_type
      when 'activity' then update public.activities set hidden = true where id = p_id;
      when 'question' then update public.questions set hidden = true where id = p_id;
      when 'message' then update public.chat_messages set hidden = true, body = null where id = p_id;
      when 'answer' then update public.answers set hidden = true, body = null, hidden_reason = p_reason where id = p_id;
      when 'comment' then update public.answer_comments set hidden = true, body = null where id = p_id;
    end case;
  else
    select h.payload into payload from public.hidden_content h where h.target_type = p_type and h.target_id = p_id;
    case p_type
      when 'activity' then update public.activities set hidden = false where id = p_id;
      when 'question' then update public.questions set hidden = false where id = p_id;
      when 'message' then update public.chat_messages set hidden = false, body = payload ->> 'body' where id = p_id;
      when 'answer' then update public.answers set hidden = false, body = payload ->> 'body', hidden_reason = null where id = p_id;
      when 'comment' then update public.answer_comments set hidden = false, body = payload ->> 'body' where id = p_id;
    end case;
    delete from public.hidden_content where target_type = p_type and target_id = p_id;
  end if;
end $$;
revoke execute on function public.set_hidden(text, uuid, boolean, text) from public, anon, authenticated;

-- Un signalement de lieu signale une erreur (horaires, adresse…) : pas de masquage automatique.
create or replace function public.report_content(p_type text, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  n integer;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found or me.banned_at is not null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if public.content_author(p_type, p_id) is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason) values (me.id, p_type, p_id, p_reason)
    on conflict (reporter_id, target_type, target_id) do nothing;
  if p_type = 'lieu' then return; end if;
  select count(distinct reporter_id) into n from public.reports where target_type = p_type and target_id = p_id and status = 'open';
  if n >= public.setting('reports_auto_hide') then
    perform public.set_hidden(p_type, p_id, true, 'reports');
    insert into public.audit_log (actor_id, action, target_type, target_id, detail)
      values (null, 'auto_hide', p_type, p_id::text, jsonb_build_object('reports', n));
  end if;
end $$;

create or replace function public.moderate(p_type text, p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'hide' then
    perform public.set_hidden(p_type, p_id, true, 'moderation');
  elsif p_action = 'unhide' then
    perform public.set_hidden(p_type, p_id, false, null);
  elsif p_action = 'delete' then
    case p_type
      when 'activity' then delete from public.activities where id = p_id;
      when 'message' then delete from public.chat_messages where id = p_id;
      when 'question' then delete from public.questions where id = p_id;
      when 'answer' then delete from public.answers where id = p_id;
      when 'comment' then delete from public.answer_comments where id = p_id;
      when 'lieu' then delete from public.lieux where id = p_id;
    end case;
    delete from public.hidden_content where target_type = p_type and target_id = p_id;
  else
    raise exception 'bad_action' using errcode = '22023';
  end if;
  update public.reports set status = 'done', handled_by = auth.uid(), handled_at = now()
    where target_type = p_type and target_id = p_id and status = 'open';
  perform public.audit(p_action, p_type, p_id::text, '{}'::jsonb);
end $$;

create or replace function public.moderation_queue()
returns table (target_type text, target_id uuid, reports integer, reasons text[], excerpt text, author_id uuid, author text, context text, hidden boolean, first_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query
  select r.target_type, r.target_id, count(*)::int, array_agg(distinct r.reason),
    coalesce(
      case r.target_type
        when 'activity' then (select a.title || ' · ' || a.place from public.activities a where a.id = r.target_id)
        when 'question' then (select q.title from public.questions q where q.id = r.target_id)
        when 'message' then (select m.body from public.chat_messages m where m.id = r.target_id)
        when 'answer' then (select a.body from public.answers a where a.id = r.target_id)
        when 'comment' then (select c.body from public.answer_comments c where c.id = r.target_id)
        when 'lieu' then (select l.nom from public.lieux l where l.id = r.target_id)
      end,
      (select h.payload ->> 'body' from public.hidden_content h where h.target_type = r.target_type and h.target_id = r.target_id)
    ),
    case when r.target_type = 'lieu' then null else public.content_author(r.target_type, r.target_id) end,
    (select p.pseudo::text from public.profiles p where p.id = public.content_author(r.target_type, r.target_id)),
    case r.target_type
      when 'message' then (select a.title from public.chat_messages m join public.activities a on a.id = m.activity_id where m.id = r.target_id)
      when 'answer' then (select q.title from public.answers x join public.questions q on q.id = x.question_id where x.id = r.target_id)
      when 'comment' then (select q.title from public.answer_comments c join public.answers x on x.id = c.answer_id join public.questions q on q.id = x.question_id where c.id = r.target_id)
      when 'activity' then (select a.category from public.activities a where a.id = r.target_id)
      when 'lieu' then (select l.zone_id from public.lieux l where l.id = r.target_id)
      else null end,
    case when r.target_type = 'lieu' then exists (select 1 from public.lieux l where l.id = r.target_id and l.statut = 'masque')
      else exists (select 1 from public.hidden_content h where h.target_type = r.target_type and h.target_id = r.target_id) end,
    min(r.created_at)
  from public.reports r
  where r.status = 'open'
  group by r.target_type, r.target_id
  order by count(*) desc, min(r.created_at);
end $$;

-- ---------------------------------------------------------------------------
-- Purge de fin de saison : l'accord « tarif saisonnier » est à renouveler chaque année.
-- ---------------------------------------------------------------------------
create or replace function public.purge_tarifs() returns void
language sql security definer set search_path = public as $$
  update public.lieux set tarif_saisonnier = false, updated_at = now() where tarif_saisonnier
$$;
revoke execute on function public.purge_tarifs() from public, anon, authenticated;

-- La purge de fin de saison remet aussi le tarif saisonnier à faux.
create or replace function public.season_purge(p_inactive_before timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n_msg integer; n_mem integer; n_act integer; n_users integer;
begin
  delete from public.notifications;
  perform public.purge_availability();
  perform public.purge_tarifs();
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
