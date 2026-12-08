-- HOME MARKET — module vivriers : modes de vente, conditionnements, historique des prix, poids variable.
-- Idempotent. RLS activé, sans policy (backend uniquement).

-- ===== Produits =====
alter table products drop constraint if exists products_unit_check;
alter table products add constraint products_unit_check check (unit in
  ('kg','g','litre','piece','botte','tas','sachet','filet','panier','sac','carton','caisse','lot'));

alter table products add column if not exists sale_mode text not null default 'kilogramme';
alter table products drop constraint if exists products_sale_mode_check;
alter table products add constraint products_sale_mode_check check (sale_mode in
  ('kilogramme','gramme','litre','piece','botte','tas','sachet','filet','panier','sac','carton','caisse','lot'));

alter table products add column if not exists pricing_mode text not null default 'fixe';
alter table products drop constraint if exists products_pricing_mode_check;
alter table products add constraint products_pricing_mode_check check (pricing_mode in ('fixe','poids_variable'));

alter table products add column if not exists reference_weight_g numeric(12,3);
alter table products drop constraint if exists products_ref_weight_check;
alter table products add constraint products_ref_weight_check check (reference_weight_g is null or reference_weight_g > 0);

alter table products add column if not exists available boolean not null default true;
alter table products add column if not exists price_valid_until timestamptz;
alter table products add column if not exists price_updated_at timestamptz not null default now();

-- ===== Conditionnements (250 g, 1 kg, petit tas, botte…) =====
create table if not exists product_packagings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  label text not null,
  base_qty numeric(12,3) not null check (base_qty > 0),      -- quantité de stock consommée, dans l'unité du produit
  reference_weight_g numeric(12,3) check (reference_weight_g is null or reference_weight_g > 0),
  price_pi numeric(18,7) check (price_pi is null or price_pi > 0), -- null = prix unitaire x base_qty (calcul automatique)
  image_url text,
  price_valid_until timestamptz,
  active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_packagings_product on product_packagings(product_id);

-- ===== Historique des prix =====
create table if not exists price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  packaging_id uuid references product_packagings(id) on delete cascade,
  price_pi numeric(18,7) not null,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  reason text,
  changed_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_price_history_product on price_history(product_id, created_at desc);

-- ===== Commandes : poids variable =====
alter table orders drop constraint if exists orders_status_check;
alter table orders add constraint orders_status_check check (status in
  ('demande_poids','montant_propose','en_attente_paiement','paiement_en_cours','payee','acceptee','en_preparation',
   'prete_retrait','en_livraison','livree','annulee','remboursement_en_cours','remboursee'));

alter table order_items add column if not exists packaging_id uuid references product_packagings(id) on delete set null;
alter table order_items add column if not exists packaging_label text;
alter table order_items add column if not exists reference_weight_g numeric(12,3);
alter table order_items add column if not exists stock_qty numeric(12,3);   -- stock réservé, dans l'unité du produit
alter table order_items add column if not exists weigh_status text not null default 'fixe';
alter table order_items drop constraint if exists order_items_weigh_status_check;
alter table order_items add constraint order_items_weigh_status_check check (weigh_status in ('fixe','a_peser','pese'));
alter table order_items add column if not exists requested_qty numeric(12,3);
alter table order_items add column if not exists weighed_qty numeric(12,3);
alter table order_items add column if not exists weighed_at timestamptz;

-- ===== RLS =====
alter table product_packagings enable row level security;
alter table price_history enable row level security;

-- ===== Stockage des photos (bucket public en lecture, écriture par le backend uniquement) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];
