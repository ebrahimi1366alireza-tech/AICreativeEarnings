-- Durable, fail-closed quota accounting for self-hosted browser Relay nodes.
-- This migration is code-only until explicitly applied to a non-production preview DB.
-- Relay credentials and browser session material must NEVER be stored here.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists public.browser_relay_nodes (
  node_id text primary key check (char_length(node_id) between 1 and 120),
  relay_url text not null check (relay_url ~ '^https://[^[:space:]]+$' and char_length(relay_url) <= 2048),
  enabled boolean not null default false,
  paid boolean not null default false check (paid = false),
  free_tier_verified boolean not null default false,
  provider_terms_verified boolean not null default false,
  browser_relay_permitted boolean not null default false,
  health_status text not null default 'unknown' check (health_status in ('healthy','unhealthy','unknown')),
  health_observed_at timestamptz,
  vcpu numeric(8,2) not null default 0 check (vcpu >= 0),
  memory_gib numeric(8,2) not null default 0 check (memory_gib >= 0),
  disk_gib numeric(8,2) not null default 0 check (disk_gib >= 0),
  persistent_storage_verified boolean not null default false,
  encrypted_session_restore_verified boolean not null default false,
  quota_period text not null default 'daily' check (quota_period in ('daily','weekly','monthly','rolling','lifetime')),
  quota_period_key text not null default '',
  quota_unit text not null default '',
  quota_limit numeric(20,4) not null default 0 check (quota_limit >= 0),
  quota_used numeric(20,4) not null default 0 check (quota_used >= 0),
  quota_observed_at timestamptz,
  quota_reset_at timestamptz,
  quota_reset_confirmed boolean not null default false,
  safety_margin_ratio numeric(5,4) not null default 0.10 check (safety_margin_ratio >= 0 and safety_margin_ratio < 0.5),
  priority integer not null default 100,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  check (quota_period = 'lifetime' or char_length(quota_period_key) > 0),
  check (quota_period = 'lifetime' or quota_reset_at is not null)
);

create table if not exists public.browser_relay_quota_reservations (
  id uuid primary key default gen_random_uuid(),
  node_id text not null references public.browser_relay_nodes(node_id) on delete restrict,
  reservation_key text not null unique check (char_length(reservation_key) between 1 and 200),
  quota_period_key text not null check (char_length(quota_period_key) between 1 and 160),
  units numeric(20,4) not null check (units > 0),
  status text not null default 'reserved' check (status in ('reserved','ambiguous','consumed','released')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  finished_at timestamptz
);

create index if not exists browser_relay_quota_reservations_active
  on public.browser_relay_quota_reservations(node_id, quota_period_key, status, finished_at);

alter table public.browser_relay_nodes enable row level security;
alter table public.browser_relay_quota_reservations enable row level security;
revoke all on table public.browser_relay_nodes from public, anon, authenticated;
revoke all on table public.browser_relay_quota_reservations from public, anon, authenticated;
grant select, insert, update on table public.browser_relay_nodes to service_role;
grant select, insert, update on table public.browser_relay_quota_reservations to service_role;

create or replace function private.reserve_browser_relay_quota(
  p_node_id text,
  p_reservation_key text,
  p_units numeric,
  p_quota_period_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_node public.browser_relay_nodes%rowtype;
  v_existing public.browser_relay_quota_reservations%rowtype;
  v_reserved numeric(20,4);
  v_margin numeric(20,4);
  v_remaining numeric(20,4);
  v_id uuid;
begin
  if p_node_id is null or pg_catalog.char_length(p_node_id) not between 1 and 120
     or p_reservation_key is null or pg_catalog.char_length(p_reservation_key) not between 1 and 200
     or p_units is null or p_units <= 0 or p_units > 1000000
     or p_quota_period_key is null or pg_catalog.char_length(p_quota_period_key) not between 1 and 160 then
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'invalid_reservation');
  end if;

  -- Serialize the idempotency key across different node-row locks too.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_reservation_key, 0));

  -- Stable idempotency key: retries return the original reservation and cannot
  -- reserve twice; reusing a key for different work is rejected.
  select * into v_existing
  from public.browser_relay_quota_reservations
  where reservation_key = p_reservation_key;

  if found then
    if v_existing.node_id = p_node_id
       and v_existing.units = p_units
       and v_existing.quota_period_key = p_quota_period_key
       and v_existing.status <> 'released' then
      return pg_catalog.jsonb_build_object(
        'reserved', true, 'status', 'already_reserved',
        'reservationId', v_existing.id, 'nodeId', v_existing.node_id,
        'units', v_existing.units, 'reservationStatus', v_existing.status
      );
    end if;
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'reservation_key_conflict');
  end if;

  -- Serialize competing workers on the same node before reading usage.
  select * into v_node
  from public.browser_relay_nodes
  where node_id = p_node_id
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'node_unavailable');
  end if;

  if v_node.enabled is not true or v_node.paid is not false
     or v_node.free_tier_verified is not true
     or v_node.provider_terms_verified is not true
     or v_node.browser_relay_permitted is not true
     or v_node.health_status <> 'healthy'
     or v_node.health_observed_at is null
     or v_node.health_observed_at > pg_catalog.now() + interval '1 minute'
     or v_node.health_observed_at < pg_catalog.now() - interval '5 minutes'
     or v_node.vcpu < 2 or v_node.memory_gib < 8 or v_node.disk_gib < 15
     or v_node.persistent_storage_verified is not true
     or v_node.encrypted_session_restore_verified is not true then
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'node_unavailable');
  end if;

  if v_node.quota_period_key <> p_quota_period_key
     or v_node.quota_unit = ''
     or v_node.quota_limit <= 0
     or v_node.quota_observed_at is null
     or v_node.quota_observed_at > pg_catalog.now() + interval '1 minute'
     or v_node.quota_observed_at < pg_catalog.now() - interval '15 minutes' then
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'quota_snapshot_stale_or_mismatched');
  end if;

  if v_node.quota_period <> 'lifetime'
     and v_node.quota_reset_at <= pg_catalog.now()
     and (v_node.quota_reset_confirmed is not true or v_node.quota_observed_at < v_node.quota_reset_at) then
    return pg_catalog.jsonb_build_object('reserved', false, 'status', 'quota_reset_unconfirmed');
  end if;

  select coalesce(pg_catalog.sum(r.units), 0)
    into v_reserved
  from public.browser_relay_quota_reservations r
  where r.node_id = p_node_id
    and r.quota_period_key = p_quota_period_key
    and (
      r.status in ('reserved','ambiguous')
      or (r.status = 'consumed' and r.finished_at > v_node.quota_observed_at)
    );

  v_margin := pg_catalog.ceil(v_node.quota_limit * v_node.safety_margin_ratio);
  v_remaining := pg_catalog.greatest(0, v_node.quota_limit - v_node.quota_used - v_reserved - v_margin);

  if v_remaining < p_units then
    return pg_catalog.jsonb_build_object(
      'reserved', false, 'status', 'quota_exhausted',
      'remaining', v_remaining, 'requestedUnits', p_units
    );
  end if;

  insert into public.browser_relay_quota_reservations(
    node_id, reservation_key, quota_period_key, units, status
  ) values (
    p_node_id, p_reservation_key, p_quota_period_key, p_units, 'reserved'
  ) returning id into v_id;

  return pg_catalog.jsonb_build_object(
    'reserved', true, 'status', 'reserved',
    'reservationId', v_id, 'nodeId', p_node_id,
    'units', p_units, 'remainingAfterReservation', v_remaining - p_units
  );
end;
$$;

create or replace function private.finish_browser_relay_quota_reservation(
  p_reservation_id uuid,
  p_outcome text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.browser_relay_quota_reservations%rowtype;
begin
  if p_reservation_id is null or p_outcome is null or p_outcome not in ('consumed','ambiguous','released') then
    return pg_catalog.jsonb_build_object('updated', false, 'status', 'invalid_outcome');
  end if;

  select * into v_row
  from public.browser_relay_quota_reservations
  where id = p_reservation_id
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('updated', false, 'status', 'reservation_not_found');
  end if;

  if v_row.status = p_outcome then
    return pg_catalog.jsonb_build_object('updated', true, 'status', 'already_updated', 'reservationId', v_row.id);
  end if;

  if v_row.status not in ('reserved','ambiguous') then
    return pg_catalog.jsonb_build_object('updated', false, 'status', 'reservation_already_final');
  end if;

  -- Ambiguous execution remains quota-consuming and must never be auto-released.
  update public.browser_relay_quota_reservations
  set status = p_outcome,
      finished_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = p_reservation_id;

  return pg_catalog.jsonb_build_object('updated', true, 'status', p_outcome, 'reservationId', p_reservation_id);
end;
$$;

revoke all on function private.reserve_browser_relay_quota(text,text,numeric,text) from public, anon, authenticated;
revoke all on function private.finish_browser_relay_quota_reservation(uuid,text) from public, anon, authenticated;
grant execute on function private.reserve_browser_relay_quota(text,text,numeric,text) to service_role;
grant execute on function private.finish_browser_relay_quota_reservation(uuid,text) to service_role;

comment on schema private is 'Internal application state; not exposed through Supabase Data API.';
comment on table public.browser_relay_nodes is 'Service-role-only server-managed provider permission, health, resource, and quota snapshots. Contains no secrets.';
comment on table public.browser_relay_quota_reservations is 'Service-role-only durable idempotent browser Relay quota reservations. Ambiguous execution remains charged until reconciled.';
comment on function private.reserve_browser_relay_quota(text,text,numeric,text) is 'Atomic service-role-only quota reservation. Must succeed before browser task dispatch.';
comment on function private.finish_browser_relay_quota_reservation(uuid,text) is 'Service-role-only reservation finalization; ambiguous tasks remain reserved.';

-- Narrow public RPC wrappers are required because PostgREST only exposes
-- configured API schemas. They are executable by service_role only and use
-- invoker privileges; the private schema itself stays outside the API surface.
create or replace function public.reserve_browser_relay_quota(
  p_node_id text,
  p_reservation_key text,
  p_units numeric,
  p_quota_period_key text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $
  select private.reserve_browser_relay_quota(
    p_node_id, p_reservation_key, p_units, p_quota_period_key
  );
$;

create or replace function public.finish_browser_relay_quota_reservation(
  p_reservation_id uuid,
  p_outcome text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $
  select private.finish_browser_relay_quota_reservation(
    p_reservation_id, p_outcome
  );
$;

revoke all on function private.reserve_browser_relay_quota(text,text,numeric,text) from public, anon, authenticated;
revoke all on function private.finish_browser_relay_quota_reservation(uuid,text) from public, anon, authenticated;
grant execute on function private.reserve_browser_relay_quota(text,text,numeric,text) to service_role;
grant execute on function private.finish_browser_relay_quota_reservation(uuid,text) to service_role;

revoke all on function public.reserve_browser_relay_quota(text,text,numeric,text) from public, anon, authenticated;
revoke all on function public.finish_browser_relay_quota_reservation(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_browser_relay_quota(text,text,numeric,text) to service_role;
grant execute on function public.finish_browser_relay_quota_reservation(uuid,text) to service_role;

comment on function public.reserve_browser_relay_quota(text,text,numeric,text) is 'Service-role-only PostgREST entry point for atomic browser Relay quota reservation.';
comment on function public.finish_browser_relay_quota_reservation(uuid,text) is 'Service-role-only PostgREST entry point for browser Relay quota finalization.';

commit;
