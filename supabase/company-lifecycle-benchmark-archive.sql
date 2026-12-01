-- Mapa360: encerramento de empresa com preservação estatística anonimizada
-- Esta rotina guarda somente médias por módulo/dimensão e categorias amplas.
-- Nenhum nome, e-mail, ID de empresa/avaliação/usuário, texto livre ou resposta individual é preservado.

create table if not exists private.m360_benchmark_archive (
  id uuid primary key default gen_random_uuid(),
  archived_at timestamptz not null default now(),
  completed_year integer not null,
  sector_group text,
  size_band text,
  macro_region text,
  instrument_version text,
  dimension_scores jsonb not null default '{}'::jsonb,
  module_scores jsonb not null default '{}'::jsonb,
  constraint m360_benchmark_archive_dimension_scores_object check (jsonb_typeof(dimension_scores)='object'),
  constraint m360_benchmark_archive_module_scores_object check (jsonb_typeof(module_scores)='object')
);
alter table private.m360_benchmark_archive enable row level security;
revoke all on private.m360_benchmark_archive from public,anon,authenticated,service_role;

create or replace function public.archive_m360_company_as_owner(p_company_id uuid,p_actor_user_id uuid)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private,auth,pg_temp
as $function$
declare v_archived integer:=0; v_result jsonb;
begin
  if p_company_id is null or p_actor_user_id is null then raise exception 'invalid_request' using errcode='22023'; end if;
  if not exists(select 1 from private.m360_platform_roles where user_id=p_actor_user_id and role='platform_admin' and is_active=true and is_platform_owner=true) then
    raise exception 'platform_owner_required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company_id::text,1));
  perform 1 from public.m360_companies where id=p_company_id for update;
  if not found then raise exception 'company_not_found' using errcode='P0002'; end if;

  with completed as (
    select a.id,a.company_id,a.shared_payload,coalesce(a.completed_at,a.updated_at) finished_at,
      extract(year from coalesce(a.completed_at,a.updated_at))::integer completed_year,
      case a.shared_payload->'context'->>'sector'
        when 'Indústria' then 'Indústria' when 'Comércio / Distribuição' then 'Comércio / Distribuição'
        when 'Serviços' then 'Serviços' when 'Construção' then 'Construção'
        when 'Agronegócio' then 'Agronegócio' when 'Logística' then 'Logística'
        when 'Saúde' then 'Saúde' when 'Outro' then 'Outro' else null end sector_group,
      case a.shared_payload->'context'->>'size'
        when 'MEI' then 'MEI' when 'Microempresa' then 'Microempresa'
        when 'Pequena empresa' then 'Pequena empresa' when 'Média empresa' then 'Média empresa'
        when 'Grande empresa' then 'Grande empresa' else null end size_band,
      case upper(coalesce(a.shared_payload->'context'->>'state',''))
        when 'AC' then 'Norte' when 'AP' then 'Norte' when 'AM' then 'Norte' when 'PA' then 'Norte' when 'RO' then 'Norte' when 'RR' then 'Norte' when 'TO' then 'Norte'
        when 'AL' then 'Nordeste' when 'BA' then 'Nordeste' when 'CE' then 'Nordeste' when 'MA' then 'Nordeste' when 'PB' then 'Nordeste' when 'PE' then 'Nordeste' when 'PI' then 'Nordeste' when 'RN' then 'Nordeste' when 'SE' then 'Nordeste'
        when 'DF' then 'Centro-Oeste' when 'GO' then 'Centro-Oeste' when 'MT' then 'Centro-Oeste' when 'MS' then 'Centro-Oeste'
        when 'ES' then 'Sudeste' when 'MG' then 'Sudeste' when 'RJ' then 'Sudeste' when 'SP' then 'Sudeste'
        when 'PR' then 'Sul' when 'RS' then 'Sul' when 'SC' then 'Sul' else null end macro_region,
      left(coalesce(a.shared_payload->>'instrumentVersion',''),40) instrument_version
    from public.m360_assessments a where a.company_id=p_company_id and a.status='completed'
  ),
  answer_values as (
    select c.id assessment_id,c.company_id,c.completed_year,c.sector_group,c.size_band,c.macro_region,c.instrument_version,
      m.module_id,q.key question_id,
      case when (q.value->>'level') in ('1','2','3','4','5') then (q.value->>'level')::numeric end declared_level,
      case when q.value->>'evStatus'='verificada' and coalesce(q.value->>'validatedLevel',q.value->>'level') in ('1','2','3','4','5') then coalesce(q.value->>'validatedLevel',q.value->>'level')::numeric end validated_level
    from completed c join public.m360_assessment_modules m on m.assessment_id=c.id and m.status='completed'
    cross join lateral jsonb_each(m.answers) q
  ),
  assessment_module as (
    select assessment_id,company_id,completed_year,sector_group,size_band,macro_region,instrument_version,module_id,
      avg(declared_level) declared_avg,avg(validated_level) validated_avg,count(declared_level)::integer scored_answers
    from answer_values group by assessment_id,company_id,completed_year,sector_group,size_band,macro_region,instrument_version,module_id
  ),
  company_module as (
    select company_id,completed_year,sector_group,size_band,macro_region,module_id,
      round(avg(declared_avg),2) declared_avg,round(avg(validated_avg),2) validated_avg,
      sum(scored_answers)::integer scored_answers
    from assessment_module group by company_id,completed_year,sector_group,size_band,macro_region,module_id
  ),
  module_json as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      jsonb_object_agg(module_id,jsonb_build_object('declared_avg',declared_avg,'validated_avg',validated_avg,'scored_answers',scored_answers)) scores
    from company_module group by company_id,completed_year,sector_group,size_band,macro_region
  ),
  dimension_values as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      case when question_id in ('q1','q2','q3') then 'processos'
        when question_id in ('q4','q5','q6') then 'pessoas'
        when question_id in ('q7','q8','q9') then 'dados'
        when question_id in ('q10','q11','q12') then 'tecnologia'
        when question_id in ('q13','q14','q15') then 'seguranca'
        when question_id in ('q16','q17','q18') then 'resultados' end dimension_id,
      declared_level,validated_level
    from answer_values where module_id='geral'
  ),
  company_dimension as (
    select company_id,completed_year,sector_group,size_band,macro_region,dimension_id,
      round(avg(declared_level),2) declared_avg,round(avg(validated_level),2) validated_avg,
      count(declared_level)::integer scored_answers
    from dimension_values where dimension_id is not null
    group by company_id,completed_year,sector_group,size_band,macro_region,dimension_id
  ),
  dimension_json as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      jsonb_object_agg(dimension_id,jsonb_build_object('declared_avg',declared_avg,'validated_avg',validated_avg,'scored_answers',scored_answers)) scores
    from company_dimension group by company_id,completed_year,sector_group,size_band,macro_region
  ),
  company_cohorts as (
    select distinct company_id,completed_year,sector_group,size_band,macro_region,
      max(instrument_version) over(partition by company_id,completed_year,sector_group,size_band,macro_region) instrument_version
    from completed
  )
  insert into private.m360_benchmark_archive(completed_year,sector_group,size_band,macro_region,instrument_version,dimension_scores,module_scores)
  select c.completed_year,c.sector_group,c.size_band,c.macro_region,c.instrument_version,
    coalesce(d.scores,'{}'::jsonb),coalesce(m.scores,'{}'::jsonb)
  from company_cohorts c
  left join dimension_json d using(company_id,completed_year,sector_group,size_band,macro_region)
  left join module_json m using(company_id,completed_year,sector_group,size_band,macro_region)
  where d.scores is not null or m.scores is not null;

  get diagnostics v_archived=row_count;
  v_result:=public.delete_m360_company_as_owner(p_company_id,p_actor_user_id);
  return v_result || jsonb_build_object('archived_company_cohorts',v_archived,'archive_mode','company_level_aggregates_only');
end;
$function$;
revoke all on function public.archive_m360_company_as_owner(uuid,uuid) from public,anon,authenticated;
grant execute on function public.archive_m360_company_as_owner(uuid,uuid) to service_role;

create or replace view private.m360_benchmark_cohorts as
with cohorts as (
  select completed_year,sector_group,size_band,macro_region,instrument_version,count(*)::integer sample_size
  from private.m360_benchmark_archive
  group by completed_year,sector_group,size_band,macro_region,instrument_version
  having count(*)>=10
)
select c.completed_year,c.sector_group,c.size_band,c.macro_region,c.instrument_version,c.sample_size,
  (select jsonb_object_agg(z.k,z.stats) from (
    select e.key k,jsonb_build_object(
      'declared_avg',round(avg(nullif(e.value->>'declared_avg','')::numeric),2),
      'validated_avg',round(avg(nullif(e.value->>'validated_avg','')::numeric),2),
      'sample_size',count(*)::integer
    ) stats
    from private.m360_benchmark_archive a cross join lateral jsonb_each(a.dimension_scores) e
    where a.completed_year=c.completed_year and a.sector_group is not distinct from c.sector_group
      and a.size_band is not distinct from c.size_band and a.macro_region is not distinct from c.macro_region
      and a.instrument_version is not distinct from c.instrument_version
    group by e.key
  ) z) dimension_scores,
  (select jsonb_object_agg(z.k,z.stats) from (
    select e.key k,jsonb_build_object(
      'declared_avg',round(avg(nullif(e.value->>'declared_avg','')::numeric),2),
      'validated_avg',round(avg(nullif(e.value->>'validated_avg','')::numeric),2)
    ) stats
    from private.m360_benchmark_archive a cross join lateral jsonb_each(a.module_scores) e
    where a.completed_year=c.completed_year and a.sector_group is not distinct from c.sector_group
      and a.size_band is not distinct from c.size_band and a.macro_region is not distinct from c.macro_region
    group by e.key
  ) z) module_scores
from cohorts c;
revoke all on private.m360_benchmark_cohorts from public,anon,authenticated,service_role;
 then coalesce(q.value->>'validatedLevel',q.value->>'level')::numeric end validated_level
    from completed c join public.m360_assessment_modules m on m.assessment_id=c.id and m.status='completed'
    cross join lateral jsonb_each(m.answers) q
  ),
  assessment_module as (
    select assessment_id,company_id,completed_year,sector_group,size_band,macro_region,instrument_version,module_id,
      avg(declared_level) declared_avg,avg(validated_level) validated_avg,count(declared_level)::integer scored_answers
    from answer_values group by assessment_id,company_id,completed_year,sector_group,size_band,macro_region,instrument_version,module_id
  ),
  company_module as (
    select company_id,completed_year,sector_group,size_band,macro_region,module_id,
      round(avg(declared_avg),2) declared_avg,round(avg(validated_avg),2) validated_avg,
      sum(scored_answers)::integer scored_answers
    from assessment_module group by company_id,completed_year,sector_group,size_band,macro_region,module_id
  ),
  module_json as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      jsonb_object_agg(module_id,jsonb_build_object('declared_avg',declared_avg,'validated_avg',validated_avg,'scored_answers',scored_answers)) scores
    from company_module group by company_id,completed_year,sector_group,size_band,macro_region
  ),
  dimension_values as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      case when question_id in ('q1','q2','q3') then 'processos'
        when question_id in ('q4','q5','q6') then 'pessoas'
        when question_id in ('q7','q8','q9') then 'dados'
        when question_id in ('q10','q11','q12') then 'tecnologia'
        when question_id in ('q13','q14','q15') then 'seguranca'
        when question_id in ('q16','q17','q18') then 'resultados' end dimension_id,
      declared_level,validated_level
    from answer_values where module_id='geral'
  ),
  company_dimension as (
    select company_id,completed_year,sector_group,size_band,macro_region,dimension_id,
      round(avg(declared_level),2) declared_avg,round(avg(validated_level),2) validated_avg,
      count(declared_level)::integer scored_answers
    from dimension_values where dimension_id is not null
    group by company_id,completed_year,sector_group,size_band,macro_region,dimension_id
  ),
  dimension_json as (
    select company_id,completed_year,sector_group,size_band,macro_region,
      jsonb_object_agg(dimension_id,jsonb_build_object('declared_avg',declared_avg,'validated_avg',validated_avg,'scored_answers',scored_answers)) scores
    from company_dimension group by company_id,completed_year,sector_group,size_band,macro_region
  ),
  company_cohorts as (
    select distinct company_id,completed_year,sector_group,size_band,macro_region,
      max(instrument_version) over(partition by company_id,completed_year,sector_group,size_band,macro_region) instrument_version
    from completed
  )
  insert into private.m360_benchmark_archive(completed_year,sector_group,size_band,macro_region,instrument_version,dimension_scores,module_scores)
  select c.completed_year,c.sector_group,c.size_band,c.macro_region,c.instrument_version,
    coalesce(d.scores,'{}'::jsonb),coalesce(m.scores,'{}'::jsonb)
  from company_cohorts c
  left join dimension_json d using(company_id,completed_year,sector_group,size_band,macro_region)
  left join module_json m using(company_id,completed_year,sector_group,size_band,macro_region)
  where d.scores is not null or m.scores is not null;

  get diagnostics v_archived=row_count;
  v_result:=public.delete_m360_company_as_owner(p_company_id,p_actor_user_id);
  return v_result || jsonb_build_object('archived_company_cohorts',v_archived,'archive_mode','company_level_aggregates_only');
end;
$function$;
revoke all on function public.archive_m360_company_as_owner(uuid,uuid) from public,anon,authenticated;
grant execute on function public.archive_m360_company_as_owner(uuid,uuid) to service_role;

create or replace view private.m360_benchmark_cohorts as
with cohorts as (
  select completed_year,sector_group,size_band,macro_region,count(*)::integer sample_size
  from private.m360_benchmark_archive
  group by completed_year,sector_group,size_band,macro_region
  having count(*)>=10
)
select c.completed_year,c.sector_group,c.size_band,c.macro_region,c.sample_size,
  (select jsonb_object_agg(z.k,z.stats) from (
    select e.key k,jsonb_build_object(
      'declared_avg',round(avg(nullif(e.value->>'declared_avg','')::numeric),2),
      'validated_avg',round(avg(nullif(e.value->>'validated_avg','')::numeric),2)
    ) stats
    from private.m360_benchmark_archive a cross join lateral jsonb_each(a.dimension_scores) e
    where a.completed_year=c.completed_year and a.sector_group is not distinct from c.sector_group
      and a.size_band is not distinct from c.size_band and a.macro_region is not distinct from c.macro_region
    group by e.key
  ) z) dimension_scores,
  (select jsonb_object_agg(z.k,z.stats) from (
    select e.key k,jsonb_build_object(
      'declared_avg',round(avg(nullif(e.value->>'declared_avg','')::numeric),2),
      'validated_avg',round(avg(nullif(e.value->>'validated_avg','')::numeric),2)
    ) stats
    from private.m360_benchmark_archive a cross join lateral jsonb_each(a.module_scores) e
    where a.completed_year=c.completed_year and a.sector_group is not distinct from c.sector_group
      and a.size_band is not distinct from c.size_band and a.macro_region is not distinct from c.macro_region
    group by e.key
  ) z) module_scores
from cohorts c;
revoke all on private.m360_benchmark_cohorts from public,anon,authenticated,service_role;


-- Atualização: preserva contas ligadas a registros operacionais de outras empresas.
create or replace function public.delete_m360_company_as_owner(p_company_id uuid,p_actor_user_id uuid)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private,auth,pg_temp
as $function$
declare
  v_company public.m360_companies%rowtype;
  v_member_count integer:=0;
  v_assessment_count integer:=0;
  v_invitation_count integer:=0;
  v_event_count integer:=0;
  v_user_ids uuid[]:=array[]::uuid[];
begin
  if p_company_id is null or p_actor_user_id is null then raise exception 'invalid_request' using errcode='22023'; end if;
  if not exists(select 1 from private.m360_platform_roles where user_id=p_actor_user_id and role='platform_admin' and is_active=true and is_platform_owner=true) then
    raise exception 'platform_owner_required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company_id::text,1));
  select * into v_company from public.m360_companies where id=p_company_id for update;
  if not found then raise exception 'company_not_found' using errcode='P0002'; end if;

  select count(*) into v_member_count from public.m360_company_members where company_id=p_company_id;
  select count(*) into v_assessment_count from public.m360_assessments where company_id=p_company_id;
  select count(*) into v_invitation_count from public.m360_company_invitations where company_id=p_company_id;
  select count(*) into v_event_count from public.m360_assessment_events where company_id=p_company_id;

  select coalesce(array_agg(distinct candidates.user_id),array[]::uuid[])
  into v_user_ids
  from (
    select user_id from public.m360_company_members where company_id=p_company_id
    union
    select created_by from public.m360_companies where id=p_company_id and created_by is not null
  ) candidates
  where candidates.user_id<>p_actor_user_id
    and not exists(select 1 from public.m360_company_members m where m.user_id=candidates.user_id and m.company_id<>p_company_id)
    and not exists(select 1 from private.m360_platform_roles r where r.user_id=candidates.user_id)
    and not exists(select 1 from public.m360_assessment_events e where e.actor_user_id=candidates.user_id and e.company_id<>p_company_id)
    and not exists(select 1 from public.m360_assessments a where a.company_id<>p_company_id and (a.created_by=candidates.user_id or a.updated_by=candidates.user_id))
    and not exists(select 1 from public.m360_assessment_modules m where m.company_id<>p_company_id and (m.assigned_user_id=candidates.user_id or m.updated_by=candidates.user_id))
    and not exists(select 1 from public.m360_company_members m where m.company_id<>p_company_id and m.invited_by=candidates.user_id)
    and not exists(select 1 from public.m360_company_invitations i where i.company_id<>p_company_id and (i.invited_by=candidates.user_id or i.accepted_by=candidates.user_id))
    and not exists(select 1 from public.m360_invitations i where i.created_by_user_id=candidates.user_id and i.company_id is distinct from p_company_id)
    and not exists(select 1 from private.m360_member_security_events e where (e.actor_user_id=candidates.user_id or e.target_user_id=candidates.user_id) and e.company_id<>p_company_id)
    and not exists(select 1 from private.m360_member_password_resets r where (r.requested_by=candidates.user_id or r.target_user_id=candidates.user_id) and r.company_id<>p_company_id)
    and not exists(select 1 from public.m360_company_invitations i where i.invited_by=candidates.user_id and i.company_id<>p_company_id)
    and not exists(select 1 from public.m360_companies c where c.created_by=candidates.user_id and c.id<>p_company_id);

  delete from public.m360_invitations where company_id=p_company_id;
  delete from public.m360_assessment_events where company_id=p_company_id;
  update public.m360_assessments set source_assessment_id=null where company_id=p_company_id and source_assessment_id is not null;
  delete from public.m360_assessments where company_id=p_company_id;
  delete from public.m360_companies where id=p_company_id;

  return jsonb_build_object(
    'ok',true,'company_name',v_company.name,
    'members_deleted',v_member_count,'assessments_deleted',v_assessment_count,
    'company_invitations_deleted',v_invitation_count,'assessment_events_deleted',v_event_count,
    'eligible_auth_user_ids',to_jsonb(v_user_ids)
  );
end;
$function$;
revoke all on function public.delete_m360_company_as_owner(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_m360_company_as_owner(uuid,uuid) to service_role;
