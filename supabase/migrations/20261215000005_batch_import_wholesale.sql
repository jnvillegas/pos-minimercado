-- ========================================================================
-- BATCH IMPORT PRODUCTS: WHOLESALE PRICING & PACK LABEL SUPPORT
-- Extends batch_import_products(p_business_id, p_rows) to persist optional
-- wholesale_price, wholesale_min_qty, and pack_label columns on both
-- INSERT and UPDATE while preserving existing wholesale data on UPDATE
-- when a spreadsheet omits those columns.
-- ========================================================================

create or replace function public.batch_import_products(
  p_business_id uuid,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_cat_name text;
  v_cat_id uuid;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_cat_created integer := 0;
  v_barcode text;
  v_barcode_key text;
  v_name text;
  v_name_key text;
  v_cost numeric;
  v_sale numeric;
  v_wholesale_price numeric;
  v_wholesale_min_qty numeric;
  v_pack_label text;
  v_stock numeric;
  v_min_stock numeric;
  v_existing_id uuid;
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'Unauthorized to import products';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    v_name := regexp_replace(trim(coalesce(v_row->>'name', '')), '\s+', ' ', 'g');
    v_name_key := public.normalize_product_name_key(v_name);
    if v_name = '' or v_name_key = '' then
      continue;
    end if;

    v_cat_name := trim(coalesce(v_row->>'category', ''));
    v_cat_id := null;

    -- Resolve or insert category
    if v_cat_name <> '' then
      select id into v_cat_id
      from public.categories
      where business_id = p_business_id and lower(name) = lower(v_cat_name)
      limit 1;

      if v_cat_id is null then
        insert into public.categories (business_id, name)
        values (p_business_id, v_cat_name)
        on conflict (business_id, name) do update set name = excluded.name
        returning id into v_cat_id;
        v_cat_created := v_cat_created + 1;
      end if;
    end if;

    v_barcode := nullif(trim(coalesce(v_row->>'barcode', '')), '');
    v_barcode_key := public.normalize_barcode_key(v_barcode);
    v_cost := greatest(0, coalesce((v_row->>'cost_price')::numeric, 0.00));
    v_sale := greatest(0, coalesce((v_row->>'sale_price')::numeric, 0.00));
    v_stock := greatest(0, coalesce((v_row->>'stock')::numeric, 0.00));
    v_min_stock := greatest(0, coalesce((v_row->>'min_stock')::numeric, 5.00));

    -- Parse optional wholesale pricing fields
    v_wholesale_price := case
      when nullif(trim(coalesce(v_row->>'wholesale_price', '')), '') is not null
        then greatest(0, (v_row->>'wholesale_price')::numeric)
      else null
    end;

    v_wholesale_min_qty := case
      when nullif(trim(coalesce(v_row->>'wholesale_min_qty', '')), '') is not null
        then (v_row->>'wholesale_min_qty')::numeric
      else null
    end;

    if v_wholesale_min_qty is not null and v_wholesale_min_qty <= 0 then
      raise exception 'Wholesale minimum quantity must be greater than zero for product "%"', v_name;
    end if;

    if v_wholesale_min_qty is not null and v_wholesale_price is null then
      raise exception 'Wholesale minimum quantity requires a wholesale price for product "%"', v_name;
    end if;

    v_pack_label := nullif(left(trim(coalesce(v_row->>'pack_label', '')), 32), '');

    -- Match active product by normalized barcode or accent-normalized name
    v_existing_id := null;
    if v_barcode_key <> '' then
      select id into v_existing_id
      from public.products
      where business_id = p_business_id
        and is_active = true
        and public.normalize_barcode_key(barcode) = v_barcode_key
      limit 1;
    end if;

    if v_existing_id is null then
      select id into v_existing_id
      from public.products
      where business_id = p_business_id
        and is_active = true
        and public.normalize_product_name_key(name) = v_name_key
      limit 1;
    end if;

    if v_existing_id is not null then
      update public.products
      set category_id = coalesce(v_cat_id, category_id),
          barcode = coalesce(v_barcode, barcode),
          name = v_name,
          cost_price = v_cost,
          sale_price = v_sale,
          wholesale_price = coalesce(v_wholesale_price, wholesale_price),
          wholesale_min_qty = coalesce(v_wholesale_min_qty, wholesale_min_qty),
          pack_label = coalesce(v_pack_label, pack_label),
          stock = v_stock,
          min_stock = v_min_stock,
          updated_at = now()
      where id = v_existing_id;
      v_updated := v_updated + 1;
    else
      insert into public.products (
        business_id, category_id, barcode, name,
        cost_price, sale_price,
        wholesale_price, wholesale_min_qty, pack_label,
        stock, min_stock
      ) values (
        p_business_id, v_cat_id, v_barcode, v_name,
        v_cost, v_sale,
        v_wholesale_price, v_wholesale_min_qty, v_pack_label,
        v_stock, v_min_stock
      );
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'inserted', v_inserted,
    'updated', v_updated,
    'categories_created', v_cat_created
  );
end;
$$;

notify pgrst, 'reload schema';
