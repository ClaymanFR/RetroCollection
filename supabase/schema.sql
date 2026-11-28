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

-- ============ ÉTAPE 3 : LA SYNCHRONISATION (voir js/synchro.js) ============
-- Deux colonnes pour ne JAMAIS perdre un jeu quand on utilise plusieurs appareils :
--   modifie_le  = quand ce jeu a été modifié pour la dernière fois (sur n'importe quel
--                 appareil). Si deux appareils ont modifié le même jeu, le plus récent gagne.
--   supprime_le = quand ce jeu a été supprimé (null s'il ne l'est pas). On ne supprime pas
--                 vraiment la ligne : on la marque. Comme ça, un autre appareil qui a encore
--                 le jeu en mémoire apprend qu'il a été supprimé, au lieu de le renvoyer.
-- ("if not exists" : on peut relancer ce bloc sans erreur)
alter table public.collection
  add column if not exists modifie_le  timestamptz not null default now(),
  add column if not exists supprime_le timestamptz;
alter table public.wishlist
  add column if not exists modifie_le  timestamptz not null default now(),
  add column if not exists supprime_le timestamptz;

-- ============ SÉCURITÉ : DES LIMITES (relecture de sécurité) ============
-- Quand le site sera public, n'importe qui avec un compte Google pourra s'inscrire. Sans
-- limites, une seule personne pourrait remplir la base (500 Mo dans l'offre gratuite) avec
-- des notes de plusieurs millions de lettres, ou des millions de jeux, et bloquer le site
-- pour tout le monde. Le site respecte déjà ces limites (LIMITES dans js/collection.js) :
-- elles ne gênent donc personne d'honnête.
-- (On peut relancer ce bloc sans erreur : chaque règle est d'abord supprimée si elle existe.)

-- 1) La longueur des textes
alter table public.collection drop constraint if exists collection_longueurs;
alter table public.collection add constraint collection_longueurs check (
  char_length(id) between 1 and 40 and char_length(titre) between 1 and 300
  and char_length(coalesce(fichier, '')) <= 300 and char_length(coalesce(region, '')) <= 100
  and char_length(notes) <= 2000
);
alter table public.wishlist drop constraint if exists wishlist_longueurs;
alter table public.wishlist add constraint wishlist_longueurs check (
  char_length(id) between 1 and 40 and char_length(titre) between 1 and 300
  and char_length(coalesce(fichier, '')) <= 300 and char_length(coalesce(region, '')) <= 100
  and char_length(note) <= 2000
);

-- 2) Pas plus de 5 000 jeux par personne et par table (un "déclencheur", ou trigger :
--    une fonction que la base lance toute seule AVANT chaque ajout)
create or replace function public.limiter_nombre_de_jeux() returns trigger
language plpgsql set search_path = '' as $$
declare
  nombre integer;
begin
  -- Une ligne qui existe déjà (mise à jour par "upsert") ne compte pas comme un nouveau jeu
  execute format('select count(*) from public.%I where user_id = $1 and id <> $2', tg_table_name)
    into nombre using new.user_id, new.id;
  if nombre >= 5000 then
    raise exception 'Limite de 5000 jeux atteinte' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists limiter_collection on public.collection;
create trigger limiter_collection before insert on public.collection
  for each row execute function public.limiter_nombre_de_jeux();
drop trigger if exists limiter_wishlist on public.wishlist;
create trigger limiter_wishlist before insert on public.wishlist
  for each row execute function public.limiter_nombre_de_jeux();

-- ============ LE "RÉVEIL" : empêcher la mise en pause du projet ============
-- L'offre gratuite de Supabase met le projet en pause après 7 jours sans activité.
-- Une tâche GitHub Actions (.github/workflows/reveil-supabase.yml) appelle cette fonction
-- tous les 3 jours : ça fait une petite requête dans la base, et le projet reste éveillé.
-- SÉCURITÉ : la fonction répond juste 1. Elle ne lit AUCUNE table : même un inconnu qui
-- l'appelle (elle est ouverte à "anon", les visiteurs non connectés) n'apprend rien.
create or replace function public.ping() returns integer
language sql stable set search_path = '' as $$ select 1 $$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
