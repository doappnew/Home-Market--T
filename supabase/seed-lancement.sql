-- Catalogue de lancement (TESTNET) : prix fictif de 0,1 π par unité, modifiable ensuite par l'administrateur.
-- Produits sans vendeur (seller_id null) = produits de la plateforme, gérés par l'administrateur.
do $$
declare
  rec record; pid uuid; k record; pos int;
begin
  for rec in
    select * from (values
      ('Tomates fraîches','legumes','kg','kilogramme','tomate','[["250 g",0.25,250],["500 g",0.5,500],["1 kg",1,1000]]'),
      ('Oignons','legumes','kg','kilogramme','oignon-jaune','[["250 g",0.25,250],["500 g",0.5,500],["1 kg",1,1000]]'),
      ('Gombo','legumes','kg','kilogramme','gombo-panier','[["250 g",0.25,250],["500 g",0.5,500],["1 kg",1,1000]]'),
      ('Piment','epices','kg','kilogramme','piment-rouge','[["50 g",0.05,50],["100 g",0.1,100],["250 g",0.25,250]]'),
      ('Ail','legumes','kg','kilogramme','ail','[["50 g",0.05,50],["100 g",0.1,100],["250 g",0.25,250]]'),
      ('Gari','cereales','kg','kilogramme',null,'[["500 g",0.5,500],["1 kg",1,1000],["5 kg",5,5000]]'),
      ('Haricots','legumineuses','kg','kilogramme','haricots-sacs-gros-plan','[["500 g",0.5,500],["1 kg",1,1000],["5 kg",5,5000]]'),
      ('Huile','huiles','litre','litre',null,'[["250 ml",0.25,null],["500 ml",0.5,null],["1 litre",1,null]]'),
      ('Feuilles','legumes','botte','botte','legumes-feuilles-marche','[["Petite botte",1,null],["Grande botte",2,null]]'),
      ('Poisson fumé','proteines','kg','kilogramme','poisson-fume-empile','[["100 g",0.1,100],["250 g",0.25,250],["500 g",0.5,500]]')
    ) as t(name, cat, unit, mode, img, packs)
  loop
    if exists (select 1 from products where name = rec.name and seller_id is null) then continue; end if;
    insert into products (seller_id, category_id, name, price_pi, unit, sale_mode, pricing_mode, min_qty, step_qty, available, active)
    values (null, (select id from categories where slug = rec.cat), rec.name, 0.1, rec.unit, rec.mode, 'fixe', 1, 1, true, true)
    returning id into pid;
    insert into inventory (product_id, stock) values (pid, 100);
    if rec.img is not null then insert into product_images (product_id, url) values (pid, '/bibliotheque/' || rec.img || '.jpg'); end if;
    insert into price_history (product_id, price_pi, reason) values (pid, 0.1, 'prix initial (test)');
    pos := 0;
    for k in select * from jsonb_array_elements(rec.packs::jsonb) as e(v) loop
      insert into product_packagings (product_id, label, base_qty, reference_weight_g, position)
      values (pid, k.v->>0, (k.v->>1)::numeric, nullif(k.v->>2, 'null')::numeric, pos);
      pos := pos + 1;
    end loop;
  end loop;
end $$;
