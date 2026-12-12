-- Migration: 20261212000001_create_sale_delivery_status.sql
-- Description: Make create_sale accept p_delivery_status atomically so POS checkout executes in a single RPC

-- 1. Ensure delivery_status column and index exist on public.sales
alter table public.sales
  add column if not exists delivery_status text not null default 'delivered'
  check (delivery_status in ('pending', 'delivered'));

create index if not exists idx_sales_delivery_status
  on public.sales (business_id, delivery_status, created_at desc);

-- 2. Replace 7-parameter create_sale with 8-parameter atomic version including p_delivery_status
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
    v_subtotal := v_subtotal + (v_qty * v_price);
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
    v_item_subtotal := v_qty * v_price;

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

-- 3. Reload PostgREST schema cache
notify pgrst, 'reload schema';
