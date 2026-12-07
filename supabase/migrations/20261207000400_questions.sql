-- Enjoy · J1 · Questions, réponses, commentaires, votes, FAQ, abonnements.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 8 and 140),
  detail text check (detail is null or char_length(detail) <= 1000),
  category text not null check (category in ('housing', 'transport', 'work', 'health', 'daily', 'deals')),
  zone_id text references public.zones (id),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  status text not null default 'open' check (status in ('open', 'resolved')),
  chosen_answer_id uuid,
  answer_count integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('french', coalesce(title, '')), 'A') || setweight(to_tsvector('french', coalesce(detail, '')), 'B')
  ) stored
);
create index questions_search on public.questions using gin (search);
create index questions_recent on public.questions (created_at desc) where not hidden;
create index questions_author_recent on public.questions (author_id, created_at);
alter table public.questions enable row level security;

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text check (body is null or char_length(body) between 2 and 1000),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  useful_count integer not null default 0,
  hidden boolean not null default false,
  hidden_reason text check (hidden_reason is null or hidden_reason in ('moderation', 'reports')),
  created_at timestamptz not null default now(),
  constraint answer_body check (body is not null or hidden)
);
create index answers_question on public.answers (question_id, created_at);
create index answers_author_recent on public.answers (author_id, created_at);
alter table public.answers enable row level security;
alter table public.questions add constraint questions_chosen_fk foreign key (chosen_answer_id) references public.answers (id) on delete set null;

create table public.answer_comments (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references public.answers (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text check (body is null or char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint comment_body check (body is not null or hidden)
);
create index answer_comments_answer on public.answer_comments (answer_id, created_at);
create index answer_comments_author_recent on public.answer_comments (author_id, created_at);
alter table public.answer_comments enable row level security;

create table public.answer_votes (
  answer_id uuid not null references public.answers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id)
);
alter table public.answer_votes enable row level security;

-- ---------------------------------------------------------------------------
-- Lecture
-- ---------------------------------------------------------------------------
create policy questions_read on public.questions for select using (not hidden or public.is_moderator());
-- Les réponses et commentaires masqués restent listés (texte vidé) pour afficher « Réponse masquée ».
create policy answers_read on public.answers for select using (
  exists (select 1 from public.questions q where q.id = question_id and (not q.hidden or public.is_moderator()))
);
create policy comments_read on public.answer_comments for select using (
  exists (select 1 from public.answers a join public.questions q on q.id = a.question_id where a.id = answer_id and (not q.hidden or public.is_moderator()))
);
create policy votes_own_read on public.answer_votes for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Écriture : saisonnier qui peut publier, quotas par jour (déclencheurs).
-- ---------------------------------------------------------------------------
create policy questions_insert on public.questions for insert to authenticated
  with check (author_id = auth.uid() and public.can_publish());
create policy answers_insert on public.answers for insert to authenticated
  with check (
    author_id = auth.uid() and public.can_publish()
    and exists (select 1 from public.questions q where q.id = question_id and not q.hidden)
  );
create policy comments_insert on public.answer_comments for insert to authenticated
  with check (
    author_id = auth.uid() and public.can_publish()
    and exists (select 1 from public.answers a join public.questions q on q.id = a.question_id where a.id = answer_id and not a.hidden and not q.hidden)
  );
-- « Utile » : tout compte qui peut écrire, sauf sur sa propre réponse.
create policy votes_insert on public.answer_votes for insert to authenticated
  with check (
    user_id = auth.uid() and public.can_write()
    and not exists (select 1 from public.answers a where a.id = answer_id and a.author_id = auth.uid())
  );
create policy votes_delete on public.answer_votes for delete to authenticated
  using (user_id = auth.uid() and public.can_write());

revoke update, delete on public.questions, public.answers, public.answer_comments from anon, authenticated;
revoke update on public.answer_votes from anon, authenticated;
revoke insert, delete on public.questions, public.answers, public.answer_comments, public.answer_votes from anon;

-- Début du jour à La Plagne (les quotas se remettent à zéro à minuit).
create or replace function public.local_day_start() returns timestamptz
language sql stable as $$ select (public.local_today()::timestamp at time zone 'Europe/Paris') $$;

create or replace function public.questions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  new.status := 'open';
  new.chosen_answer_id := null;
  new.answer_count := 0;
  new.hidden := false;
  new.created_at := now();
  new.title := btrim(new.title);
  perform pg_advisory_xact_lock(hashtext('questions:' || new.author_id::text));
  select count(*) into n from public.questions where author_id = new.author_id and created_at >= public.local_day_start();
  if n >= public.limit_for('questions_per_day') then
    raise exception 'question_limit' using errcode = 'P0001', detail = public.limit_for('questions_per_day')::text;
  end if;
  return new;
end $$;
create trigger questions_guard before insert on public.questions for each row execute function public.questions_guard();

-- Réponses et commentaires partagent le même quota quotidien.
create or replace function public.answers_today(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.answers where author_id = p_user and created_at >= public.local_day_start())::int
       + (select count(*) from public.answer_comments where author_id = p_user and created_at >= public.local_day_start())::int
$$;

create or replace function public.answers_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.useful_count := 0;
  new.hidden := false;
  new.hidden_reason := null;
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('answers:' || new.author_id::text));
  if public.answers_today(new.author_id) >= public.limit_for('answers_per_day') then
    raise exception 'answer_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger answers_guard before insert on public.answers for each row execute function public.answers_guard();

create or replace function public.comments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.hidden := false;
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('answers:' || new.author_id::text));
  if public.answers_today(new.author_id) >= public.limit_for('answers_per_day') then
    raise exception 'answer_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger comments_guard before insert on public.answer_comments for each row execute function public.comments_guard();

-- Compteurs publics.
create or replace function public.answers_count_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare qid uuid := coalesce(new.question_id, old.question_id);
begin
  update public.questions set answer_count = (select count(*) from public.answers where question_id = qid and not hidden) where id = qid;
  return null;
end $$;
create trigger answers_count_sync after insert or delete or update of hidden on public.answers
  for each row execute function public.answers_count_sync();

create or replace function public.votes_count_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare aid uuid := coalesce(new.answer_id, old.answer_id);
begin
  update public.answers set useful_count = (select count(*) from public.answer_votes where answer_id = aid) where id = aid;
  return null;
end $$;
create trigger votes_count_sync after insert or delete on public.answer_votes
  for each row execute function public.votes_count_sync();

-- Marquer comme résolu : l'auteur de la question choisit une réponse de cette question.
create or replace function public.resolve_question(p_question uuid, p_answer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.questions;
begin
  select * into q from public.questions where id = p_question for update;
  if not found or q.author_id <> auth.uid() or not public.can_write() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_answer is not null and not exists (select 1 from public.answers where id = p_answer and question_id = p_question and not hidden) then
    raise exception 'answer_not_in_question' using errcode = 'P0001';
  end if;
  update public.questions set status = case when p_answer is null then 'open' else 'resolved' end, chosen_answer_id = p_answer where id = p_question;
end $$;

-- Questions proches (suggestions de doublons) : recherche plein texte en français, termes en OU.
create or replace function public.similar_questions(p_text text, p_limit integer default 3)
returns table (id uuid, title text, status text, answer_count integer, rank real)
language sql stable security definer set search_path = public as $$
  with q as (
    select nullif(replace(plainto_tsquery('french', coalesce(p_text, ''))::text, '&', '|'), '')::tsquery as tsq
  )
  select x.id, x.title, x.status, x.answer_count, ts_rank(x.search, q.tsq) as rank
  from public.questions x, q
  where q.tsq is not null and not x.hidden and x.search @@ q.tsq
  order by rank desc, x.created_at desc
  limit least(greatest(p_limit, 1), 10)
$$;

-- Recherche (page Questions).
create or replace function public.search_questions(p_text text)
returns setof public.questions
language sql stable security definer set search_path = public as $$
  select x.* from public.questions x
  where not x.hidden and x.search @@ websearch_to_tsquery('french', p_text)
  order by ts_rank(x.search, websearch_to_tsquery('french', p_text)) desc, x.created_at desc
  limit 50
$$;

-- ---------------------------------------------------------------------------
-- FAQ (édition réservée aux admins)
-- ---------------------------------------------------------------------------
create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('housing', 'transport', 'work', 'health', 'daily', 'deals')),
  question text not null check (char_length(btrim(question)) between 5 and 200),
  answer text not null check (char_length(btrim(answer)) between 2 and 2000),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  pinned boolean not null default true,
  sort integer not null default 0,
  source_question_id uuid references public.questions (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.faq_items enable row level security;
create policy faq_read on public.faq_items for select using (pinned or public.is_moderator());
create policy faq_admin_insert on public.faq_items for insert to authenticated with check (public.is_admin());
create policy faq_admin_update on public.faq_items for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy faq_admin_delete on public.faq_items for delete to authenticated using (public.is_admin());
revoke insert, update, delete on public.faq_items from anon;

create or replace function public.faq_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger faq_touch before insert or update on public.faq_items for each row execute function public.faq_touch();

create or replace function public.faq_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.audit('faq_' || lower(tg_op), 'faq', coalesce(new.id, old.id)::text, '{}'::jsonb);
  return null;
end $$;
create trigger faq_audit after insert or update or delete on public.faq_items for each row execute function public.faq_audit();

-- ---------------------------------------------------------------------------
-- Abonnements (zones, catégories, questions suivies)
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('zone', 'category', 'question')),
  target text not null check (char_length(target) <= 64),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target)
);
alter table public.subscriptions enable row level security;
create policy subs_own_read on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy subs_own_insert on public.subscriptions for insert to authenticated with check (user_id = auth.uid() and public.can_write());
create policy subs_own_delete on public.subscriptions for delete to authenticated using (user_id = auth.uid());
revoke update on public.subscriptions from anon, authenticated;
revoke all on public.subscriptions from anon;

-- L'auteur suit sa propre question d'office.
create or replace function public.questions_autofollow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscriptions (user_id, kind, target) values (new.author_id, 'question', new.id::text) on conflict do nothing;
  return null;
end $$;
create trigger questions_autofollow after insert on public.questions for each row execute function public.questions_autofollow();
