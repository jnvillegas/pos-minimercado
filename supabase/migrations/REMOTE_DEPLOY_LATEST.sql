-- ========================================================================
-- POS SAAS: MIGRACIÓN DEFINITIVA PARA SUPABASE CLOUD (SQL EDITOR)
-- Copiá todo este contenido y pegalo en Supabase Cloud -> SQL Editor -> Run
-- ========================================================================

-- 1. Tabla de perfiles de usuario
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  dni_cuil text not null default '',
  alias text not null default '',
  avatar_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant all on public.user_profiles to postgres, authenticated, service_role;
alter table public.user_profiles enable row level security;

drop policy if exists "Users can view and manage their own profile" on public.user_profiles;
create policy "Users can view and manage their own profile"
  on public.user_profiles for all
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Índice parcial para permitir reutilizar códigos de barras de productos borrados
drop index if exists idx_products_barcode_unique;
drop index if exists idx_products_barcode_active_unique;
create unique index if not exists idx_products_barcode_active_unique
  on public.products (business_id, barcode)
  where is_active = true and barcode is not null and barcode <> '';

-- 3. Tabla del Catálogo de Planes de Suscripción de la Plataforma
create table if not exists public.platform_subscription_plans (
  id text primary key check (id in ('basic', 'full', 'custom')),
  name text not null,
  subtitle text not null,
  price numeric(12, 2) not null default 0,
  period_label text not null default '/ mes por sucursal',
  badge text not null default 'Estándar',
  highlight boolean not null default false,
  features jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant all on public.platform_subscription_plans to postgres, authenticated, service_role;
grant select on public.platform_subscription_plans to anon;

alter table public.platform_subscription_plans enable row level security;

drop policy if exists "Anyone authenticated can view plans" on public.platform_subscription_plans;
create policy "Anyone authenticated can view plans"
  on public.platform_subscription_plans for select
  to authenticated
  using (true);

drop policy if exists "Platform admins can manage plans" on public.platform_subscription_plans;
create policy "Platform admins can manage plans"
  on public.platform_subscription_plans for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- 4. Carga inicial / Upsert de los 3 planes
insert into public.platform_subscription_plans (id, name, subtitle, price, period_label, badge, highlight, features)
values
  (
    'basic',
    'Plan Básico',
    'Para pequeños comercios familiares o de barrio',
    12000,
    '/ mes por sucursal',
    'Entrada',
    false,
    '[
      "Hasta 500 productos en catálogo",
      "1 Caja registradora activa",
      "Punto de venta táctil rápido",
      "Control de stock básico",
      "Ticket digital por WhatsApp"
    ]'::jsonb
  ),
  (
    'full',
    'Plan Full',
    'El estándar completo para minimercados y autoservicios activos',
    25000,
    '/ mes por sucursal',
    'Más Popular',
    true,
    '[
      "Catálogo y productos ilimitados",
      "Cajeros y encargados ilimitados",
      "Cierre de turnos ciego con arqueo de caja",
      "Reportes financieros y márgenes en tiempo real",
      "Importación / exportación masiva en Excel",
      "Soporte prioritario por WhatsApp"
    ]'::jsonb
  ),
  (
    'custom',
    'Plan Customizado',
    'Tarifa adaptada según volumen, sucursales y desarrollos especiales',
    0,
    'Precio a convenir',
    'A Medida',
    false,
    '[
      "Todo lo incluido en el Plan Full",
      "Desarrollos y funciones exclusivas a medida",
      "Múltiples sucursales y franquicias consolidadas",
      "Integración con balanzas y periféricos dedicados",
      "Auditoría de aperturas de caja personalizada",
      "Gerente de cuenta y soporte directo dedicado"
    ]'::jsonb
  )
on conflict (id) do update set
  name = excluded.name,
  subtitle = excluded.subtitle,
  period_label = excluded.period_label,
  badge = excluded.badge,
  highlight = excluded.highlight,
  features = excluded.features;

-- 5. Columnas de suscripción y facturación en comercios
alter table public.businesses
  add column if not exists subscription_plan text not null default 'basic',
  add column if not exists subscription_status text not null default 'active',
  add column if not exists subscription_price numeric(12, 2) not null default 0,
  add column if not exists subscription_renewal_at timestamptz,
  add column if not exists subscription_notes text default '',
  add column if not exists business_cuit text default '',
  add column if not exists billing_alias text default '';

-- 6. Políticas de acceso a comercios para Superadmin
drop policy if exists "Platform admins can view all businesses" on public.businesses;
create policy "Platform admins can view all businesses"
  on public.businesses for select
  to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins can update businesses" on public.businesses;
create policy "Platform admins can update businesses"
  on public.businesses for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- 7. Normalización de nombres viejos de planes
update public.businesses set subscription_plan = 'full' where subscription_plan = 'pro';
update public.businesses set subscription_plan = 'basic' where subscription_plan = 'free';
update public.businesses set subscription_plan = 'custom' where subscription_plan = 'enterprise';

-- 8. Actualización de función is_platform_admin con autorregistro y bypass
create or replace function public.is_platform_admin()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  _uid uuid := auth.uid();
  _is_admin boolean := false;
begin
  if current_user in ('postgres', 'service_role') then
    return true;
  end if;

  if _uid is null then
    return false;
  end if;

  select exists (
    select 1 from public.platform_admins
    where user_id = _uid
  ) into _is_admin;

  if _is_admin then
    return true;
  end if;

  if exists (
    select 1 from auth.users
    where id = _uid
      and lower(email) in (
        'dueño@minimercado.com',
        'jnvillegas86@gmail.com',
        'jnvillegas85@gmail.com'
      )
  ) then
    insert into public.platform_admins (user_id, role)
    values (_uid, 'superadmin')
    on conflict (user_id) do nothing;
    return true;
  end if;

  return false;
end;
$$;

grant execute on function public.is_platform_admin to postgres, authenticated, service_role;

-- 9. RPC para actualizar parámetros de planes (Security Definer)
create or replace function public.update_platform_plan(
  p_plan_id text,
  p_name text,
  p_subtitle text,
  p_price numeric,
  p_badge text,
  p_features jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acceso denegado: solo superadministradores pueden configurar planes';
  end if;

  update public.platform_subscription_plans
  set
    name = coalesce(p_name, name),
    subtitle = coalesce(p_subtitle, subtitle),
    price = coalesce(p_price, price),
    badge = coalesce(p_badge, badge),
    features = coalesce(p_features, features),
    updated_at = now()
  where id = p_plan_id;

  if not found then
    insert into public.platform_subscription_plans (id, name, subtitle, price, badge, features)
    values (p_plan_id, p_name, p_subtitle, p_price, p_badge, coalesce(p_features, '[]'::jsonb));
  end if;

  return jsonb_build_object('success', true, 'plan_id', p_plan_id);
end;
$$;

grant execute on function public.update_platform_plan to postgres, authenticated, service_role;

-- 10. RPC para asignar suscripción a un comercio (Security Definer)
create or replace function public.assign_business_subscription(
  p_business_id uuid,
  p_plan_id text,
  p_price numeric,
  p_notes text default '',
  p_status text default 'active'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  _final_price numeric := p_price;
begin
  if not public.is_platform_admin() then
    raise exception 'Acceso denegado: solo superadministradores pueden asignar suscripciones';
  end if;

  if p_plan_id <> 'custom' and (_final_price is null or _final_price <= 0) then
    select price into _final_price
    from public.platform_subscription_plans
    where id = p_plan_id;
  end if;

  update public.businesses
  set
    subscription_plan = p_plan_id,
    subscription_price = coalesce(_final_price, 0),
    subscription_notes = coalesce(p_notes, ''),
    subscription_status = coalesce(p_status, 'active'),
    updated_at = now()
  where id = p_business_id;

  if not found then
    raise exception 'Comercio no encontrado con id %', p_business_id;
  end if;

  return jsonb_build_object('success', true, 'business_id', p_business_id);
end;
$$;

grant execute on function public.assign_business_subscription to postgres, authenticated, service_role;

-- 11. Recargar caché de PostgREST
notify pgrst, 'reload schema';
-- Migration: 20261121000004_suppliers_module.sql
-- Description: Create suppliers table, add supplier_id to products, and configure RLS policies

-- 1. Create suppliers table
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  contact_name text not null default '',
  phone text not null default '',
  email text not null default '',
  cuit text not null default '',
  delivery_days text not null default '',
  payment_info text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_suppliers_business_active on public.suppliers(business_id, is_active);
create index if not exists idx_suppliers_business_name on public.suppliers(business_id, name);

-- Grants & RLS
grant all on public.suppliers to postgres, authenticated, service_role;
alter table public.suppliers enable row level security;

drop policy if exists "Staff can view suppliers for their business" on public.suppliers;
create policy "Staff can view suppliers for their business"
  on public.suppliers for select
  to authenticated
  using (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

drop policy if exists "Staff can manage suppliers for their business" on public.suppliers;
create policy "Staff can manage suppliers for their business"
  on public.suppliers for all
  to authenticated
  using (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  )
  with check (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

-- 2. Add supplier_id to products
alter table public.products
  add column if not exists supplier_id uuid references public.suppliers(id) on delete set null;

create index if not exists idx_products_business_supplier on public.products(business_id, supplier_id);

-- 3. Reload PostgREST schema cache
notify pgrst, 'reload schema';
-- Migration: 20261123000000_customers_and_credit.sql
-- Description: Customers directory, customer account movements (Fiado / Cuenta Corriente), and POS integration

-- 1. Create customers table
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text not null default '',
  email text not null default '',
  dni_cuil text not null default '',
  address text not null default '',
  current_debt numeric(12, 2) not null default 0.00,
  credit_limit numeric(12, 2) not null default 0.00,
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_business_active on public.customers(business_id, is_active);
create index if not exists idx_customers_business_name on public.customers(business_id, name);
create index if not exists idx_customers_business_debt on public.customers(business_id) where current_debt > 0;

-- Grants & RLS for customers
grant all on public.customers to postgres, authenticated, service_role;
alter table public.customers enable row level security;

drop policy if exists "Staff can view customers for their business" on public.customers;
create policy "Staff can view customers for their business"
  on public.customers for select
  to authenticated
  using (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

drop policy if exists "Staff can manage customers for their business" on public.customers;
create policy "Staff can manage customers for their business"
  on public.customers for all
  to authenticated
  using (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  )
  with check (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

-- 2. Create customer_account_movements table (Historial de Cuenta Corriente)
create table if not exists public.customer_account_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  shift_id uuid references public.cash_shifts(id) on delete set null,
  sale_id uuid references public.sales(id) on delete set null,
  type text not null check (type in ('charge', 'payment', 'adjustment')),
  amount numeric(12, 2) not null,
  balance_after numeric(12, 2) not null default 0.00,
  payment_method text check (payment_method is null or payment_method in ('cash', 'transfer', 'debit_card', 'other')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_cam_customer_created on public.customer_account_movements(customer_id, created_at desc);
create index if not exists idx_cam_business_created on public.customer_account_movements(business_id, created_at desc);

-- Grants & RLS for customer_account_movements
grant all on public.customer_account_movements to postgres, authenticated, service_role;
alter table public.customer_account_movements enable row level security;

drop policy if exists "Staff can view customer movements for their business" on public.customer_account_movements;
create policy "Staff can view customer movements for their business"
  on public.customer_account_movements for select
  to authenticated
  using (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

drop policy if exists "Staff can insert customer movements for their business" on public.customer_account_movements;
create policy "Staff can insert customer movements for their business"
  on public.customer_account_movements for insert
  to authenticated
  with check (
    business_id in (select public.get_user_business_ids())
    or public.is_platform_admin()
  );

-- 3. Modify sales table to link to customer and allow 'credit' (fiado) payment method
alter table public.sales
  add column if not exists customer_id uuid references public.customers(id) on delete set null;

create index if not exists idx_sales_customer_id on public.sales(customer_id);

-- Update sales payment_method check constraint to allow 'credit'
alter table public.sales drop constraint if exists sales_payment_method_check;
alter table public.sales add constraint sales_payment_method_check
  check (payment_method in ('cash', 'transfer', 'debit_card', 'credit_card', 'credit'));

-- 4. Delivery status for food & takeaway verticals ('pending' / 'delivered')
alter table public.sales
  add column if not exists delivery_status text not null default 'delivered'
  check (delivery_status in ('pending', 'delivered'));

create index if not exists idx_sales_delivery_status
  on public.sales (business_id, delivery_status, created_at desc);

-- 5. Overload and update create_sale RPC to support 'credit' payment method, customer linking, and atomic delivery_status
drop function if exists public.create_sale(uuid, jsonb, text, numeric, text, numeric);
drop function if exists public.create_sale(uuid, jsonb, text, numeric, text, numeric, uuid);

create or replace function public.create_sale(
  p_business_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_discount_amount numeric default 0.00,
  p_discount_type text default null,
  p_amount_tendered numeric default null,
  p_customer_id uuid default null,
  p_delivery_status text default 'delivered'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_shift_id uuid;
  v_subtotal numeric := 0.00;
  v_total numeric := 0.00;
  v_change_due numeric := 0.00;
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty numeric;
  v_price numeric;
  v_cost numeric;
  v_p_name text;
  v_barcode text;
  v_item_subtotal numeric;
  v_new_balance numeric := 0.00;
  v_delivery_status text := coalesce(nullif(trim(p_delivery_status), ''), 'delivered');
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'User is not a member of this business';
  end if;

  if v_delivery_status not in ('pending', 'delivered') then
    raise exception 'Invalid delivery status: %', v_delivery_status;
  end if;

  -- 1. Check or auto-provision active cash shift if not open
  select id into v_shift_id
  from public.cash_shifts
  where business_id = p_business_id and status = 'open'
  limit 1;

  if v_shift_id is null then
    insert into public.cash_shifts (business_id, opened_by, initial_cash, status)
    values (p_business_id, v_user_id, 0.00, 'open')
    returning id into v_shift_id;
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Sale must contain at least one item';
  end if;

  if p_payment_method not in ('cash', 'transfer', 'debit_card', 'credit_card', 'credit') then
    raise exception 'Invalid payment method: %', p_payment_method;
  end if;

  if p_payment_method = 'credit' and p_customer_id is null then
    raise exception 'Debe seleccionar un cliente para registrar una venta a crédito / fiado';
  end if;

  -- 2. Calculate subtotal
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'quantity')::numeric, 0);
    v_price := coalesce((v_item->>'unit_price')::numeric, 0);
    if v_qty <= 0 then
      raise exception 'Item quantity must be greater than zero';
    end if;
    v_subtotal := v_subtotal + round(v_qty * v_price, 2);
  end loop;

  v_total := greatest(0.00, v_subtotal - coalesce(p_discount_amount, 0.00));

  -- 3. Calculate change due for cash
  if p_payment_method = 'cash' then
    if p_amount_tendered is not null and p_amount_tendered < v_total then
      raise exception 'Amount tendered is less than total amount';
    end if;
    v_change_due := greatest(0.00, coalesce(p_amount_tendered, v_total) - v_total);
  end if;

  -- 4. Insert sales record with delivery_status atomically
  insert into public.sales (
    business_id, shift_id, user_id, customer_id, subtotal,
    discount_amount, discount_type, total_amount,
    payment_method, amount_tendered, change_due, status, delivery_status
  ) values (
    p_business_id, v_shift_id, v_user_id, p_customer_id, v_subtotal,
    coalesce(p_discount_amount, 0.00), p_discount_type, v_total,
    p_payment_method, p_amount_tendered, v_change_due, 'completed', v_delivery_status
  )
  returning id into v_sale_id;

  -- 5. Insert sale items and decrement stock
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'product_id', '')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    v_cost := coalesce((v_item->>'unit_cost')::numeric, 0.00);
    v_p_name := trim(coalesce(v_item->>'product_name', 'Artículo'));
    v_barcode := nullif(trim(coalesce(v_item->>'barcode', '')), '');
    v_item_subtotal := round(v_qty * v_price, 2);

    -- Decrement stock if product exists in catalog
    if v_product_id is not null then
      update public.products
      set stock = stock - v_qty,
          updated_at = now()
      where id = v_product_id and business_id = p_business_id;
    end if;

    insert into public.sale_items (
      sale_id, product_id, product_name, barcode,
      quantity, unit_cost, unit_price, subtotal
    ) values (
      v_sale_id, v_product_id, v_p_name, v_barcode,
      v_qty, v_cost, v_price, v_item_subtotal
    );
  end loop;

  -- 6. If credit / fiado, update customer balance and record account movement
  if p_payment_method = 'credit' and p_customer_id is not null then
    update public.customers
    set current_debt = current_debt + v_total,
        updated_at = now()
    where id = p_customer_id and business_id = p_business_id
    returning current_debt into v_new_balance;

    insert into public.customer_account_movements (
      business_id, customer_id, user_id, shift_id, sale_id,
      type, amount, balance_after, payment_method, notes
    ) values (
      p_business_id, p_customer_id, v_user_id, v_shift_id, v_sale_id,
      'charge', v_total, v_new_balance, null, 'Compra a cuenta corriente / Fiado'
    );
  end if;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'total_amount', v_total,
    'change_due', v_change_due,
    'status', 'completed',
    'customer_id', p_customer_id,
    'new_debt', v_new_balance,
    'delivery_status', v_delivery_status
  );
end;
$$;

grant execute on function public.create_sale(uuid, jsonb, text, numeric, text, numeric, uuid, text) to authenticated, service_role;

-- 6. Delete Business & Delete Own User Account RPCs
create or replace function public.delete_business_account(p_business_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_is_superadmin boolean := false;
  v_is_owner boolean := false;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if to_regclass('public.platform_admins') is not null then
    select exists (
      select 1 from public.platform_admins
      where user_id = v_user_id and role = 'superadmin'
    ) into v_is_superadmin;
  end if;

  select exists (
    select 1 from public.business_members
    where business_id = p_business_id and user_id = v_user_id and role = 'owner'
  ) into v_is_owner;

  if not v_is_superadmin and not v_is_owner then
    raise exception 'Only the business owner or a platform superadmin can delete this business';
  end if;

  if to_regclass('public.customer_account_movements') is not null then
    delete from public.customer_account_movements where business_id = p_business_id;
  end if;

  if to_regclass('public.sale_items') is not null and to_regclass('public.sales') is not null then
    delete from public.sale_items where sale_id in (
      select id from public.sales where business_id = p_business_id
    );
  end if;

  if to_regclass('public.sales') is not null then
    delete from public.sales where business_id = p_business_id;
  end if;

  if to_regclass('public.cash_shifts') is not null then
    delete from public.cash_shifts where business_id = p_business_id;
  end if;

  delete from public.businesses where id = p_business_id;
end;
$$;

grant execute on function public.delete_business_account(uuid) to authenticated, service_role;

create or replace function public.delete_own_user_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid;
  v_biz_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  for v_biz_id in
    select bm.business_id
    from public.business_members bm
    where bm.user_id = v_user_id
      and bm.role = 'owner'
      and not exists (
        select 1 from public.business_members other
        where other.business_id = bm.business_id
          and other.role = 'owner'
          and other.user_id <> v_user_id
      )
  loop
    if to_regclass('public.customer_account_movements') is not null then
      delete from public.customer_account_movements where business_id = v_biz_id;
    end if;

    if to_regclass('public.sale_items') is not null and to_regclass('public.sales') is not null then
      delete from public.sale_items where sale_id in (
        select id from public.sales where business_id = v_biz_id
      );
    end if;

    if to_regclass('public.sales') is not null then
      delete from public.sales where business_id = v_biz_id;
    end if;

    if to_regclass('public.cash_shifts') is not null then
      delete from public.cash_shifts where business_id = v_biz_id;
    end if;

    delete from public.businesses where id = v_biz_id;
  end loop;

  delete from public.business_members where user_id = v_user_id;

  if to_regclass('public.platform_admins') is not null then
    delete from public.platform_admins where user_id = v_user_id;
  end if;

  if to_regclass('public.user_profiles') is not null then
    delete from public.user_profiles where id = v_user_id;
  end if;

  delete from auth.users where id = v_user_id;
end;
$$;

grant execute on function public.delete_own_user_account() to authenticated, service_role;

-- 7. Weighted Products support ('unit' | 'kg') and 3-decimal stock/quantity precision
alter table public.products
  add column if not exists sale_unit text not null default 'unit'
  check (sale_unit in ('unit', 'kg'));

alter table public.products
  alter column stock type numeric(12, 3);

alter table public.products
  alter column min_stock type numeric(12, 3);

alter table public.sale_items
  alter column quantity type numeric(12, 3);

-- 8. Multi-Cash Registers (1 open register per user, N simultaneous per business)
alter table public.cash_shifts
  add column if not exists register_name text not null default 'Caja Principal';

drop index if exists public.uq_one_open_shift_per_business;

create unique index if not exists uq_one_open_shift_per_user_business
  on public.cash_shifts(business_id, opened_by)
  where status = 'open';

drop function if exists public.open_cash_shift(uuid, numeric);

create or replace function public.open_cash_shift(
  p_business_id uuid,
  p_initial_cash numeric default 0.00,
  p_register_name text default 'Caja Principal'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_shift public.cash_shifts;
  v_register_name text := coalesce(nullif(trim(p_register_name), ''), 'Caja Principal');
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'User is not a member of this business';
  end if;

  if p_initial_cash is null or p_initial_cash < 0 then
    raise exception 'Initial cash float cannot be negative';
  end if;

  -- Verify this user does not already have an open shift in this business
  if exists (
    select 1 from public.cash_shifts
    where business_id = p_business_id
      and opened_by = v_user_id
      and status = 'open'
  ) then
    raise exception 'Ya tenés una caja abierta en este comercio';
  end if;

  insert into public.cash_shifts (
    business_id, opened_by, initial_cash, status, register_name
  ) values (
    p_business_id, v_user_id, p_initial_cash, 'open', v_register_name
  )
  returning * into v_shift;

  return to_jsonb(v_shift);
end;
$$;

create or replace function public.create_sale(
  p_business_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_discount_amount numeric default 0.00,
  p_discount_type text default null,
  p_amount_tendered numeric default null,
  p_customer_id uuid default null,
  p_delivery_status text default 'delivered'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_shift_id uuid;
  v_subtotal numeric := 0.00;
  v_total numeric := 0.00;
  v_change_due numeric := 0.00;
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty numeric;
  v_price numeric;
  v_cost numeric;
  v_p_name text;
  v_barcode text;
  v_item_subtotal numeric;
  v_new_balance numeric := 0.00;
  v_delivery_status text := coalesce(nullif(trim(p_delivery_status), ''), 'delivered');
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'User is not a member of this business';
  end if;

  if v_delivery_status not in ('pending', 'delivered') then
    raise exception 'Invalid delivery status: %', v_delivery_status;
  end if;

  -- 1. Resolve active cash shift: prefer this user's open shift, then any open shift, else auto-provision
  select id into v_shift_id
  from public.cash_shifts
  where business_id = p_business_id
    and opened_by = v_user_id
    and status = 'open'
  limit 1;

  if v_shift_id is null then
    select id into v_shift_id
    from public.cash_shifts
    where business_id = p_business_id
      and status = 'open'
    limit 1;
  end if;

  if v_shift_id is null then
    insert into public.cash_shifts (business_id, opened_by, initial_cash, status, register_name)
    values (p_business_id, v_user_id, 0.00, 'open', 'Caja Principal')
    returning id into v_shift_id;
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Sale must contain at least one item';
  end if;

  if p_payment_method not in ('cash', 'transfer', 'debit_card', 'credit_card', 'credit') then
    raise exception 'Invalid payment method: %', p_payment_method;
  end if;

  if p_payment_method = 'credit' and p_customer_id is null then
    raise exception 'Debe seleccionar un cliente para registrar una venta a crédito / fiado';
  end if;

  -- 2. Calculate subtotal with 2-decimal currency rounding per line
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'quantity')::numeric, 0);
    v_price := coalesce((v_item->>'unit_price')::numeric, 0);
    if v_qty <= 0 then
      raise exception 'Item quantity must be greater than zero';
    end if;
    v_subtotal := v_subtotal + round(v_qty * v_price, 2);
  end loop;

  v_total := greatest(0.00, v_subtotal - coalesce(p_discount_amount, 0.00));

  -- 3. Calculate change due for cash
  if p_payment_method = 'cash' then
    if p_amount_tendered is not null and p_amount_tendered < v_total then
      raise exception 'Amount tendered is less than total amount';
    end if;
    v_change_due := greatest(0.00, coalesce(p_amount_tendered, v_total) - v_total);
  end if;

  -- 4. Insert sales record with delivery_status atomically
  insert into public.sales (
    business_id, shift_id, user_id, customer_id, subtotal,
    discount_amount, discount_type, total_amount,
    payment_method, amount_tendered, change_due, status, delivery_status
  ) values (
    p_business_id, v_shift_id, v_user_id, p_customer_id, v_subtotal,
    coalesce(p_discount_amount, 0.00), p_discount_type, v_total,
    p_payment_method, p_amount_tendered, v_change_due, 'completed', v_delivery_status
  )
  returning id into v_sale_id;

  -- 5. Insert sale items and decrement stock
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'product_id', '')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    v_cost := coalesce((v_item->>'unit_cost')::numeric, 0.00);
    v_p_name := trim(coalesce(v_item->>'product_name', 'Artículo'));
    v_barcode := nullif(trim(coalesce(v_item->>'barcode', '')), '');
    v_item_subtotal := round(v_qty * v_price, 2);

    if v_product_id is not null then
      update public.products
      set stock = stock - v_qty,
          updated_at = now()
      where id = v_product_id and business_id = p_business_id;
    end if;

    insert into public.sale_items (
      sale_id, product_id, product_name, barcode,
      quantity, unit_cost, unit_price, subtotal
    ) values (
      v_sale_id, v_product_id, v_p_name, v_barcode,
      v_qty, v_cost, v_price, v_item_subtotal
    );
  end loop;

  -- 6. If credit / fiado, update customer balance and record account movement
  if p_payment_method = 'credit' and p_customer_id is not null then
    update public.customers
    set current_debt = current_debt + v_total,
        updated_at = now()
    where id = p_customer_id and business_id = p_business_id
    returning current_debt into v_new_balance;

    insert into public.customer_account_movements (
      business_id, customer_id, user_id, shift_id, sale_id,
      type, amount, balance_after, payment_method, notes
    ) values (
      p_business_id, p_customer_id, v_user_id, v_shift_id, v_sale_id,
      'charge', v_total, v_new_balance, null, 'Compra a cuenta corriente / Fiado'
    );
  end if;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'total_amount', v_total,
    'change_due', v_change_due,
    'status', 'completed',
    'customer_id', p_customer_id,
    'new_debt', v_new_balance,
    'delivery_status', v_delivery_status
  );
end;
$$;

create or replace function public.close_cash_shift(
  p_shift_id uuid,
  p_actual_cash numeric,
  p_notes text default null
)
returns public.cash_shifts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_shift public.cash_shifts;
  v_can_close_others boolean := false;
  v_cash_sales numeric(12, 2) := 0.00;
  v_cash_incomes numeric(12, 2) := 0.00;
  v_cash_expenses numeric(12, 2) := 0.00;
  v_expected_cash numeric(12, 2) := 0.00;
  v_difference numeric(12, 2) := 0.00;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  -- Lock shift row for update
  select * into v_shift
  from public.cash_shifts
  where id = p_shift_id
  for update;

  if not found then
    raise exception 'Cash shift not found';
  end if;

  if v_shift.status <> 'open' then
    raise exception 'Cash shift is already closed';
  end if;

  if not public.is_business_member(v_shift.business_id) then
    raise exception 'Unauthorized to close this cash shift';
  end if;

  -- Enforce role check when closing another user's shift
  if v_shift.opened_by <> v_user_id then
    select exists (
      select 1 from public.business_members
      where business_id = v_shift.business_id
        and user_id = v_user_id
        and role in ('owner', 'manager', 'admin')
    ) into v_can_close_others;

    if not v_can_close_others and to_regclass('public.platform_admins') is not null then
      select exists (
        select 1 from public.platform_admins
        where user_id = v_user_id
      ) into v_can_close_others;
    end if;

    if not v_can_close_others then
      raise exception 'Solo podés cerrar tu propia caja abierta';
    end if;
  end if;

  if p_actual_cash < 0 then
    raise exception 'Actual cash cannot be negative';
  end if;

  -- Cash sales recorded during this shift
  select coalesce(sum(total_amount), 0.00)
  into v_cash_sales
  from public.sales
  where shift_id = p_shift_id and payment_method = 'cash';

  -- Cash movements recorded during this shift
  select coalesce(sum(amount), 0.00) into v_cash_incomes
  from public.cash_movements
  where shift_id = p_shift_id and type = 'income' and payment_method = 'cash';

  select coalesce(sum(amount), 0.00) into v_cash_expenses
  from public.cash_movements
  where shift_id = p_shift_id and type = 'expense' and payment_method = 'cash';

  -- Expected cash in drawer = initial float + cash sales + cash incomes - cash expenses
  v_expected_cash := v_shift.initial_cash + v_cash_sales + v_cash_incomes - v_cash_expenses;
  v_difference := p_actual_cash - v_expected_cash;

  -- Enforce mandatory note when difference is non-zero
  if v_difference <> 0.00 and trim(coalesce(p_notes, '')) = '' then
    raise exception 'A justification note is required when there is a cash difference (Difference: %)', v_difference;
  end if;

  update public.cash_shifts
  set status = 'closed',
      closed_by = v_user_id,
      closed_at = now(),
      actual_cash = p_actual_cash,
      expected_cash = v_expected_cash,
      difference = v_difference,
      notes = nullif(trim(p_notes), ''),
      updated_at = now()
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

grant execute on function public.open_cash_shift(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.close_cash_shift(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.create_sale(uuid, jsonb, text, numeric, text, numeric, uuid, text) to authenticated, service_role;

-- 9. Case-insensitive active product uniqueness indexes (safe if legacy duplicates exist)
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

-- 10. Inventory Stock Audit Trail (inventory_movements + adjust_product_stock)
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

create index if not exists idx_inventory_movements_business_created
  on public.inventory_movements(business_id, created_at desc);

create index if not exists idx_inventory_movements_product
  on public.inventory_movements(business_id, product_id, created_at desc);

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

-- 11. Accent-aware & punctuation-normalized product uniqueness indexes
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

-- 12. Optional wholesale and pack pricing columns on public.products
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

-- 13. Batch import wholesale pricing and pack label support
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

-- 14. Reload PostgREST schema cache
notify pgrst, 'reload schema';

-- Migration: 20261215000006_invite_public_lookup.sql
-- Description: Public security-definer RPC to look up team invitations by token without relaxing RLS on business_invitations.

create or replace function public.get_invitation_by_token(p_token text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_row record;
begin
  if trim(coalesce(p_token, '')) = '' then
    return null;
  end if;

  select
    bi.id,
    bi.business_id,
    b.name as business_name,
    b.industry as business_industry,
    bi.email,
    bi.role,
    bi.status,
    bi.expires_at
  into v_row
  from public.business_invitations bi
  join public.businesses b on b.id = bi.business_id
  where bi.token = trim(p_token)
    and bi.status = 'pending'
    and bi.expires_at > now();

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'business_id', v_row.business_id,
    'business_name', v_row.business_name,
    'business_industry', v_row.business_industry,
    'email', v_row.email,
    'role', v_row.role,
    'status', v_row.status,
    'expires_at', v_row.expires_at
  );
end;
$$;

grant execute on function public.get_invitation_by_token(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;

notify pgrst, 'reload schema';


-- Migration: 20261215000007_team_rbac_superadmin_manager.sql
-- Description: Full Team & Permissions RBAC for platform admins, business owners, and scoped cashier invitations for managers

-- 1. Update RLS policies on public.business_invitations
drop policy if exists "Owners can view and manage invitations for their business" on public.business_invitations;
drop policy if exists "Team admins and managers can view invitations" on public.business_invitations;
drop policy if exists "Team admins and managers can create invitations" on public.business_invitations;
drop policy if exists "Team admins and managers can update invitations" on public.business_invitations;
drop policy if exists "Team admins and managers can delete invitations" on public.business_invitations;

create policy "Team admins and managers can view invitations"
  on public.business_invitations for select
  to authenticated
  using (
    public.is_platform_admin()
    or (
      business_id in (select public.get_user_business_ids())
      and (
        public.get_business_role(business_id) = 'owner'
        or (
          public.get_business_role(business_id) = 'manager'
          and role = 'cashier'
        )
      )
    )
  );

create policy "Team admins and managers can create invitations"
  on public.business_invitations for insert
  to authenticated
  with check (
    role in ('manager', 'cashier')
    and (
      public.is_platform_admin()
      or (
        business_id in (select public.get_user_business_ids())
        and (
          public.get_business_role(business_id) = 'owner'
          or (
            public.get_business_role(business_id) = 'manager'
            and role = 'cashier'
          )
        )
      )
    )
  );

create policy "Team admins and managers can update invitations"
  on public.business_invitations for update
  to authenticated
  using (
    public.is_platform_admin()
    or (
      business_id in (select public.get_user_business_ids())
      and (
        public.get_business_role(business_id) = 'owner'
        or (
          public.get_business_role(business_id) = 'manager'
          and role = 'cashier'
        )
      )
    )
  )
  with check (
    role in ('manager', 'cashier')
    and (
      public.is_platform_admin()
      or (
        business_id in (select public.get_user_business_ids())
        and (
          public.get_business_role(business_id) = 'owner'
          or (
            public.get_business_role(business_id) = 'manager'
            and role = 'cashier'
          )
        )
      )
    )
  );

create policy "Team admins and managers can delete invitations"
  on public.business_invitations for delete
  to authenticated
  using (
    public.is_platform_admin()
    or (
      business_id in (select public.get_user_business_ids())
      and (
        public.get_business_role(business_id) = 'owner'
        or (
          public.get_business_role(business_id) = 'manager'
          and role = 'cashier'
        )
      )
    )
  );

-- 2. Update RLS policies on public.business_members for platform admin Support Mode & safe non-owner role/member management
drop policy if exists "Members can view membership within their businesses" on public.business_members;
create policy "Members can view membership within their businesses"
  on public.business_members for select
  to authenticated
  using (
    public.is_platform_admin()
    or business_id in (select public.get_user_business_ids())
  );

drop policy if exists "Owners can update member roles" on public.business_members;
create policy "Owners can update member roles"
  on public.business_members for update
  to authenticated
  using (
    (public.is_platform_admin() or public.get_business_role(business_id) = 'owner')
    and role <> 'owner'
  )
  with check (
    (public.is_platform_admin() or public.get_business_role(business_id) = 'owner')
    and role in ('manager', 'cashier')
  );

drop policy if exists "Owners can remove members or members can remove themselves" on public.business_members;
create policy "Owners can remove members or members can remove themselves"
  on public.business_members for delete
  to authenticated
  using (
    (
      (public.is_platform_admin() or public.get_business_role(business_id) = 'owner')
      and role <> 'owner'
    )
    or (user_id = auth.uid() and role <> 'owner')
  );

-- 3. Security Definer RPC: list business team members with real emails and names
create or replace function public.list_business_team_members(p_business_id uuid)
returns table (
  id uuid,
  user_id uuid,
  email text,
  full_name text,
  role text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Forbidden';
  end if;

  if not public.is_platform_admin()
     and coalesce(public.get_business_role(p_business_id), '') not in ('owner', 'manager') then
    raise exception 'Forbidden';
  end if;

  return query
  select
    bm.id,
    bm.user_id,
    u.email::text,
    nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), '') as full_name,
    bm.role,
    bm.created_at
  from public.business_members bm
  join auth.users u on u.id = bm.user_id
  where bm.business_id = p_business_id
  order by bm.created_at asc;
end;
$$;

grant execute on function public.list_business_team_members(uuid) to authenticated;

-- 4. Security Definer RPC: update a non-owner business member's role
create or replace function public.update_business_member_role(
  p_business_id uuid,
  p_member_id uuid,
  p_new_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_target record;
begin
  if v_caller_id is null then
    raise exception 'Forbidden';
  end if;

  if not public.is_platform_admin() and public.get_business_role(p_business_id) is distinct from 'owner' then
    raise exception 'Forbidden';
  end if;

  if p_new_role is null or p_new_role not in ('manager', 'cashier') then
    raise exception 'Invalid role: must be manager or cashier';
  end if;

  select id, business_id, user_id, role
  into v_target
  from public.business_members
  where id = p_member_id
    and business_id = p_business_id;

  if not found then
    raise exception 'Member not found';
  end if;

  if v_target.role = 'owner' then
    raise exception 'Cannot modify owner role';
  end if;

  if v_target.user_id = v_caller_id then
    raise exception 'Cannot modify your own role';
  end if;

  update public.business_members
  set role = p_new_role
  where id = p_member_id
    and business_id = p_business_id;

  return jsonb_build_object(
    'id', v_target.id,
    'business_id', v_target.business_id,
    'user_id', v_target.user_id,
    'role', p_new_role
  );
end;
$$;

grant execute on function public.update_business_member_role(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- Migration: 20261215000008_team_member_details.sql
-- Description: Add optional member detail fields (display_name, phone, notes), expose last_sign_in_at in list_business_team_members, and add update_business_member_details RPC

-- 1. Add nullable detail columns to public.business_members
alter table public.business_members
  add column if not exists display_name text,
  add column if not exists phone text,
  add column if not exists notes text;

alter table public.business_members
  drop constraint if exists chk_business_members_display_name_len;
alter table public.business_members
  add constraint chk_business_members_display_name_len
  check (display_name is null or char_length(trim(display_name)) <= 80);

alter table public.business_members
  drop constraint if exists chk_business_members_phone_len;
alter table public.business_members
  add constraint chk_business_members_phone_len
  check (phone is null or char_length(trim(phone)) <= 32);

alter table public.business_members
  drop constraint if exists chk_business_members_notes_len;
alter table public.business_members
  add constraint chk_business_members_notes_len
  check (notes is null or char_length(trim(notes)) <= 200);

-- 2. Recreate list_business_team_members with detail fields and last_sign_in_at
drop function if exists public.list_business_team_members(uuid);

create or replace function public.list_business_team_members(p_business_id uuid)
returns table (
  id uuid,
  user_id uuid,
  email text,
  full_name text,
  display_name text,
  phone text,
  notes text,
  role text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Forbidden';
  end if;

  if not public.is_platform_admin()
     and coalesce(public.get_business_role(p_business_id), '') not in ('owner', 'manager') then
    raise exception 'Forbidden';
  end if;

  return query
  select
    bm.id,
    bm.user_id,
    u.email::text,
    nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), '') as full_name,
    bm.display_name,
    bm.phone,
    bm.notes,
    bm.role,
    bm.created_at,
    u.last_sign_in_at
  from public.business_members bm
  left join auth.users u on u.id = bm.user_id
  where bm.business_id = p_business_id
  order by bm.created_at asc;
end;
$$;

grant execute on function public.list_business_team_members(uuid) to authenticated;

-- 3. Security Definer RPC: update a business member's local details (display_name, phone, notes)
create or replace function public.update_business_member_details(
  p_business_id uuid,
  p_member_id uuid,
  p_display_name text,
  p_phone text,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_caller_role text;
  v_target record;
  v_display_name text;
  v_phone text;
  v_notes text;
begin
  if v_caller_id is null then
    raise exception 'Forbidden';
  end if;

  v_is_admin := public.is_platform_admin();
  v_caller_role := public.get_business_role(p_business_id);

  if not v_is_admin and coalesce(v_caller_role, '') not in ('owner', 'manager') then
    raise exception 'Forbidden';
  end if;

  select id, business_id, user_id, role
  into v_target
  from public.business_members
  where id = p_member_id
    and business_id = p_business_id;

  if not found then
    raise exception 'Member not found';
  end if;

  if not v_is_admin and v_caller_role = 'manager' and v_target.role is distinct from 'cashier' then
    raise exception 'Forbidden';
  end if;

  v_display_name := nullif(trim(coalesce(p_display_name, '')), '');
  v_phone := nullif(trim(coalesce(p_phone, '')), '');
  v_notes := nullif(trim(coalesce(p_notes, '')), '');

  if v_display_name is not null and char_length(v_display_name) > 80 then
    raise exception 'Display name must be at most 80 characters';
  end if;

  if v_phone is not null and char_length(v_phone) > 32 then
    raise exception 'Phone must be at most 32 characters';
  end if;

  if v_notes is not null and char_length(v_notes) > 200 then
    raise exception 'Notes must be at most 200 characters';
  end if;

  update public.business_members
  set
    display_name = v_display_name,
    phone = v_phone,
    notes = v_notes
  where id = p_member_id
    and business_id = p_business_id;

  return jsonb_build_object(
    'id', v_target.id,
    'business_id', v_target.business_id,
    'user_id', v_target.user_id,
    'display_name', v_display_name,
    'phone', v_phone,
    'notes', v_notes
  );
end;
$$;

grant execute on function public.update_business_member_details(uuid, uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';

-- ========================================================================
-- 9. FIX BUSINESS INVITATIONS UNIQUE CONSTRAINT (PARTIAL INDEX FOR PENDING)
-- ========================================================================
alter table public.business_invitations
  drop constraint if exists uq_pending_invite;

create unique index if not exists uq_business_invitations_pending_email
  on public.business_invitations (business_id, lower(trim(email)))
  where status = 'pending';

notify pgrst, 'reload schema';
