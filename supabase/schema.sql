-- HOME MARKET — schéma Supabase (PostgreSQL)
-- RLS activé sur toutes les tables, AUCUNE policy : seul le backend (clé service) y accède.

create extension if not exists pgcrypto;

-- ============ UTILISATEURS ============
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  pi_uid text unique not null,
  username text not null,
  role text not null default 'client' check (role in ('client','vendeur','admin','livreur','gestionnaire')),
  phone text,
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  shop_name text not null,
  description text,
  city text,
  status text not null default 'en_attente' check (status in ('en_attente','valide','suspendu')),
  commission_rate numeric(5,2) not null default 5.00,
  created_at timestamptz not null default now()
);

-- ============ CATALOGUE ============
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references categories(id) on delete set null,
  name text not null,
  slug text unique not null,
  icon text,
  position int not null default 0,
  active boolean not null default true
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references sellers(id) on delete set null,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  price_pi numeric(18,7) not null check (price_pi > 0),
  unit text not null default 'kg' check (unit in ('kg','g','litre','sac','carton','caisse','piece','lot')),
  min_qty numeric(12,3) not null default 1,
  step_qty numeric(12,3) not null default 1,
  origin text,
  is_wholesale boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  url text not null,
  position int not null default 0
);

create table if not exists inventory (
  product_id uuid primary key references products(id) on delete cascade,
  stock numeric(12,3) not null default 0 check (stock >= 0),
  updated_at timestamptz not null default now()
);

-- ============ PANIER ============
create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references users(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table if not exists cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity numeric(12,3) not null check (quantity > 0),
  unique (cart_id, product_id)
);

-- ============ ADRESSES ============
create table if not exists addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  label text,
  city text,
  neighborhood text,
  details text,
  phone text,
  created_at timestamptz not null default now()
);

-- ============ COMMANDES ============
create sequence if not exists order_number_seq start 1001;

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  number text unique not null default ('HM-' || nextval('order_number_seq')),
  user_id uuid not null references users(id),
  status text not null default 'en_attente_paiement' check (status in
    ('en_attente_paiement','paiement_en_cours','payee','acceptee','en_preparation','prete_retrait',
     'en_livraison','livree','annulee','remboursement_en_cours','remboursee')),
  delivery_mode text not null default 'livraison' check (delivery_mode in ('livraison','retrait')),
  address_snapshot jsonb,
  subtotal_pi numeric(18,7) not null,
  delivery_fee_pi numeric(18,7) not null default 0,
  total_pi numeric(18,7) not null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  seller_id uuid references sellers(id) on delete set null,
  name text not null,
  unit text not null,
  unit_price_pi numeric(18,7) not null,
  quantity numeric(12,3) not null,
  line_total_pi numeric(18,7) not null
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  pi_payment_id text unique not null,
  amount_pi numeric(18,7) not null,
  txid text,
  status text not null default 'cree' check (status in ('cree','approuve','complete','annule','echoue')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references orders(id) on delete cascade,
  driver_id uuid references users(id),
  status text not null default 'a_assigner',
  updated_at timestamptz not null default now()
);

create table if not exists commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  seller_id uuid references sellers(id),
  gross_pi numeric(18,7) not null,
  commission_pi numeric(18,7) not null,
  seller_net_pi numeric(18,7) not null,
  payout_status text not null default 'a_reverser' check (payout_status in ('a_reverser','reverse','annule')),
  created_at timestamptz not null default now()
);

-- ============ SOCIAL / MARKETING ============
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

create table if not exists favorites (
  user_id uuid not null references users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  primary key (user_id, product_id)
);

create table if not exists promotions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  title text,
  discount_percent numeric(5,2) not null check (discount_percent > 0 and discount_percent < 100),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, read, created_at desc);

-- ============ INDEX ============
create index if not exists idx_products_category on products(category_id) where active;
create index if not exists idx_products_seller on products(seller_id);
create index if not exists idx_orders_user on orders(user_id, created_at desc);
create index if not exists idx_order_items_order on order_items(order_id);
create index if not exists idx_order_items_seller on order_items(seller_id);

-- ============ RLS : activé, sans policy (backend uniquement) ============
do $$
declare t text;
begin
  for t in select unnest(array['users','sellers','categories','products','product_images','inventory',
    'carts','cart_items','addresses','orders','order_items','payments','deliveries','commissions',
    'reviews','favorites','promotions','notifications'])
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ============ RÉSERVATION DE STOCK ATOMIQUE ============
create or replace function reserve_stock(p_product uuid, p_qty numeric)
returns boolean language plpgsql set search_path = public as $$
begin
  update inventory set stock = stock - p_qty, updated_at = now()
  where product_id = p_product and stock >= p_qty;
  return found;
end $$;

create or replace function release_stock(p_product uuid, p_qty numeric)
returns void language plpgsql set search_path = public as $$
begin
  update inventory set stock = stock + p_qty, updated_at = now() where product_id = p_product;
end $$;

revoke execute on function reserve_stock(uuid, numeric) from public, anon, authenticated;
revoke execute on function release_stock(uuid, numeric) from public, anon, authenticated;

-- ============ CATÉGORIES INITIALES ============
insert into categories (name, slug, icon, position) values
 ('Légumes et condiments','legumes','🥬',1),
 ('Fruits','fruits','🍍',2),
 ('Céréales et grains','cereales','🌾',3),
 ('Tubercules et féculents','tubercules','🍠',4),
 ('Légumineuses et oléagineux','legumineuses','🫘',5),
 ('Huiles et matières grasses','huiles','🛢️',6),
 ('Épices et assaisonnements','epices','🌶️',7),
 ('Protéines et produits animaux','proteines','🐟',8),
 ('Produits alimentaires transformés','transformes','🥫',9),
 ('Produits locaux et dérivés','locaux','🏺',10),
 ('Boissons et consommation','boissons','🥤',11),
 ('Ravitaillement en gros','ravitaillement','📦',12)
on conflict (slug) do nothing;
