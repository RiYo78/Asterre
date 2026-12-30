-- ASTERRE · Table en direct. À exécuter une fois dans Supabase (SQL Editor), APRÈS avoir créé le compte du MJ
-- (Authentication > Users > Add user). Peut être relancé sans rien perdre.

-- Qui est MJ ---------------------------------------------------------------
create table if not exists public.mjs (uid uuid primary key references auth.users(id) on delete cascade);
alter table public.mjs enable row level security;
revoke all on public.mjs from anon, authenticated;
-- Le compte du MJ, s'il est le seul. Tout autre compte n'a aucun droit.
insert into public.mjs select id from auth.users where not exists (select 1 from public.mjs) and (select count(*) from auth.users) = 1;

create or replace function public.est_mj() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.mjs where uid = (select auth.uid())) $$;
revoke all on function public.est_mj() from public;
grant execute on function public.est_mj() to anon, authenticated;

-- Atelier du MJ (secrets, textes, objets, ce qui est révélé) : MJ seulement ---
create table if not exists public.prive (id text primary key, doc jsonb not null, maj timestamptz not null default now());
alter table public.prive enable row level security;
revoke all on public.prive from anon, authenticated;
grant select, insert, update, delete on public.prive to authenticated;
drop policy if exists mj on public.prive;
create policy mj on public.prive for all to authenticated using ((select public.est_mj())) with check ((select public.est_mj()));

-- Ce que voient les joueurs : le site du MJ n'y écrit que ce qui est révélé ----
create table if not exists public.vue (id text primary key, doc jsonb not null, maj timestamptz not null default now());
alter table public.vue enable row level security;
revoke all on public.vue from anon, authenticated;
grant select on public.vue to anon, authenticated;
grant insert, update, delete on public.vue to authenticated;
drop policy if exists lire on public.vue;
create policy lire on public.vue for select to anon, authenticated using (true);
drop policy if exists ajouter on public.vue;
create policy ajouter on public.vue for insert to authenticated with check ((select public.est_mj()));
drop policy if exists changer on public.vue;
create policy changer on public.vue for update to authenticated using ((select public.est_mj())) with check ((select public.est_mj()));
drop policy if exists retirer on public.vue;
create policy retirer on public.vue for delete to authenticated using ((select public.est_mj()));

-- Fiches des PJ -------------------------------------------------------------
create table if not exists public.fiches (pj text primary key, doc jsonb not null default '{}', maj timestamptz not null default now());
alter table public.fiches enable row level security;
revoke all on public.fiches from anon, authenticated;
grant select on public.fiches to anon, authenticated;
drop policy if exists lire on public.fiches;
create policy lire on public.fiches for select to anon, authenticated using (true);
insert into public.fiches (pj) values ('thomas'), ('rebecca') on conflict do nothing;

create table if not exists public.codes (pj text primary key references public.fiches(pj) on delete cascade,
  code text not null default replace(gen_random_uuid()::text, '-', ''));
alter table public.codes enable row level security;
revoke all on public.codes from anon, authenticated;
grant select on public.codes to authenticated;
drop policy if exists mj on public.codes;
create policy mj on public.codes for select to authenticated using ((select public.est_mj()));
insert into public.codes (pj) values ('thomas'), ('rebecca') on conflict do nothing;

create or replace function public.peut_jouer(p_pj text, p_code text) returns boolean
language sql stable security definer set search_path = '' as
$$ select public.est_mj() or exists (select 1 from public.codes where pj = p_pj and code = p_code) $$;
revoke all on function public.peut_jouer(text, text) from public, anon, authenticated;

create or replace function public.ecrire_fiche(p_pj text, p_code text, p_modif jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_jouer(p_pj, p_code) then raise exception 'Lien de joueur invalide'; end if;
  if jsonb_typeof(p_modif) <> 'object' or length(p_modif::text) > 60000 then raise exception 'Fiche refusée'; end if;
  -- Fusion champ par champ : le MJ et le joueur peuvent écrire en même temps.
  insert into public.fiches as f (pj, doc) values (p_pj, p_modif)
    on conflict (pj) do update set doc = f.doc || excluded.doc, maj = now();
end $$;
revoke all on function public.ecrire_fiche(text, text, jsonb) from public;
grant execute on function public.ecrire_fiche(text, text, jsonb) to anon, authenticated;

-- Carnets de dates : privés, lus seulement avec le lien du joueur (ou par le MJ) ------
create table if not exists public.carnets (pj text primary key, doc jsonb not null default '{}', maj timestamptz not null default now());
alter table public.carnets enable row level security;
revoke all on public.carnets from anon, authenticated;

create or replace function public.lire_carnet(p_pj text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.peut_jouer(p_pj, p_code) then raise exception 'Lien de joueur invalide'; end if;
  return (select doc from public.carnets where pj = p_pj);
end $$;
revoke all on function public.lire_carnet(text, text) from public;
grant execute on function public.lire_carnet(text, text) to anon, authenticated;

create or replace function public.ecrire_carnet(p_pj text, p_code text, p_doc jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_jouer(p_pj, p_code) then raise exception 'Lien de joueur invalide'; end if;
  if jsonb_typeof(p_doc) <> 'object' or length(p_doc::text) > 60000 then raise exception 'Carnet refusé'; end if;
  insert into public.carnets (pj, doc) values (p_pj, p_doc) on conflict (pj) do update set doc = excluded.doc, maj = now();
end $$;
revoke all on function public.ecrire_carnet(text, text, jsonb) from public;
grant execute on function public.ecrire_carnet(text, text, jsonb) to anon, authenticated;

-- Dossiers des PJ (compétences ouvertes, savoirs, cœurs) : écrits par le MJ, lus par chaque joueur avec SON lien ------
create table if not exists public.dossiers (id text primary key references public.fiches(pj) on delete cascade, doc jsonb not null default '{}', maj timestamptz not null default now());
alter table public.dossiers enable row level security;
revoke all on public.dossiers from anon, authenticated;
grant select, insert, update, delete on public.dossiers to authenticated;
drop policy if exists mj on public.dossiers;
create policy mj on public.dossiers for all to authenticated using ((select public.est_mj())) with check ((select public.est_mj()));

create or replace function public.lire_dossier(p_pj text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.peut_jouer(p_pj, p_code) then raise exception 'Lien de joueur invalide'; end if;
  return (select doc from public.dossiers where id = p_pj);
end $$;
revoke all on function public.lire_dossier(text, text) from public;
grant execute on function public.lire_dossier(text, text) to anon, authenticated;

-- Dés : tirés par le serveur --------------------------------------------------
create table if not exists public.des (id bigint generated always as identity primary key, qui text not null,
  n int not null, faces int not null, modif int not null, jets int[] not null, total int not null, cree timestamptz not null default now());
alter table public.des enable row level security;
revoke all on public.des from anon, authenticated;
grant select on public.des to anon, authenticated;
drop policy if exists lire on public.des;
create policy lire on public.des for select to anon, authenticated using (true);

create or replace function public.lancer(p_pj text, p_code text, p_n int, p_faces int, p_modif int) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare j int[];
begin
  if p_pj = 'mj' then
    if not public.est_mj() then raise exception 'Réservé au MJ'; end if;
  elsif not public.peut_jouer(p_pj, p_code) then raise exception 'Lien de joueur invalide'; end if;
  if p_n is null or p_n not between 1 and 20 or p_faces is null or p_faces not between 2 and 1000
     or p_modif is null or abs(p_modif) > 1000 then raise exception 'Jet refusé'; end if;
  select array_agg(1 + floor(random() * p_faces)::int) into j from generate_series(1, p_n);
  insert into public.des (qui, n, faces, modif, jets, total)
    values (p_pj, p_n, p_faces, p_modif, j, (select sum(x) from unnest(j) x) + p_modif);
  delete from public.des where id < (select max(id) - 200 from public.des);
end $$;
revoke all on function public.lancer(text, text, int, int, int) from public;
grant execute on function public.lancer(text, text, int, int, int) to anon, authenticated;

-- Images envoyées par le MJ : adresses impossibles à deviner, liste interdite ---
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('images', 'images', true, 8000000, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists mj_images on storage.objects;
create policy mj_images on storage.objects for insert to authenticated with check (bucket_id = 'images' and (select public.est_mj()));

-- Diffusion en direct -----------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['vue','fiches','des'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select case when exists (select 1 from public.mjs) then 'OK : la table est prête'
            else 'ATTENTION : crée d''abord le compte du MJ, puis relance ce script' end as resultat;
