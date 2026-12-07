-- Enjoy · J7 · Notifications : boîte dans l'app (repli par pastille) + file d'envoi Web Push.
-- Une ligne non lue par (compte, type, objet) : les messages suivants incrémentent le compteur
-- sans redéclencher de push tant que la ligne n'est pas lue. Aucun texte de message dans la notification.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('chat', 'answer', 'cancelled', 'changed', 'promoted')),
  ref_id uuid not null,
  title text not null,
  count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
create unique index notifications_one_unread on public.notifications (user_id, kind, ref_id) where read_at is null;
create index notifications_to_push on public.notifications (created_at) where pushed_at is null and read_at is null;
alter table public.notifications enable row level security;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.notifications from anon, authenticated;
revoke all on public.notifications from anon;

create or replace function public.notify(p_user uuid, p_kind text, p_ref uuid, p_title text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, ref_id, title) values (p_user, p_kind, p_ref, left(p_title, 140))
  on conflict (user_id, kind, ref_id) where read_at is null
  do update set count = public.notifications.count + 1, updated_at = now(), title = excluded.title
$$;
revoke execute on function public.notify(uuid, text, uuid, text) from public, anon, authenticated;

-- Nouveau message : tous les inscrits sauf l'auteur.
create or replace function public.notify_chat() returns trigger
language plpgsql security definer set search_path = public as $$
declare a_title text; m record;
begin
  if new.kind <> 'user' then return null; end if;
  select title into a_title from public.activities where id = new.activity_id;
  for m in select user_id from public.activity_members where activity_id = new.activity_id and state = 'going' and user_id <> new.author_id loop
    perform public.notify(m.user_id, 'chat', new.activity_id, a_title);
  end loop;
  return null;
end $$;
create trigger notify_chat after insert on public.chat_messages for each row execute function public.notify_chat();

-- Nouvelle réponse : l'auteur de la question et les personnes qui la suivent, sauf qui répond.
create or replace function public.notify_answer() returns trigger
language plpgsql security definer set search_path = public as $$
declare q record; u uuid;
begin
  select id, title, author_id into q from public.questions where id = new.question_id;
  for u in
    select distinct x from (
      select q.author_id as x
      union select s.user_id from public.subscriptions s where s.kind = 'question' and s.target = q.id::text
    ) t where x <> new.author_id
  loop
    perform public.notify(u, 'answer', q.id, q.title);
  end loop;
  return null;
end $$;
create trigger notify_answer after insert on public.answers for each row execute function public.notify_answer();

-- Sortie annulée ou modifiée (heure, lieu) : tous les inscrits et la liste d'attente, sauf l'organisateur.
create or replace function public.notify_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; m record;
begin
  if new.status = 'cancelled' and old.status = 'active' then k := 'cancelled';
  elsif new.starts_at is distinct from old.starts_at or new.place is distinct from old.place or new.ends_at is distinct from old.ends_at then k := 'changed';
  else return null;
  end if;
  for m in select user_id from public.activity_members where activity_id = new.id and state in ('going', 'waitlist') and user_id <> new.creator_id loop
    perform public.notify(m.user_id, k, new.id, new.title);
  end loop;
  return null;
end $$;
create trigger notify_activity after update on public.activities for each row execute function public.notify_activity();

-- Passage de la liste d'attente à inscrit.
create or replace function public.notify_promoted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.state = 'waitlist' and new.state = 'going' then
    perform public.notify(new.user_id, 'promoted', new.activity_id, (select title from public.activities where id = new.activity_id));
  end if;
  return null;
end $$;
create trigger notify_promoted after update of state on public.activity_members for each row execute function public.notify_promoted();

-- Lire : marque lu un type d'objet (ou tout si null).
create or replace function public.mark_notifications_read(p_kind text default null, p_ref uuid default null) returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null
    and (p_kind is null or kind = p_kind) and (p_ref is null or ref_id = p_ref)
$$;

-- Ouvrir le chat marque aussi la notification de chat comme lue.
create or replace function public.mark_chat_read(p_activity uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.chat_reads (activity_id, user_id, last_read_at)
  select p_activity, auth.uid(), now() where public.is_going(p_activity)
  on conflict (activity_id, user_id) do update set last_read_at = now();
  update public.notifications set read_at = now()
    where user_id = auth.uid() and kind = 'chat' and ref_id = p_activity and read_at is null;
end $$;

-- File d'envoi pour la fonction push-dispatch (serveur uniquement) : notifications non lues, jamais poussées,
-- de moins d'une heure, avec les abonnements et la langue du compte.
create or replace function public.push_batch(p_limit integer default 200)
returns table (notification_id uuid, user_id uuid, kind text, ref_id uuid, title text, count integer, lang text, endpoint text, p256dh text, auth text)
language sql volatile security definer set search_path = public as $$
  with picked as (
    update public.notifications n set pushed_at = now()
    where n.id in (
      select id from public.notifications
      where pushed_at is null and read_at is null and created_at > now() - interval '1 hour'
      order by created_at limit p_limit for update skip locked
    )
    returning n.*
  )
  select p.id, p.user_id, p.kind, p.ref_id, p.title, p.count, pr.lang, s.endpoint, s.p256dh, s.auth
  from picked p
  join public.profiles pr on pr.id = p.user_id
  join public.push_subscriptions s on s.user_id = p.user_id
$$;
revoke execute on function public.push_batch(integer) from public, anon, authenticated;
grant execute on function public.push_batch(integer) to service_role;

-- Abonnement push expiré (réponse 404/410 du service push) : on le retire.
create or replace function public.drop_push_endpoint(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint
$$;
revoke execute on function public.drop_push_endpoint(text) from public, anon, authenticated;
grant execute on function public.drop_push_endpoint(text) to service_role;

-- La purge de fin de saison vide aussi les notifications.
create or replace function public.purge_notifications() returns void
language sql security definer set search_path = public as $$ delete from public.notifications $$;
revoke execute on function public.purge_notifications() from public, anon, authenticated;

-- La purge de fin de saison efface aussi les notifications.
create or replace function public.season_purge(p_inactive_before timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n_msg integer; n_mem integer; n_act integer; n_users integer;
begin
  delete from public.notifications;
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
