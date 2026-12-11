-- Enjoy · J1 · Signalements, modération, comptes (code de récupération, suppression), push, purge.

-- ---------------------------------------------------------------------------
-- Signalements
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('activity', 'message', 'question', 'answer', 'comment')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'offensive', 'danger', 'private', 'other')),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  unique (reporter_id, target_type, target_id)
);
create index reports_open on public.reports (status, created_at);
alter table public.reports enable row level security;
create policy reports_mod_read on public.reports for select to authenticated using (public.is_moderator());
revoke insert, update, delete on public.reports from anon, authenticated;
revoke all on public.reports from anon;

-- Contenu masqué : le texte d'origine est rangé ici, invisible hors modération. Rien n'est supprimé.
create table public.hidden_content (
  target_type text not null,
  target_id uuid not null,
  payload jsonb not null,
  hidden_at timestamptz not null default now(),
  hidden_by uuid references public.profiles (id) on delete set null,
  primary key (target_type, target_id)
);
alter table public.hidden_content enable row level security;
create policy hidden_mod_read on public.hidden_content for select to authenticated using (public.is_moderator());
revoke insert, update, delete on public.hidden_content from anon, authenticated;
revoke all on public.hidden_content from anon;

-- Auteur d'un contenu (pour le journal et le bannissement).
create or replace function public.content_author(p_type text, p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'activity' then (select creator_id from public.activities where id = p_id)
    when 'message' then (select author_id from public.chat_messages where id = p_id and kind = 'user')
    when 'question' then (select author_id from public.questions where id = p_id)
    when 'answer' then (select author_id from public.answers where id = p_id)
    when 'comment' then (select author_id from public.answer_comments where id = p_id)
  end
$$;

-- Masquer / démasquer. Interne : appelée par moderate() et par le masquage automatique.
create or replace function public.set_hidden(p_type text, p_id uuid, p_hidden boolean, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare payload jsonb;
begin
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

-- Signaler (tout compte non banni). Plusieurs signalements distincts masquent le contenu.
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
  select count(distinct reporter_id) into n from public.reports where target_type = p_type and target_id = p_id and status = 'open';
  if n >= public.setting('reports_auto_hide') then
    perform public.set_hidden(p_type, p_id, true, 'reports');
    insert into public.audit_log (actor_id, action, target_type, target_id, detail)
      values (null, 'auto_hide', p_type, p_id::text, jsonb_build_object('reports', n));
  end if;
end $$;

-- Modérer un contenu : masquer, démasquer, supprimer. Rôle vérifié ici, côté serveur.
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
    end case;
    delete from public.hidden_content where target_type = p_type and target_id = p_id;
  else
    raise exception 'bad_action' using errcode = '22023';
  end if;
  update public.reports set status = 'done', handled_by = auth.uid(), handled_at = now()
    where target_type = p_type and target_id = p_id and status = 'open';
  perform public.audit(p_action, p_type, p_id::text, '{}'::jsonb);
end $$;

-- Classer un signalement sans action.
create or replace function public.dismiss_reports(p_type text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.reports set status = 'done', handled_by = auth.uid(), handled_at = now()
    where target_type = p_type and target_id = p_id and status = 'open';
  perform public.audit('dismiss', p_type, p_id::text, '{}'::jsonb);
end $$;

-- File de modération : un élément par contenu signalé, avec un extrait (texte masqué compris).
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
      end,
      (select h.payload ->> 'body' from public.hidden_content h where h.target_type = r.target_type and h.target_id = r.target_id)
    ),
    public.content_author(r.target_type, r.target_id),
    (select p.pseudo::text from public.profiles p where p.id = public.content_author(r.target_type, r.target_id)),
    case r.target_type
      when 'message' then (select a.title from public.chat_messages m join public.activities a on a.id = m.activity_id where m.id = r.target_id)
      when 'answer' then (select q.title from public.answers x join public.questions q on q.id = x.question_id where x.id = r.target_id)
      when 'comment' then (select q.title from public.answer_comments c join public.answers x on x.id = c.answer_id join public.questions q on q.id = x.question_id where c.id = r.target_id)
      when 'activity' then (select a.category from public.activities a where a.id = r.target_id)
      else null end,
    exists (select 1 from public.hidden_content h where h.target_type = r.target_type and h.target_id = r.target_id),
    min(r.created_at)
  from public.reports r
  where r.status = 'open'
  group by r.target_type, r.target_id
  order by count(*) desc, min(r.created_at);
end $$;

-- Bannir / débannir : admins seulement (plan : « Admins pour le rôle et le bannissement »).
create or replace function public.ban_user(p_user uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'cannot_ban_self' using errcode = 'P0001'; end if;
  perform set_config('enjoy.system', 'on', true);
  update public.profiles set banned_at = now(), ban_reason = p_reason where id = p_user;
  perform set_config('enjoy.system', 'off', true);
  perform public.audit('ban', 'profile', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.unban_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform set_config('enjoy.system', 'on', true);
  update public.profiles set banned_at = null, ban_reason = null where id = p_user;
  perform set_config('enjoy.system', 'off', true);
  perform public.audit('unban', 'profile', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_role not in ('member', 'moderator', 'admin') then raise exception 'bad_role' using errcode = '22023'; end if;
  perform set_config('enjoy.system', 'on', true);
  update public.profiles set role = p_role where id = p_user;
  perform set_config('enjoy.system', 'off', true);
  perform public.audit('set_role', 'profile', p_user::text, jsonb_build_object('role', p_role));
end $$;

-- Liste des bannis (onglet Admin).
create or replace function public.banned_users() returns table (id uuid, pseudo text, banned_at timestamptz, ban_reason text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query select p.id, p.pseudo::text, p.banned_at, p.ban_reason from public.profiles p where p.banned_at is not null order by p.banned_at desc;
end $$;

-- ---------------------------------------------------------------------------
-- Code de récupération : 8 caractères, alphabet sans caractères ambigus, haché (bcrypt, sel par compte).
-- Jamais lisible côté client.
-- ---------------------------------------------------------------------------
create table public.recovery_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.recovery_codes enable row level security;
revoke all on public.recovery_codes from anon, authenticated;

-- 31 caractères : pas de 0, O, 1, I, L.
create or replace function public.recovery_alphabet() returns text
language sql immutable as $$ select 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' $$;

-- Normalise la saisie : majuscules, sans espaces ni tirets.
create or replace function public.normalize_code(p_code text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')) $$;

-- Crée ou remplace le code du compte connecté. Le code en clair n'est renvoyé qu'ici, une seule fois.
create or replace function public.regenerate_recovery_code() returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  alphabet text := public.recovery_alphabet();
  bytes bytea := extensions.gen_random_bytes(16);
  code text := '';
  b integer;
  i integer := 0;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and banned_at is null) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Tirage sans biais : on rejette les octets >= 248 (8 x 31).
  while char_length(code) < 8 loop
    if i >= length(bytes) then bytes := extensions.gen_random_bytes(16); i := 0; end if;
    b := get_byte(bytes, i);
    i := i + 1;
    if b < 248 then code := code || substr(alphabet, (b % 31) + 1, 1); end if;
  end loop;
  insert into public.recovery_codes (user_id, code_hash, failed_attempts, locked_until, updated_at)
    values (auth.uid(), extensions.crypt(code, extensions.gen_salt('bf', 10)), 0, null, now())
    on conflict (user_id) do update set code_hash = excluded.code_hash, failed_attempts = 0, locked_until = null, updated_at = now();
  return code;
end $$;

-- Le compte a-t-il un code ? (profil)
create or replace function public.has_recovery_code() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.recovery_codes where user_id = auth.uid())
$$;

-- Vérifie pseudo + code. Réservée au serveur (fonction recover). Ne lève jamais d'erreur sur un
-- mauvais code : l'essai raté doit être enregistré (une exception annulerait le compteur).
create or replace function public.verify_recovery(p_pseudo text, p_code text)
returns table (result text, user_id uuid, retry_after_seconds integer)
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  rc public.recovery_codes;
  uid uuid;
begin
  select p.id into uid from public.profiles p where p.pseudo = p_pseudo::extensions.citext;
  if uid is null then
    return query select 'invalid'::text, null::uuid, 0;
    return;
  end if;
  select * into rc from public.recovery_codes r where r.user_id = uid for update;
  if not found then
    return query select 'invalid'::text, null::uuid, 0;
    return;
  end if;
  if rc.locked_until is not null and rc.locked_until > now() then
    return query select 'locked'::text, null::uuid, ceil(extract(epoch from rc.locked_until - now()))::int;
    return;
  end if;
  if char_length(public.normalize_code(p_code)) = 8 and rc.code_hash = extensions.crypt(public.normalize_code(p_code), rc.code_hash) then
    update public.recovery_codes set failed_attempts = 0, locked_until = null, updated_at = now() where recovery_codes.user_id = uid;
    return query select 'ok'::text, uid, 0;
    return;
  end if;
  if rc.failed_attempts + 1 >= public.setting('recovery_max_attempts') then
    update public.recovery_codes
      set failed_attempts = 0, locked_until = now() + make_interval(mins => public.setting('recovery_lock_minutes')), updated_at = now()
      where recovery_codes.user_id = uid;
    insert into public.audit_log (actor_id, action, target_type, target_id) values (null, 'recovery_locked', 'profile', uid::text);
    return query select 'locked'::text, null::uuid, public.setting('recovery_lock_minutes') * 60;
    return;
  end if;
  update public.recovery_codes set failed_attempts = rc.failed_attempts + 1, updated_at = now() where recovery_codes.user_id = uid;
  return query select 'invalid'::text, null::uuid, 0;
end $$;
revoke execute on function public.verify_recovery(text, text) from public, anon, authenticated;
grant execute on function public.verify_recovery(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Notifications push : abonnements gérés par fonctions, jamais lisibles côté client.
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.delete_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

create or replace function public.has_push() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.push_subscriptions where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Suppression du compte : efface toutes les données du compte (plan J2).
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'auth_required' using errcode = '42501'; end if;
  -- Les activités de la personne disparaissent avec elle : les inscrits des autres activités sont libérés.
  delete from auth.users where id = uid;
end $$;

-- ---------------------------------------------------------------------------
-- Purge de fin de saison (serveur uniquement).
-- ---------------------------------------------------------------------------
create or replace function public.season_purge(p_inactive_before timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n_msg integer; n_mem integer; n_act integer; n_users integer;
begin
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
revoke execute on function public.season_purge(timestamptz) from public, anon, authenticated;
grant execute on function public.season_purge(timestamptz) to service_role;

-- Export de secours (serveur uniquement) : contenus publics, sans données de compte.
create or replace function public.backup_export() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'zones', (select coalesce(jsonb_agg(z), '[]') from public.zones z),
    'faq', (select coalesce(jsonb_agg(f), '[]') from public.faq_items f),
    'settings', (select coalesce(jsonb_agg(s), '[]') from public.app_settings s),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'detail', q.detail, 'category', q.category, 'zone_id', q.zone_id, 'status', q.status, 'created_at', q.created_at)), '[]') from public.questions q where not q.hidden),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'question_id', a.question_id, 'body', a.body, 'useful', a.useful_count, 'created_at', a.created_at)), '[]') from public.answers a where not a.hidden)
  )
$$;
revoke execute on function public.backup_export() from public, anon, authenticated;
grant execute on function public.backup_export() to service_role;

-- Les fonctions internes ne sont pas appelables depuis le client.
revoke execute on function public.content_author(text, uuid) from public, anon, authenticated;
revoke execute on function public.answers_today(uuid) from public, anon, authenticated;
