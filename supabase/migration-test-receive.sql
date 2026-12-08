-- HOME MARKET — test de réception Pi (Testnet) : 5 pionniers reçoivent un petit envoi de Test-Pi.
-- À exécuter une seule fois sur la base Testnet. RLS activé, aucune policy : accès backend uniquement.

create table if not exists test_receive_settings (
  id int primary key default 1 check (id = 1),
  open boolean not null default true,
  max_slots int not null default 5 check (max_slots between 1 and 50)
);
insert into test_receive_settings (id) values (1) on conflict (id) do nothing;

create table if not exists test_receive_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  pi_uid text not null,
  amount_pi numeric(18,7) not null check (amount_pi > 0 and amount_pi <= 1),
  payment_id text unique,
  txid text,
  -- reserve: place prise | envoi: envoi en cours | envoye: sur la blockchain, à finaliser
  -- complete: terminé | echoue: échec sûr (rien envoyé) | a_verifier: résultat incertain, jamais renvoyé automatiquement
  status text not null default 'reserve' check (status in ('reserve','envoi','envoye','complete','echoue','a_verifier')),
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Un seul envoi à la fois
create unique index if not exists test_receive_one_in_progress
  on test_receive_claims ((true)) where status in ('reserve','envoi');
-- Un seul envoi par compte (les échecs sûrs libèrent la place)
create unique index if not exists test_receive_one_per_user
  on test_receive_claims (user_id) where status <> 'echoue';

-- Journal : uniquement l'étape et le code d'erreur, jamais de secret
create table if not exists test_receive_events (
  id bigint generated always as identity primary key,
  claim_id uuid references test_receive_claims(id) on delete set null,
  step text not null,
  error_code text,
  created_at timestamptz not null default now()
);

alter table test_receive_settings enable row level security;
alter table test_receive_claims enable row level security;
alter table test_receive_events enable row level security;

-- Réservation atomique : refuse si fermé, déjà reçu, complet ou un envoi est en cours.
create or replace function reserve_test_receive(p_user uuid, p_pi_uid text, p_amount numeric)
returns text language plpgsql set search_path = public as $$
declare s record; n int; v_id uuid;
begin
  select * into s from test_receive_settings where id = 1 for update;
  if not found or not s.open then return 'ferme'; end if;
  if exists (select 1 from test_receive_claims where user_id = p_user and status <> 'echoue') then return 'deja_recu'; end if;
  select count(*) into n from test_receive_claims where status <> 'echoue';
  if n >= s.max_slots then return 'complet'; end if;
  if exists (select 1 from test_receive_claims where status in ('reserve','envoi')) then return 'occupe'; end if;
  insert into test_receive_claims (user_id, pi_uid, amount_pi) values (p_user, p_pi_uid, least(p_amount, 1))
    returning id into v_id;
  return 'ok:' || v_id::text;
exception when unique_violation then
  return 'occupe';
end $$;

revoke execute on function reserve_test_receive(uuid, text, numeric) from public, anon, authenticated;
