-- ========================================================================
-- INVENTORY STOCK AUDIT TRAIL (inventory_movements + adjust_product_stock)
-- Tracks product creates, edits, manual stock adjustments, and deletes
-- (excluding POS sales). Read access restricted to owners, managers, and
-- platform admins.
-- ========================================================================

-- 1. Create inventory_movements table
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  user_id uuid not null references auth.users(id),
  actor_label text not null default '',
  movement_type text not null check (movement_type in ('created', 'edited', 'adjustment', 'deleted')),
  quantity_delta numeric(12, 3) not null default 0.000,
  stock_before numeric(12, 3) not null default 0.000,
  stock_after numeric(12, 3) not null default 0.000,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- 2. Indexes
create index if not exists idx_inventory_movements_business_created
  on public.inventory_movements(business_id, created_at desc);

create index if not exists idx_inventory_movements_product
  on public.inventory_movements(business_id, product_id, created_at desc);

-- 3. Grants & Row Level Security (Immutable Audit Log: SELECT & INSERT only)
grant all on public.inventory_movements to postgres, authenticated, service_role;

alter table public.inventory_movements enable row level security;

drop policy if exists "Owners, managers and platform admins can view inventory movements" on public.inventory_movements;
create policy "Owners, managers and platform admins can view inventory movements"
  on public.inventory_movements for select
  to authenticated
  using (
    exists (
      select 1
      from public.business_members bm
      where bm.business_id = inventory_movements.business_id
        and bm.user_id = auth.uid()
        and bm.role in ('owner', 'manager')
    )
    or public.is_platform_admin()
  );

drop policy if exists "Business members can insert inventory movements" on public.inventory_movements;
create policy "Business members can insert inventory movements"
  on public.inventory_movements for insert
  to authenticated
  with check (
    business_id in (select public.get_user_business_ids())
    and user_id = auth.uid()
  );

-- 4. Update Atomic Stock Adjustment RPC to record audit trail entries
create or replace function public.adjust_product_stock(
  p_product_id uuid,
  p_delta numeric,
  p_reason text default 'manual_adjustment'
)
returns public.products
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_product public.products;
  v_prev_stock numeric(12, 3);
  v_new_stock numeric(12, 3);
  v_user_id uuid;
  v_actor_label text;
  v_reason text;
begin
  select * into v_product
  from public.products
  where id = p_product_id;

  if not found then
    raise exception 'Product not found';
  end if;

  if not public.is_business_member(v_product.business_id) then
    raise exception 'Unauthorized to modify products for this business';
  end if;

  v_prev_stock := v_product.stock;
  v_new_stock := v_prev_stock + p_delta;

  if v_new_stock < 0 then
    raise exception 'Stock cannot be negative (current: %, adjustment: %)', v_prev_stock, p_delta;
  end if;

  v_user_id := auth.uid();
  v_actor_label := null;

  if to_regclass('public.user_profiles') is not null then
    execute 'select nullif(trim(full_name), '''') from public.user_profiles where id = $1'
      into v_actor_label
      using v_user_id;
  end if;

  if v_actor_label is null then
    select nullif(trim(u.email), '')
    into v_actor_label
    from auth.users u
    where u.id = v_user_id;
  end if;

  v_actor_label := coalesce(v_actor_label, 'Usuario');
  v_reason := coalesce(nullif(trim(p_reason), ''), 'manual_adjustment');

  update public.products
  set stock = v_new_stock,
      updated_at = now()
  where id = p_product_id
  returning * into v_product;

  insert into public.inventory_movements (
    business_id,
    product_id,
    product_name,
    user_id,
    actor_label,
    movement_type,
    quantity_delta,
    stock_before,
    stock_after,
    reason
  ) values (
    v_product.business_id,
    v_product.id,
    v_product.name,
    v_user_id,
    v_actor_label,
    'adjustment',
    p_delta,
    v_prev_stock,
    v_new_stock,
    v_reason
  );

  return v_product;
end;
$$;

grant execute on function public.adjust_product_stock(uuid, numeric, text) to authenticated, service_role;

notify pgrst, 'reload schema';
