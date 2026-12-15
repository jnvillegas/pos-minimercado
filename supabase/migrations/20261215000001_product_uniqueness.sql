-- ========================================================================
-- PRODUCT UNIQUENESS INDEXES (CASE-INSENSITIVE & TRIMMED)
-- Prevents duplicate active barcodes and product names within a business.
-- Wrapped in exception handlers so existing databases with legacy duplicates
-- complete migration safely while server validation blocks new duplicates.
-- ========================================================================

do $$
begin
  create unique index if not exists idx_products_barcode_active_ci_unique
    on public.products (business_id, lower(trim(barcode)))
    where is_active = true and barcode is not null and trim(barcode) <> '';
exception
  when unique_violation then
    raise notice 'Skipped idx_products_barcode_active_ci_unique due to existing duplicate barcodes';
end;
$$;

do $$
begin
  create unique index if not exists idx_products_name_active_ci_unique
    on public.products (business_id, lower(trim(name)))
    where is_active = true;
exception
  when unique_violation then
    raise notice 'Skipped idx_products_name_active_ci_unique due to existing duplicate product names';
end;
$$;

notify pgrst, 'reload schema';
