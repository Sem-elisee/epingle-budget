-- Épingle : espace en ligne pour garder l'iPhone et le PC identiques.
-- À coller dans Supabase, SQL Editor, puis Run. Peut être relancé sans rien perdre.
-- Seul du texte chiffré arrive ici. Limite connue : un code de liaison est court. Qui garderait une copie d'un dépôt,
-- côté hébergeur par exemple, pourrait retrouver le code en quelques heures de calcul, puis lire la copie.
-- « heure » : heure du serveur en millisecondes. L'app s'arrête si la date de l'appareil est fausse.

begin;

create table if not exists public.coffres (
  id         text        primary key,
  version    integer     not null,
  data       text,                    -- null : copie effacée, l'autre appareil s'arrête au lieu de la recréer
  updated_at timestamptz not null default now()
);

-- Codes de liaison en cours : 10 minutes, une seule utilisation. « data » : accès à la copie, chiffré par le code.
create table if not exists public.depots (
  id     text        primary key,
  data   text        not null,
  expire timestamptz not null
);

-- Codes faux essayés, tous appareils confondus. Une seule ligne.
create table if not exists public.essais (
  seul  boolean     primary key default true check (seul),
  debut timestamptz not null,
  faux  integer     not null
);
insert into public.essais (seul, debut, faux) values (true, now(), 0) on conflict do nothing;

-- Personne ne touche les tables directement : ni lecture, ni liste, ni écriture.
alter table public.coffres enable row level security;
alter table public.depots  enable row level security;
alter table public.essais  enable row level security;
revoke all on table public.coffres, public.depots, public.essais from public, anon, authenticated;

-- Heure du serveur, en millisecondes. Appelée seulement par les fonctions ci-dessous.
create or replace function public.epingle_heure()
returns bigint
language sql
volatile
set search_path = ''
as $$ select floor(extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- Renvoie les données seulement si la copie en ligne est plus récente que « p_depuis ».
-- 15 s au lieu des 3 s d'office : une copie lourde peut les dépasser quand la base gratuite est ralentie.
create or replace function public.lire(p_id text, p_depuis integer)
returns json
language plpgsql
volatile
security definer
set search_path = ''
set statement_timeout = '15s'
as $$
declare
  c public.coffres%rowtype;
begin
  select t.* into c from public.coffres as t where t.id = p_id;
  if not found then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'absent');
  end if;
  if c.data is null then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'efface');
  end if;
  if c.version > p_depuis then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'ok', 'version', c.version, 'data', c.data);
  end if;
  return json_build_object('heure', public.epingle_heure(), 'etat', 'ok', 'version', c.version);
end;
$$;

-- Écrit seulement si personne n'a écrit entre-temps (compare et échange). 5 Mo au plus : environ vingt photos. « p_version » 0 : crée la copie.
create or replace function public.ecrire(p_id text, p_version integer, p_data text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
set statement_timeout = '15s'
as $$
declare
  c public.coffres%rowtype;
  v integer;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_version is null or p_version < 0 or p_data is null or p_data = '' then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'invalide');
  end if;
  if octet_length(p_data) > 5000000 then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'gros');
  end if;

  if p_version = 0 then
    -- Une création à la fois : la limite de 10 copies tient même si deux demandes arrivent ensemble.
    perform pg_advisory_xact_lock(5051966);
    if not exists (select 1 from public.coffres as t where t.id = p_id) then
      if (select count(*) from public.coffres as t where t.data is not null) >= 10 then
        return json_build_object('heure', public.epingle_heure(), 'etat', 'plein');
      end if;
      insert into public.coffres (id, version, data) values (p_id, 1, p_data);
      return json_build_object('heure', public.epingle_heure(), 'etat', 'ok', 'version', 1);
    end if;
  end if;

  -- Une seule instruction : deux écritures simultanées ne peuvent pas réussir toutes les deux.
  update public.coffres as t
     set version = t.version + 1, data = p_data, updated_at = now()
   where t.id = p_id and t.version = p_version and t.data is not null
  returning t.version into v;
  if found then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'ok', 'version', v);
  end if;

  select t.* into c from public.coffres as t where t.id = p_id;
  if not found then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'absent');
  end if;
  if c.data is null then
    return json_build_object('heure', public.epingle_heure(), 'etat', 'efface');
  end if;
  return json_build_object('heure', public.epingle_heure(), 'etat', 'conflit', 'version', c.version);
end;
$$;

-- Efface les données et garde une trace vide.
create or replace function public.effacer(p_id text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.coffres as t
     set version = t.version + 1, data = null, updated_at = now()
   where t.id = p_id and t.data is not null;
  if not found and not exists (select 1 from public.coffres as t where t.id = p_id) then
    return json_build_object('etat', 'absent');
  end if;
  -- Les traces ne s'accumulent pas. Pour l'app, une copie absente vaut une copie effacée.
  delete from public.coffres as t
   where t.data is null
     and t.id not in (select r.id from public.coffres as r where r.data is null order by r.updated_at desc limit 100);
  return json_build_object('etat', 'efface');
end;
$$;

-- Dépose un code de liaison. Heure du serveur partout : l'horloge d'un téléphone peut être fausse.
create or replace function public.deposer(p_id text, p_data text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t0 timestamptz;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_data is null or p_data = '' or octet_length(p_data) > 500 then
    return json_build_object('etat', 'invalide');
  end if;
  -- Dépôts et essais passent un par un : les limites tiennent même si des demandes arrivent ensemble.
  perform pg_advisory_xact_lock(5051967);
  t0 := clock_timestamp();
  if exists (select 1 from public.essais as e where e.faux >= 20 and e.debut > t0 - interval '10 minutes') then
    return json_build_object('etat', 'bloque');
  end if;
  delete from public.depots as d where d.expire <= t0;
  if (select count(*) from public.depots) >= 3 then
    return json_build_object('etat', 'plein');
  end if;
  insert into public.depots (id, data, expire) values (p_id, p_data, t0 + interval '10 minutes') on conflict do nothing;
  if not found then
    return json_build_object('etat', 'invalide');
  end if;
  return json_build_object('etat', 'ok', 'duree', 600);
end;
$$;

-- Rend un dépôt et le supprime d'un même geste : deux appareils ne peuvent pas prendre le même.
-- 20 codes faux en 10 minutes : tous les dépôts sont supprimés, et plus rien n'est rendu avant la fin des 10 minutes.
create or replace function public.prendre(p_id text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t0 timestamptz;
  v_data text;
  v_faux integer;
begin
  perform pg_advisory_xact_lock(5051967);
  t0 := clock_timestamp();
  if exists (select 1 from public.essais as e where e.faux >= 20 and e.debut > t0 - interval '10 minutes') then
    return json_build_object('etat', 'bloque');
  end if;
  delete from public.depots as d where d.expire <= t0;
  delete from public.depots as d where d.id = p_id returning d.data into v_data;
  if found then
    return json_build_object('etat', 'ok', 'data', v_data);
  end if;

  insert into public.essais as e (seul, debut, faux) values (true, t0, 1)
  on conflict on constraint essais_pkey do update
     set faux  = case when e.debut > t0 - interval '10 minutes' then e.faux + 1 else 1 end,
         debut = case when e.debut > t0 - interval '10 minutes' and e.faux > 0 then e.debut else t0 end
  returning e.faux into v_faux;
  if v_faux >= 20 then
    delete from public.depots as d where true;
    return json_build_object('etat', 'bloque');
  end if;
  return json_build_object('etat', 'faux');
end;
$$;

-- Annule un code avant son heure. Répond pareil qu'il existe ou non : n'aide pas à deviner.
create or replace function public.retirer(p_id text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.depots as d where d.id = p_id;
  return json_build_object('etat', 'ok');
end;
$$;

-- Par défaut, tout le monde peut appeler une fonction : on retire tout, puis on ouvre au strict nécessaire.
revoke all on function public.epingle_heure() from public, anon, authenticated;
revoke all on function public.lire(text, integer) from public, anon, authenticated;
revoke all on function public.ecrire(text, integer, text) from public, anon, authenticated;
revoke all on function public.effacer(text) from public, anon, authenticated;
revoke all on function public.deposer(text, text) from public, anon, authenticated;
revoke all on function public.prendre(text) from public, anon, authenticated;
revoke all on function public.retirer(text) from public, anon, authenticated;
grant execute on function public.lire(text, integer) to anon;
grant execute on function public.ecrire(text, integer, text) to anon;
grant execute on function public.effacer(text) to anon;
grant execute on function public.deposer(text, text) to anon;
grant execute on function public.prendre(text) to anon;
grant execute on function public.retirer(text) to anon;

commit;

notify pgrst, 'reload schema';

-- L'app répond « plein » alors que tu n'as qu'une copie ? Regarde ce qui existe (aucune donnée lisible) :
--   select left(id, 6) as debut, version, length(data) as taille, updated_at from public.coffres order by updated_at desc;
-- puis supprime une ligne que tu ne reconnais pas :
--   delete from public.coffres where id like 'DEBUT%';
-- L'app répond « trop d'essais » ? Quelqu'un a tenté des codes au hasard. Attends dix minutes, ou remets le compteur à zéro :
--   update public.essais set faux = 0;
