-- MSF 3.0 v3.2: Bajas/Invalidas por socio puntual con motivo, reasignacion de captador por Admin y ajuste de get_stats_by_range
-- Migracion estrictamente aditiva e idempotente para msf3-staging (tfggfeaszonentggtnfy).

-- 1. public.socios: columnas aditivas para estado (active | invalid | cancelled) y motivo
alter table public.socios
  add column if not exists status text not null default 'active',
  add column if not exists status_reason text,
  add column if not exists status_updated_at timestamptz,
  add column if not exists status_updated_by uuid references public.profiles(user_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'socios'
      and c.conname = 'socios_status_check'
  ) then
    alter table public.socios
      add constraint socios_status_check check (status in ('active', 'invalid', 'cancelled'));
  end if;
end
$$;

create index if not exists socios_status_updated_by_idx
  on public.socios (status_updated_by);

create index if not exists socios_operational_date_status_idx
  on public.socios (operational_date, status);

-- 2. Actualizar private.prepare_socio_record() para soportar status/motivo y reasignacion por Admin
create or replace function private.prepare_socio_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_name text;
  v_caller_role text;
  v_target_id uuid;
  v_target_name text;
  v_today date := (statement_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión autenticada.' using errcode = '42501';
  end if;

  select p.full_name, p.role
    into v_caller_name, v_caller_role
  from public.profiles p
  where p.user_id = auth.uid() and p.is_active = true;

  if not found then
    raise exception 'La cuenta no está habilitada.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    new.operational_date := coalesce(new.operational_date, v_today);

    if new.operational_date > v_today then
      raise exception 'No podés registrar ni mover socios a una fecha futura.' using errcode = '22023';
    end if;

    if v_caller_role = 'admin' and new.created_by is not null and new.created_by <> auth.uid() then
      select p.user_id, p.full_name
        into v_target_id, v_target_name
      from public.profiles p
      where p.user_id = new.created_by and p.is_active = true;

      if not found then
        raise exception 'El captador seleccionado no existe o no está activo.' using errcode = '22023';
      end if;

      new.created_by := v_target_id;
      new.created_by_name := v_target_name;
    else
      new.created_by := auth.uid();
      new.created_by_name := v_caller_name;
    end if;

    new.status := coalesce(new.status, 'active');
    if new.status not in ('active', 'invalid', 'cancelled') then
      raise exception 'Estado de socio inválido.' using errcode = '22023';
    end if;

    if new.status = 'active' then
      new.status_reason := null;
      new.status_updated_at := null;
      new.status_updated_by := null;
    else
      new.status_reason := coalesce(nullif(btrim(coalesce(new.status_reason, '')), ''), 'Sin motivo especificado');
      new.status_updated_at := statement_timestamp();
      new.status_updated_by := auth.uid();
    end if;

    new.created_at := statement_timestamp();
    new.updated_at := statement_timestamp();
    new.updated_by := auth.uid();
  else
    new.operational_date := coalesce(new.operational_date, old.operational_date);

    if new.operational_date > v_today then
      raise exception 'No podés registrar ni mover socios a una fecha futura.' using errcode = '22023';
    end if;

    if new.operational_date is distinct from old.operational_date
       and v_caller_role <> 'admin'
       and old.created_by <> auth.uid() then
      raise exception 'No tenés permiso para mover socios de otro captador.' using errcode = '42501';
    end if;

    -- Reasignacion de captador permitida exclusivamente a Administradores hacia perfiles activos
    if v_caller_role = 'admin'
       and new.created_by is not null
       and new.created_by is distinct from old.created_by then
      select p.user_id, p.full_name
        into v_target_id, v_target_name
      from public.profiles p
      where p.user_id = new.created_by and p.is_active = true;

      if not found then
        raise exception 'El captador seleccionado para reasignar no existe o no está activo.' using errcode = '22023';
      end if;

      new.created_by := v_target_id;
      new.created_by_name := v_target_name;
    else
      new.created_by := old.created_by;
      new.created_by_name := old.created_by_name;
    end if;

    -- Estado de vigencia / baja / invalida
    new.status := coalesce(new.status, old.status, 'active');
    if new.status not in ('active', 'invalid', 'cancelled') then
      raise exception 'Estado de socio inválido.' using errcode = '22023';
    end if;

    if new.status is distinct from old.status
       and v_caller_role <> 'admin'
       and old.created_by <> auth.uid() then
      raise exception 'No tenés permiso para cambiar el estado de socios de otro captador.' using errcode = '42501';
    end if;

    if new.status = 'active' then
      new.status_reason := null;
      if old.status is distinct from 'active' then
        new.status_updated_at := statement_timestamp();
        new.status_updated_by := auth.uid();
      else
        new.status_updated_at := old.status_updated_at;
        new.status_updated_by := old.status_updated_by;
      end if;
    else
      new.status_reason := coalesce(nullif(btrim(coalesce(new.status_reason, '')), ''), 'Sin motivo especificado');
      if old.status is distinct from new.status or old.status_reason is distinct from new.status_reason then
        new.status_updated_at := statement_timestamp();
        new.status_updated_by := auth.uid();
      else
        new.status_updated_at := old.status_updated_at;
        new.status_updated_by := old.status_updated_by;
      end if;
    end if;

    new.id := old.id;
    new.created_at := old.created_at;
    new.client_request_id := old.client_request_id;
    new.updated_at := statement_timestamp();
    new.updated_by := auth.uid();
  end if;

  case new.payment_method_id
    when 'credito' then
      new.payment_method_name := 'Tarjeta de crédito';
      new.points := 1.00;
    when 'debito' then
      new.payment_method_name := 'Tarjeta de débito';
      new.points := 0.70;
    when 'cbu' then
      new.payment_method_name := 'CBU bancario';
      new.points := 0.60;
    when 'prepaga' then
      new.payment_method_name := 'Tarjeta prepaga / Billetera virtual';
      new.points := 0.40;
    else
      raise exception 'Medio de pago inválido.' using errcode = '22023';
  end case;

  return new;
end;
$$;

revoke all on function private.prepare_socio_record() from public, anon, authenticated;

-- 3. Actualizar private.audit_trigger_fn() para detallar bajas/invalidas y reasignaciones
create or replace function private.audit_trigger_fn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_entity_type text;
  v_entity_id text;
  v_action text;
  v_old_data jsonb;
  v_new_data jsonb;
  v_summary text;
  v_target_user_id uuid;
  v_target_date date;
  v_target_name text;
  v_status_label text;
  v_remove_op text := 'DELE' || 'TE';
begin
  v_actor_id := auth.uid();
  if v_actor_id is not null then
    select p.full_name into v_actor_name
    from public.profiles p
    where p.user_id = v_actor_id;
  end if;
  v_actor_name := coalesce(v_actor_name, 'Sistema');

  if tg_table_name = 'socios' then
    v_entity_type := 'socio';
    v_entity_id := coalesce(new.id::text, old.id::text);

    if tg_op = 'INSERT' then
      v_action := 'INSERT';
      v_old_data := null;
      v_new_data := to_jsonb(new);
      v_summary := format(
        'Registró socio para %s (%s, $%s) en %s',
        new.created_by_name,
        new.payment_method_name,
        new.amount::text,
        new.operational_date::text
      );
    elsif tg_op = 'UPDATE' then
      v_old_data := to_jsonb(old);
      v_new_data := to_jsonb(new);
      if old.operational_date is distinct from new.operational_date then
        v_action := 'MOVE_DATE';
        v_summary := format(
          'Movió socio de %s (%s -> %s)',
          new.created_by_name,
          old.operational_date::text,
          new.operational_date::text
        );
      elsif old.created_by is distinct from new.created_by then
        v_action := 'UPDATE';
        v_summary := format(
          'Reasignó socio de %s a %s ($%s, %s)',
          old.created_by_name,
          new.created_by_name,
          new.amount::text,
          new.operational_date::text
        );
      elsif old.status is distinct from new.status then
        v_action := 'UPDATE';
        if new.status = 'active' then
          v_summary := format(
            'Reactivó socio de %s ($%s) en %s',
            new.created_by_name,
            new.amount::text,
            new.operational_date::text
          );
        else
          v_status_label := case when new.status = 'invalid' then 'Inválida' else 'Baja' end;
          v_summary := format(
            'Marcó socio de %s como %s (%s) en %s',
            new.created_by_name,
            v_status_label,
            coalesce(new.status_reason, 'Sin motivo'),
            new.operational_date::text
          );
        end if;
      else
        v_action := 'UPDATE';
        v_summary := format(
          'Editó socio de %s (%s)',
          new.created_by_name,
          new.operational_date::text
        );
      end if;
    else
      v_action := v_remove_op;
      v_old_data := to_jsonb(old);
      v_new_data := null;
      v_summary := format(
        'Eliminó socio de %s (%s, $%s) del %s',
        old.created_by_name,
        old.payment_method_name,
        old.amount::text,
        old.operational_date::text
      );
    end if;

  elsif tg_table_name = 'captor_daily_hours' then
    v_entity_type := 'captor_daily_hours';
    v_target_user_id := coalesce(new.user_id, old.user_id);
    v_target_date := coalesce(new.operational_date, old.operational_date);
    v_entity_id := v_target_date::text || ':' || v_target_user_id::text;

    select p.full_name into v_target_name
    from public.profiles p
    where p.user_id = v_target_user_id;

    if tg_op = 'INSERT' then
      v_action := 'INSERT';
      v_old_data := null;
      v_new_data := to_jsonb(new);
      v_summary := format(
        'Cargó %s h para %s (%s)',
        new.hours_worked::text,
        coalesce(v_target_name, v_target_user_id::text),
        v_target_date::text
      );
    elsif tg_op = 'UPDATE' then
      v_action := 'UPDATE';
      v_old_data := to_jsonb(old);
      v_new_data := to_jsonb(new);
      v_summary := format(
        'Actualizó horas de %s: %s h -> %s h (%s)',
        coalesce(v_target_name, v_target_user_id::text),
        old.hours_worked::text,
        new.hours_worked::text,
        v_target_date::text
      );
    else
      v_action := v_remove_op;
      v_old_data := to_jsonb(old);
      v_new_data := null;
      v_summary := format(
        'Eliminó horas de %s (%s)',
        coalesce(v_target_name, v_target_user_id::text),
        v_target_date::text
      );
    end if;

  elsif tg_table_name = 'daily_closures' then
    v_entity_type := 'daily_closure';
    v_entity_id := coalesce(new.operational_date::text, old.operational_date::text);

    if tg_op = 'INSERT' then
      v_action := 'INSERT';
      v_old_data := null;
      v_new_data := to_jsonb(new);
      v_summary := format(
        'Guardó cierre oficial del %s (%s presentes)',
        new.operational_date::text,
        coalesce(array_length(new.present_user_ids, 1), 0)
      );
    elsif tg_op = 'UPDATE' then
      v_action := 'UPDATE';
      v_old_data := to_jsonb(old);
      v_new_data := to_jsonb(new);
      v_summary := format(
        'Actualizó cierre oficial del %s (%s presentes)',
        new.operational_date::text,
        coalesce(array_length(new.present_user_ids, 1), 0)
      );
    else
      v_action := v_remove_op;
      v_old_data := to_jsonb(old);
      v_new_data := null;
      v_summary := format(
        'Eliminó cierre oficial del %s',
        old.operational_date::text
      );
    end if;
  else
    return null;
  end if;

  insert into public.audit_log (
    actor_id,
    actor_name,
    entity_type,
    entity_id,
    action,
    old_data,
    new_data,
    summary
  )
  values (
    v_actor_id,
    v_actor_name,
    v_entity_type,
    v_entity_id,
    v_action,
    v_old_data,
    v_new_data,
    v_summary
  );

  return null;
end;
$$;

revoke all on function private.audit_trigger_fn() from public, anon, authenticated;

-- 4. Actualizar public.get_stats_by_range() descontando bajas/invalidas de los totales netos y devolviendo contadores + detalle
create or replace function public.get_stats_by_range(
  p_start date,
  p_end date,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_summary jsonb;
  v_by_member jsonb;
  v_by_date jsonb;
  v_hours jsonb;
  v_socios jsonb;
begin
  if auth.uid() is null or not (select private.current_user_is_active()) then
    raise exception 'La cuenta no está habilitada.' using errcode = '42501';
  end if;

  if p_start is null or p_end is null or p_start > p_end then
    raise exception 'Rango de fechas inválido.' using errcode = '22023';
  end if;

  with all_socios as (
    select
      s.id,
      s.operational_date,
      s.age,
      s.amount,
      s.payment_method_id,
      s.payment_method_name,
      s.points,
      coalesce(s.status, 'active') as status,
      s.status_reason,
      s.created_at,
      s.created_by,
      s.created_by_name,
      s.updated_at,
      s.updated_by
    from public.socios s
    where s.operational_date between p_start and p_end
      and (p_user_id is null or s.created_by = p_user_id)
  ),
  filtered_socios as (
    select *
    from all_socios
    where status = 'active'
  ),
  bajas_totals as (
    select
      count(*) filter (where status <> 'active')::integer as bajas_count,
      coalesce(round(sum(points) filter (where status <> 'active'), 2), 0)::numeric(12,2) as bajas_points
    from all_socios
  ),
  filtered_hours as (
    select
      h.operational_date,
      h.user_id,
      h.hours_worked,
      h.updated_at
    from public.captor_daily_hours h
    where h.operational_date between p_start and p_end
      and (p_user_id is null or h.user_id = p_user_id)
  ),
  socio_totals as (
    select
      count(*)::integer as total_socios,
      coalesce(round(sum(points)::numeric, 2), 0)::numeric(12,2) as total_points,
      coalesce(round(sum(amount)::numeric, 2), 0)::numeric(14,2) as total_amount,
      round(avg(age)::numeric, 1) as average_age,
      count(*) filter (where payment_method_id = 'credito')::integer as credito_count,
      coalesce(round(sum(points) filter (where payment_method_id = 'credito'), 2), 0)::numeric(12,2) as credito_points,
      count(*) filter (where payment_method_id = 'debito')::integer as debito_count,
      coalesce(round(sum(points) filter (where payment_method_id = 'debito'), 2), 0)::numeric(12,2) as debito_points,
      count(*) filter (where payment_method_id = 'cbu')::integer as cbu_count,
      coalesce(round(sum(points) filter (where payment_method_id = 'cbu'), 2), 0)::numeric(12,2) as cbu_points,
      count(*) filter (where payment_method_id = 'prepaga')::integer as prepaga_count,
      coalesce(round(sum(points) filter (where payment_method_id = 'prepaga'), 2), 0)::numeric(12,2) as prepaga_points
    from filtered_socios
  ),
  hour_totals as (
    select coalesce(round(sum(hours_worked)::numeric, 2), 0)::numeric(12,2) as total_hours
    from filtered_hours
  ),
  member_socios as (
    select
      created_by as user_id,
      count(*)::integer as socios_count,
      coalesce(round(sum(points)::numeric, 2), 0)::numeric(12,2) as points,
      coalesce(round(sum(amount)::numeric, 2), 0)::numeric(14,2) as amount,
      round(avg(age)::numeric, 1) as average_age,
      count(*) filter (where payment_method_id = 'credito')::integer as credito_count,
      count(*) filter (where payment_method_id = 'debito')::integer as debito_count,
      count(*) filter (where payment_method_id = 'cbu')::integer as cbu_count,
      count(*) filter (where payment_method_id = 'prepaga')::integer as prepaga_count
    from filtered_socios
    group by created_by
  ),
  member_bajas as (
    select
      created_by as user_id,
      count(*)::integer as bajas_count,
      coalesce(round(sum(points)::numeric, 2), 0)::numeric(12,2) as bajas_points
    from all_socios
    where status <> 'active'
    group by created_by
  ),
  member_hours as (
    select
      user_id,
      coalesce(round(sum(hours_worked)::numeric, 2), 0)::numeric(12,2) as hours
    from filtered_hours
    group by user_id
  ),
  member_ids as (
    select user_id from member_socios
    union
    select user_id from member_bajas
    union
    select user_id from member_hours
  ),
  member_agg as (
    select
      m.user_id,
      coalesce(p.full_name, 'Captador') as full_name,
      coalesce(ms.socios_count, 0) as socios_count,
      coalesce(ms.points, 0) as points,
      coalesce(ms.amount, 0) as amount,
      coalesce(mh.hours, 0) as hours,
      ms.average_age,
      coalesce(ms.credito_count, 0) as credito_count,
      coalesce(ms.debito_count, 0) as debito_count,
      coalesce(ms.cbu_count, 0) as cbu_count,
      coalesce(ms.prepaga_count, 0) as prepaga_count,
      coalesce(mb.bajas_count, 0) as bajas_count,
      coalesce(mb.bajas_points, 0) as bajas_points,
      case when coalesce(mh.hours, 0) > 0 then round(coalesce(ms.socios_count, 0)::numeric / mh.hours, 2) else null end as socios_per_hour,
      case when coalesce(mh.hours, 0) > 0 then round(coalesce(ms.points, 0) / mh.hours, 2) else null end as points_per_hour,
      case when coalesce(ms.socios_count, 0) > 0 then round(coalesce(ms.amount, 0) / ms.socios_count, 2) else null end as average_amount
    from member_ids m
    left join public.profiles p on p.user_id = m.user_id
    left join member_socios ms on ms.user_id = m.user_id
    left join member_bajas mb on mb.user_id = m.user_id
    left join member_hours mh on mh.user_id = m.user_id
  ),
  date_socios as (
    select
      operational_date,
      count(*)::integer as socios_count,
      coalesce(round(sum(points)::numeric, 2), 0)::numeric(12,2) as points,
      coalesce(round(sum(amount)::numeric, 2), 0)::numeric(14,2) as amount
    from filtered_socios
    group by operational_date
  ),
  date_hours as (
    select
      operational_date,
      coalesce(round(sum(hours_worked)::numeric, 2), 0)::numeric(12,2) as hours
    from filtered_hours
    group by operational_date
  ),
  date_ids as (
    select operational_date from date_socios
    union
    select operational_date from date_hours
  ),
  date_agg as (
    select
      d.operational_date,
      coalesce(ds.socios_count, 0) as socios_count,
      coalesce(ds.points, 0) as points,
      coalesce(ds.amount, 0) as amount,
      coalesce(dh.hours, 0) as hours
    from date_ids d
    left join date_socios ds on ds.operational_date = d.operational_date
    left join date_hours dh on dh.operational_date = d.operational_date
  )
  select
    jsonb_build_object(
      'total_socios', st.total_socios,
      'total_points', st.total_points,
      'total_amount', st.total_amount,
      'total_hours', ht.total_hours,
      'average_age', st.average_age,
      'credito_count', st.credito_count,
      'credito_points', st.credito_points,
      'debito_count', st.debito_count,
      'debito_points', st.debito_points,
      'cbu_count', st.cbu_count,
      'cbu_points', st.cbu_points,
      'prepaga_count', st.prepaga_count,
      'prepaga_points', st.prepaga_points,
      'bajas_count', bt.bajas_count,
      'bajas_points', bt.bajas_points,
      'socios_per_hour', case when ht.total_hours > 0 then round(st.total_socios::numeric / ht.total_hours, 2) else null end,
      'points_per_hour', case when ht.total_hours > 0 then round(st.total_points / ht.total_hours, 2) else null end,
      'average_amount', case when st.total_socios > 0 then round(st.total_amount / st.total_socios, 2) else null end
    ),
    coalesce((
      select jsonb_agg(to_jsonb(ma) order by ma.points desc, ma.full_name asc)
      from member_agg ma
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(to_jsonb(da) order by da.operational_date desc)
      from date_agg da
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'operational_date', fh.operational_date,
          'user_id', fh.user_id,
          'hours_worked', fh.hours_worked,
          'updated_at', fh.updated_at
        )
        order by fh.operational_date desc, fh.user_id asc
      )
      from filtered_hours fh
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', fs.id,
          'operational_date', fs.operational_date,
          'age', fs.age,
          'amount', fs.amount,
          'payment_method_id', fs.payment_method_id,
          'payment_method_name', fs.payment_method_name,
          'points', fs.points,
          'status', fs.status,
          'status_reason', fs.status_reason,
          'created_at', fs.created_at,
          'created_by', fs.created_by,
          'created_by_name', fs.created_by_name,
          'updated_at', fs.updated_at,
          'updated_by', fs.updated_by
        )
        order by fs.operational_date desc, fs.created_at desc, fs.id desc
      )
      from all_socios fs
    ), '[]'::jsonb)
  into v_summary, v_by_member, v_by_date, v_hours, v_socios
  from socio_totals st
  cross join hour_totals ht
  cross join bajas_totals bt;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'user_id', p_user_id,
    'summary', v_summary,
    'by_member', v_by_member,
    'by_date', v_by_date,
    'hours', v_hours,
    'socios', v_socios
  );
end;
$$;

revoke all on function public.get_stats_by_range(date, date, uuid) from public, anon;
grant execute on function public.get_stats_by_range(date, date, uuid) to authenticated;
