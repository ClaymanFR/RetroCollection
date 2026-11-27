-- =====================================================================
-- schema.sql — la structure de la base de données Supabase
-- ---------------------------------------------------------------------
-- C'est la "recette" de la base : si un jour il faut la recréer (nouveau
-- projet Supabase), colle tout ce fichier dans SQL Editor → Run.
-- Il ne contient AUCUN secret : il peut aller sur GitHub.
--
-- Deux tables, une ligne par jeu, avec les mêmes champs que les objets
-- de collection.js et wishlist.js (en snake_case : dateAchat → date_achat).
-- La colonne "console" remplace le préfixe "wii." des clés du localStorage.
--
-- Deux verrous :
--   1. les GRANT  = qui a le droit d'entrer dans la table (seulement les
--      utilisateurs connectés, "authenticated" ; les anonymes, rien) ;
--   2. la RLS     = une fois entré, chacun ne voit que SES lignes
--      (Supabase ajoute "WHERE user_id = moi" à chaque requête).
-- =====================================================================

-- ============ TA COLLECTION ============
create table public.collection (
  id          text not null,                       -- l'id actuel de tes jeux (nouvelId)
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  console     text not null check (console in ('ps2', 'wii')),
  titre       text not null,
  fichier     text,                                -- nom de l'image de jaquette (ou null)
  region      text,
  etat        text check (etat in ('complet', 'sans-notice', 'loose')),
  statut      text check (statut in ('pas-commence', 'en-cours', 'termine', 'cent')),
  prix        numeric(8, 2) check (prix >= 0),
  date_achat  date,
  notes       text not null default '',
  ajoute_le   timestamptz not null default now(),
  primary key (user_id, id)                        -- clé composée : l'id n'est unique que pour un utilisateur
);

-- ============ TA WISHLIST ============
create table public.wishlist (
  id          text not null,
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  console     text not null check (console in ('ps2', 'wii')),
  titre       text not null,
  fichier     text,
  region      text,
  prix_max    numeric(8, 2) check (prix_max >= 0),
  note        text not null default '',
  ajoute_le   timestamptz not null default now(),
  primary key (user_id, id)
);

-- ============ SÉCURITÉ : chacun ne voit que SES lignes ============
alter table public.collection enable row level security;
alter table public.wishlist   enable row level security;

create policy "Lire mes jeux"      on public.collection for select to authenticated using ((select auth.uid()) = user_id);
create policy "Ajouter mes jeux"   on public.collection for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Modifier mes jeux"  on public.collection for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Supprimer mes jeux" on public.collection for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Lire ma wishlist"       on public.wishlist for select to authenticated using ((select auth.uid()) = user_id);
create policy "Ajouter à ma wishlist"  on public.wishlist for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Modifier ma wishlist"   on public.wishlist for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Retirer de ma wishlist" on public.wishlist for delete to authenticated using ((select auth.uid()) = user_id);

-- ============ DROITS : seuls les utilisateurs connectés passent par l'API ============
-- (le projet a l'option "Grant API access to new tables automatically" DÉCOCHÉE,
--  donc sans ces lignes l'API ne peut toucher à aucune table)
grant select, insert, update, delete on public.collection to authenticated;
grant select, insert, update, delete on public.wishlist   to authenticated;
