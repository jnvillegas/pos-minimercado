-- ========================================================================
-- PRODUCT UNIQUENESS: ACCENT-AWARE & PUNCTUATION-NORMALIZED INDEXES
-- Normalizes accented vowels (while preserving 'ñ') for product names and
-- strips punctuation/leading zeroes for barcodes, matching application logic.
-- Wrapped in exception handlers so databases with legacy duplicates complete
-- migration safely while application validation blocks new duplicates.
-- ========================================================================

create or replace function public.normalize_product_name_key(p_value text)
returns text
language sql
immutable
set search_path = public
as $$
  select translate(
    lower(normalize(regexp_replace(trim(coalesce(p_value, '')), '\s+', ' ', 'g'), NFC)),
    'áàâäãéèêëíìîïóòôöõúùûü',
    'aaaaaeeeeiiiiooooouuuu'
  );
$$;

create or replace function public.normalize_barcode_key(p_value text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_clean text;
begin
  v_clean := lower(regexp_replace(trim(coalesce(p_value, '')), '[\s_.-]+', '', 'g'));
  if v_clean = '' then
    return '';
  end if;
  if v_clean ~ '^[0-9]+$' then
    return coalesce(nullif(ltrim(v_clean, '0'), ''), '0');
  end if;
  return v_clean;
end;
$$;

do $$
begin
  drop index if exists public.idx_products_barcode_active_ci_unique;
  create unique index idx_products_barcode_active_ci_unique
    on public.products (business_id, public.normalize_barcode_key(barcode))
    where is_active = true and public.normalize_barcode_key(barcode) <> '';
exception
  when unique_violation then
    raise notice 'Skipped idx_products_barcode_active_ci_unique due to existing duplicate normalized barcodes';
end;
$$;

do $$
begin
  drop index if exists public.idx_products_name_active_ci_unique;
  create unique index idx_products_name_active_ci_unique
    on public.products (business_id, public.normalize_product_name_key(name))
    where is_active = true and public.normalize_product_name_key(name) <> '';
exception
  when unique_violation then
    raise notice 'Skipped idx_products_name_active_ci_unique due to existing duplicate normalized product names';
end;
$$;

-- Keep batch_import_products aligned with normalized barcode and name matching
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
          stock = v_stock,
          min_stock = v_min_stock,
          updated_at = now()
      where id = v_existing_id;
      v_updated := v_updated + 1;
    else
      insert into public.products (
        business_id, category_id, barcode, name,
        cost_price, sale_price, stock, min_stock
      ) values (
        p_business_id, v_cat_id, v_barcode, v_name,
        v_cost, v_sale, v_stock, v_min_stock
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
