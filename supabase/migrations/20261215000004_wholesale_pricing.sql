-- Migration: 20261215000004_wholesale_pricing.sql
-- Description: Add optional wholesale and pack pricing columns to public.products

alter table public.products
  add column if not exists wholesale_price numeric(12, 2),
  add column if not exists wholesale_min_qty numeric(12, 3),
  add column if not exists pack_label text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_wholesale_price_non_negative'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_wholesale_price_non_negative
      check (wholesale_price is null or wholesale_price >= 0);
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_wholesale_min_qty_positive'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_wholesale_min_qty_positive
      check (wholesale_min_qty is null or wholesale_min_qty > 0);
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_pack_label_max_length'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_pack_label_max_length
      check (pack_label is null or char_length(trim(pack_label)) <= 32);
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_wholesale_min_qty_requires_price_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_wholesale_min_qty_requires_price_check
      check (wholesale_min_qty is null or wholesale_price is not null);
  end if;
end;
$$;

notify pgrst, 'reload schema';
