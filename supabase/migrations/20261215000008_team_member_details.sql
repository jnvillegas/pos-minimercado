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
