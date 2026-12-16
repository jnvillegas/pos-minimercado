-- ========================================================================
-- FIX BUSINESS INVITATIONS UNIQUE CONSTRAINT
-- Replace uq_pending_invite (business_id, email, status) with a partial
-- unique index scoped strictly to status = 'pending' so accepting or
-- revoking a re-invited user's invitation never collides with past
-- 'accepted' or 'revoked' history rows.
-- ========================================================================

alter table public.business_invitations
  drop constraint if exists uq_pending_invite;

create unique index if not exists uq_business_invitations_pending_email
  on public.business_invitations (business_id, lower(trim(email)))
  where status = 'pending';

notify pgrst, 'reload schema';
