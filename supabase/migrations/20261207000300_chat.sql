-- Enjoy · J1 · Chat des activités.

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete cascade,
  kind text not null default 'user' check (kind in ('user', 'system')),
  body text check (body is null or char_length(body) between 1 and 500),
  system_key text check (system_key is null or system_key in ('opened', 'joined', 'cancelled')),
  system_pseudo text,
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chat_kind_shape check (
    (kind = 'user' and author_id is not null and system_key is null and (body is not null or hidden))
    or (kind = 'system' and system_key is not null)
  )
);
create index chat_messages_activity on public.chat_messages (activity_id, created_at);
create index chat_messages_author_recent on public.chat_messages (author_id, created_at);
alter table public.chat_messages enable row level security;

-- Où on en est de sa lecture (pastille de non lus).
create table public.chat_reads (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
alter table public.chat_reads enable row level security;
create policy chat_reads_own on public.chat_reads for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.chat_reads from anon, authenticated;
revoke all on public.chat_reads from anon;

-- Le chat reste lisible N jours après la fin, puis il se ferme pour de bon.
create or replace function public.chat_readable(p_activity uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activities a
    where a.id = p_activity
      and now() < a.ends_at + make_interval(days => public.setting('chat_read_days'))
  )
$$;

-- On peut encore écrire jusqu'à N heures après la fin. Fermé dès l'annulation.
create or replace function public.chat_writable(p_activity uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activities a
    where a.id = p_activity and a.status = 'active' and not a.hidden
      and now() < a.ends_at + make_interval(hours => public.setting('chat_write_hours'))
  )
$$;

-- Lecture : les inscrits de l'activité, tant que le chat est lisible. La modération lit tout.
create policy chat_read on public.chat_messages for select to authenticated
  using ((public.is_going(activity_id) and public.chat_readable(activity_id)) or public.is_moderator());

-- Écriture : inscrit, chat ouvert, compte qui peut écrire, débit limité (déclencheur).
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (
    author_id = auth.uid() and kind = 'user'
    and public.can_write()
    and public.is_going(activity_id)
    and public.chat_writable(activity_id)
  );
revoke update, delete on public.chat_messages from anon, authenticated;
revoke all on public.chat_messages from anon;

create or replace function public.chat_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent integer;
begin
  if new.kind = 'system' then return new; end if;
  new.hidden := false;
  new.created_at := now();
  new.system_key := null;
  new.system_pseudo := null;
  select count(*) into recent from public.chat_messages
    where author_id = new.author_id and kind = 'user' and created_at > now() - interval '1 minute';
  if recent >= public.limit_for('chat_per_minute') then
    raise exception 'chat_rate_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger chat_guard before insert on public.chat_messages for each row execute function public.chat_guard();

-- Messages système (salon ouvert, X vient, annulation). Appelée par les fonctions serveur.
create or replace function public.chat_system(p_activity uuid, p_key text, p_user uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.chat_messages (activity_id, kind, system_key, system_pseudo)
  values (p_activity, 'system', p_key, (select pseudo::text from public.profiles where id = p_user))
$$;
revoke execute on function public.chat_system(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.promote_waitlist(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_activity_counts(uuid) from public, anon, authenticated;

-- Marquer le chat comme lu.
create or replace function public.mark_chat_read(p_activity uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.chat_reads (activity_id, user_id, last_read_at)
  select p_activity, auth.uid(), now() where public.is_going(p_activity)
  on conflict (activity_id, user_id) do update set last_read_at = now()
$$;

-- Non lus par activité, pour mes activités.
create or replace function public.my_unread() returns table (activity_id uuid, unread integer)
language sql stable security definer set search_path = public as $$
  select m.activity_id, count(c.id)::int
  from public.activity_members m
  join public.chat_messages c on c.activity_id = m.activity_id and c.kind = 'user' and c.author_id <> m.user_id
  left join public.chat_reads r on r.activity_id = m.activity_id and r.user_id = m.user_id
  where m.user_id = auth.uid() and m.state = 'going'
    and c.created_at > coalesce(r.last_read_at, m.joined_at)
    and public.chat_readable(m.activity_id)
  group by m.activity_id
$$;

-- Temps réel : Supabase Realtime respecte la RLS de lecture ci-dessus.
alter publication supabase_realtime add table public.chat_messages;
