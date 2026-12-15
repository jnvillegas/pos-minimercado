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
