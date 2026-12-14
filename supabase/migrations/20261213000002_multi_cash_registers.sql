-- ========================================================================
-- MULTI-CASH REGISTERS (1 OPEN REGISTER PER USER, N SIMULTANEOUS PER BUSINESS)
-- Adds register_name to cash_shifts, replaces business-wide unique open index
-- with per-user-per-business unique open index, updates open_cash_shift and
-- create_sale RPCs.
-- ========================================================================

-- 1. Add register_name column to cash_shifts
alter table public.cash_shifts
  add column if not exists register_name text not null default 'Caja Principal';

-- 2. Replace unique index: allow multiple open registers per business (1 per user)
drop index if exists public.uq_one_open_shift_per_business;

create unique index if not exists uq_one_open_shift_per_user_business
  on public.cash_shifts(business_id, opened_by)
  where status = 'open';

-- 3. Replace open_cash_shift RPC to support register_name and per-user uniqueness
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

-- 4. Update create_sale RPC to prefer the current user's open shift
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

-- 5. Update close_cash_shift RPC to prevent cashiers from closing another user's shift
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

-- 6. Grants & PostgREST schema reload
grant execute on function public.open_cash_shift(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.close_cash_shift(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.create_sale(uuid, jsonb, text, numeric, text, numeric, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
