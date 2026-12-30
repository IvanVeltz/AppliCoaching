-- Types de séance : un enum évite les fautes de frappe ("fractionné" / "Fractionne"…)
create type session_type as enum (
  'footing', 'fractionne', 'seuil', 'sortie_longue',
  'cotes', 'recuperation', 'course'
);

-- Les athlètes
create table athletes (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references auth.users(id) on delete cascade
             default auth.uid(),
  user_id    uuid unique references auth.users(id) on delete set null,
  name       text not null,
  email      text,
  created_at timestamptz not null default now()
);

-- Les séances
create table sessions (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references auth.users(id) on delete cascade
              default auth.uid(),
  athlete_id  uuid not null references athletes(id) on delete cascade,
  date        date not null,
  type        session_type not null,
  distance_km numeric(5,1) check (distance_km >= 0),
  title       text not null,
  details     text,
  created_at  timestamptz not null default now()
);

create index on sessions (athlete_id, date);

-- Sécurité (Row Level Security)
alter table athletes enable row level security;
alter table sessions enable row level security;

create policy "coach gère ses athlètes" on athletes
  for all using (coach_id = auth.uid())
  with check (coach_id = auth.uid());

create policy "athlète voit sa fiche" on athletes
  for select using (user_id = auth.uid());

create policy "coach gère ses séances" on sessions
  for all using (coach_id = auth.uid())
  with check (
    coach_id = auth.uid()
    and athlete_id in (select id from athletes where coach_id = auth.uid())
  );

create policy "athlète lit ses séances" on sessions
  for select using (
    athlete_id in (select id from athletes where user_id = auth.uid())
  );

create function claim_athlete() returns void
language sql security definer set search_path = public as $$
  update athletes
  set user_id = auth.uid()
  where user_id is null
    and lower(email) = lower(auth.jwt() ->> 'email');
$$;

revoke execute on function claim_athlete() from public, anon;
grant execute on function claim_athlete() to authenticated;

-- Vrai quand l'athlète a choisi son propre mot de passe
alter table athletes add column password_set boolean not null default false;

-- L'athlète n'a pas le droit de modifier la table : cette fonction le fait pour lui,
-- uniquement sur sa propre fiche
create function mark_password_set() returns void
language sql security definer set search_path = public as $$
  update athletes set password_set = true where user_id = auth.uid();
$$;

revoke execute on function mark_password_set() from public, anon;
grant execute on function mark_password_set() to authenticated;

-- Optionnel : les athlètes déjà liés à un compte (tes tests) ne seront pas forcés
update athletes set password_set = true where user_id is not null;

-- Les allures de l'athlète, en secondes par km : {"ef": 360, "seuil": 270, ...}
alter table athletes add column paces jsonb not null default '{}'::jsonb;

-- Les blocs d'une séance (on s'en servira à l'étape suivante)
alter table sessions add column blocks jsonb not null default '[]'::jsonb;

-- Retour d'un athlète sur une séance : note d'effort sur 10 + commentaire
create table feedbacks (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null unique references sessions(id) on delete cascade,  -- un seul retour par séance
  athlete_id  uuid not null references athletes(id) on delete cascade,
  rpe         smallint not null check (rpe between 1 and 10),                  -- effort ressenti
  comment     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table feedbacks enable row level security;

-- L'athlète lit les retours de sa propre fiche
create policy "athlète lit ses retours" on feedbacks
  for select using (
    exists (select 1 from athletes a
            where a.id = feedbacks.athlete_id and a.user_id = auth.uid())
  );

-- L'athlète crée un retour uniquement sur SA séance, avec SA fiche
create policy "athlète crée son retour" on feedbacks
  for insert with check (
    exists (select 1
            from sessions s
            join athletes a on a.id = s.athlete_id
            where s.id = feedbacks.session_id
              and a.id = feedbacks.athlete_id
              and a.user_id = auth.uid())
  );

-- L'athlète modifie son retour (et ne peut pas le déplacer sur une autre séance)
create policy "athlète modifie son retour" on feedbacks
  for update
  using (
    exists (select 1 from athletes a
            where a.id = feedbacks.athlete_id and a.user_id = auth.uid())
  )
  with check (
    exists (select 1
            from sessions s
            join athletes a on a.id = s.athlete_id
            where s.id = feedbacks.session_id
              and a.id = feedbacks.athlete_id
              and a.user_id = auth.uid())
  );

-- Le coach lit les retours de ses athlètes (lecture seule : il n'écrit pas à la place de l'athlète)
create policy "coach lit les retours" on feedbacks
  for select using (
    exists (select 1 from athletes a
            where a.id = feedbacks.athlete_id and a.coach_id = auth.uid())
  );
-- Ajouté le 30/12 : retours athlètes (déjà exécuté, ne pas relancer)

-- Un abonnement = un appareil qui a accepté de recevoir des notifications
create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint   text not null unique,   -- adresse unique de l'appareil, fournie par le navigateur
  p256dh     text not null,          -- clé de chiffrement de l'appareil
  auth       text not null,          -- secret d'authentification de l'appareil
  created_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

-- Chacun gère uniquement ses propres abonnements
create policy "chacun gère ses abonnements" on push_subscriptions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());