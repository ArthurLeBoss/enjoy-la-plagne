-- Enjoy · V2 · J13 · Passkeys (Face ID, empreinte) en plus du code de récupération.
-- La cérémonie WebAuthn se fait dans la fonction serveur « passkey » ; la base garde les clés publiques
-- et des défis à usage unique. Aucune donnée biométrique ne quitte le téléphone.

create table public.passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  label text check (label is null or char_length(label) <= 40),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user on public.passkeys (user_id);
alter table public.passkeys enable row level security;
create policy passkeys_own on public.passkeys for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.passkeys from anon, authenticated;
revoke all on public.passkeys from anon;
-- La clé publique et le compteur ne servent qu'au serveur.
revoke select on public.passkeys from authenticated;
grant select (id, label, created_at, last_used_at) on public.passkeys to authenticated;

create table public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('register', 'login')),
  challenge text not null,
  expires_at timestamptz not null default now() + interval '5 minutes'
);
alter table public.webauthn_challenges enable row level security;
revoke all on public.webauthn_challenges from anon, authenticated;

-- Supprimer une de ses passkeys (le code de récupération reste toujours là en secours).
create or replace function public.delete_my_passkey(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.passkeys where id = p_id and user_id = auth.uid()
$$;

-- --- Fonctions réservées au serveur ---
create or replace function public.passkey_challenge_new(p_kind text, p_user uuid, p_challenge text) returns uuid
language sql security definer set search_path = public as $$
  delete from public.webauthn_challenges where expires_at < now();
  insert into public.webauthn_challenges (kind, user_id, challenge) values (p_kind, p_user, p_challenge) returning id;
$$;

-- Défi à usage unique : lu et supprimé d'un coup, refusé s'il a expiré.
create or replace function public.passkey_challenge_take(p_id uuid, p_kind text)
returns table (user_id uuid, challenge text)
language sql security definer set search_path = public as $$
  delete from public.webauthn_challenges c where c.id = p_id and c.kind = p_kind and c.expires_at > now()
  returning c.user_id, c.challenge
$$;

create or replace function public.passkey_save(p_user uuid, p_credential text, p_public_key text, p_counter bigint, p_transports text[], p_label text)
returns void language sql security definer set search_path = public as $$
  insert into public.passkeys (user_id, credential_id, public_key, counter, transports, label)
  values (p_user, p_credential, p_public_key, p_counter, coalesce(p_transports, '{}'), p_label)
$$;

create or replace function public.passkey_find(p_credential text)
returns table (user_id uuid, public_key text, counter bigint, transports text[], banned boolean)
language sql stable security definer set search_path = public as $$
  select k.user_id, k.public_key, k.counter, k.transports, p.banned_at is not null
  from public.passkeys k join public.profiles p on p.id = k.user_id where k.credential_id = p_credential
$$;

-- Le compteur doit augmenter (sinon : clé clonée). Les authentificateurs qui renvoient 0 sont acceptés.
create or replace function public.passkey_used(p_credential text, p_counter bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare cur bigint;
begin
  select counter into cur from public.passkeys where credential_id = p_credential for update;
  if not found then return false; end if;
  if p_counter <> 0 and p_counter <= cur then
    insert into public.audit_log (action, target_type, target_id) values ('passkey_counter_replay', 'passkey', p_credential);
    return false;
  end if;
  update public.passkeys set counter = greatest(cur, p_counter), last_used_at = now() where credential_id = p_credential;
  return true;
end $$;

create or replace function public.passkey_list_for(p_user uuid) returns table (credential_id text, transports text[])
language sql stable security definer set search_path = public as $$
  select credential_id, transports from public.passkeys where user_id = p_user
$$;

do $$ declare f text; begin
  foreach f in array array['passkey_challenge_new(text,uuid,text)', 'passkey_challenge_take(uuid,text)',
    'passkey_save(uuid,text,text,bigint,text[],text)', 'passkey_find(text)', 'passkey_used(text,bigint)', 'passkey_list_for(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
