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
