-- Enjoy · V1.5 · J10 · Catégories d'activités gérées par un admin.
-- Migration depuis la liste fixe de la V1 : les cinq catégories deviennent des lignes, avec les mêmes
-- identifiants, donc les anciennes activités gardent leur catégorie. Côté interface, derrière VITE_FLAG_V15_CATEGORIES.

create table public.categories (
  id text primary key check (id ~ '^[a-z0-9_-]{2,24}$'),
  name_fr text not null check (char_length(btrim(name_fr)) between 2 and 30),
  name_en text not null check (char_length(btrim(name_en)) between 2 and 30),
  icon text check (icon is null or icon ~ '^[a-zA-Z]{2,20}$'),
  sort integer not null default 100,
  active boolean not null default true,
  builtin boolean not null default false
);
alter table public.categories enable row level security;
create policy categories_read on public.categories for select using (active or public.is_moderator());
create policy categories_admin_insert on public.categories for insert to authenticated with check (public.is_admin() and not builtin);
create policy categories_admin_update on public.categories for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke delete on public.categories from anon, authenticated;
revoke insert, update on public.categories from anon;

insert into public.categories (id, name_fr, name_en, icon, sort, builtin) values
  ('ski', 'Ski / snow', 'Ski / snowboard', 'ski', 1, true),
  ('sport', 'Sport', 'Sport', 'sport', 2, true),
  ('bar', 'Bar', 'Bar', 'bar', 3, true),
  ('soiree', 'Soirée', 'Night out', 'soiree', 4, true),
  ('autre', 'Autre', 'Other', 'dots', 99, true);

-- Une catégorie intégrée garde son identifiant (les anciennes activités y renvoient).
create or replace function public.categories_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.id is distinct from old.id or new.builtin is distinct from old.builtin) then
    raise exception 'forbidden_field' using errcode = '42501';
  end if;
  perform public.audit('category_' || lower(tg_op), 'category', new.id, jsonb_build_object('active', new.active));
  return new;
end $$;
create trigger categories_guard before insert or update on public.categories for each row execute function public.categories_guard();

-- La liste fixe devient une référence à la table.
alter table public.activities drop constraint if exists activities_category_check;
alter table public.activities add constraint activities_category_fk foreign key (category) references public.categories (id);

-- On ne crée plus d'activité dans une catégorie désactivée (les anciennes restent visibles).
create or replace function public.activities_category_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.categories where id = new.category and active) then
    raise exception 'category_inactive' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger activities_category_active before insert on public.activities for each row execute function public.activities_category_active();
