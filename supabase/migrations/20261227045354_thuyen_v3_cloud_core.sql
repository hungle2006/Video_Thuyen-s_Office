-- Dedicated isolated project only. Explicit Data API schema exposure is a separate deployment decision.
begin;
create schema thuyen;
create schema thuyen_private;
revoke all on schema thuyen, thuyen_private from public, anon, authenticated;
grant usage on schema thuyen to authenticated, service_role;
grant usage on schema thuyen_private to authenticated;
alter default privileges in schema thuyen revoke execute on functions from public;
alter default privileges in schema thuyen_private revoke execute on functions from public;
create domain thuyen.sha256 as text check (value ~ '^[0-9a-f]{64}$');
create table thuyen.projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 name text not null check (length(name) between 1 and 200), storage_quota_bytes bigint not null default 104857600 check(storage_quota_bytes between 0 and 10737418240),
 created_at timestamptz not null default now()
);
create table thuyen.project_members (
 project_id uuid not null references thuyen.projects(id), user_id uuid not null references auth.users(id),
 role text not null check(role in ('editor','reviewer','reader')), primary key(project_id,user_id)
);
create index on thuyen.project_members(user_id,project_id);
-- SECURITY DEFINER is narrowly limited to a read-only membership decision in an unexposed schema.
-- Supabase authenticated anonymous identities cannot access application records.
create function thuyen_private.member_role(p_project_id uuid) returns text
language sql stable security definer set search_path = '' as $$
select case when p.owner_id = auth.uid() then 'owner' else m.role end
from thuyen.projects p left join thuyen.project_members m on m.project_id=p.id and m.user_id=auth.uid()
where p.id=p_project_id and auth.uid() is not null
and coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
$$;
revoke all on function thuyen_private.member_role(uuid) from public,anon,authenticated;
grant execute on function thuyen_private.member_role(uuid) to authenticated;
create table thuyen.series (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id),
 title text not null check(length(title) between 1 and 200), unique(project_id,id), unique(project_id,title)
);
create table thuyen.episodes (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id), series_id uuid not null,
 title text not null check(length(title) between 1 and 200), episode_number int not null check(episode_number > 0),
 phase text not null default 'draft' check(phase in ('draft','production','review','approved','archived')),
 revision int not null default 1 check(revision > 0), created_at timestamptz not null default now(),
 unique(project_id,id), unique(project_id,series_id,episode_number), foreign key(project_id,series_id) references thuyen.series(project_id,id)
);
create table thuyen.characters (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id),
 name text not null check(length(name) between 1 and 100),
 profile jsonb not null default '{}' check(jsonb_typeof(profile)='object' and octet_length(profile::text)<=32768),
 created_at timestamptz not null default now(), unique(project_id,id), unique(project_id,name)
);
create table thuyen.character_revisions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, character_id uuid not null, version integer not null check(version>0),
 profile jsonb not null check(jsonb_typeof(profile)='object' and octet_length(profile::text)<=32768),
 created_at timestamptz not null default now(), unique(project_id,id), unique(project_id,character_id,version),
 foreign key(project_id,character_id) references thuyen.characters(project_id,id)
);
create table thuyen.assets (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id),
 object_key text not null unique check(length(object_key) between 1 and 512),
 byte_count bigint not null check(byte_count > 0 and byte_count <= 1073741824), sha256 thuyen.sha256 not null,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','video/mp4','audio/mpeg','audio/wav','audio/mp4')),
 verified_at timestamptz not null default now(), created_at timestamptz not null default now(),
 unique(project_id,id), check(object_key like 'projects/' || project_id::text || '/%')
);
create table thuyen.character_references (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, character_revision_id uuid not null, asset_id uuid not null,
 unique(project_id,id), unique(project_id,character_revision_id,asset_id),
 foreign key(project_id,character_revision_id) references thuyen.character_revisions(project_id,id),
 foreign key(project_id,asset_id) references thuyen.assets(project_id,id)
);
create table thuyen.voice_profiles (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, character_id uuid not null,
 version int not null check(version>0), provenance jsonb not null, consent_at timestamptz not null,
 unique(project_id,id), unique(project_id,character_id,version), foreign key(project_id,character_id) references thuyen.characters(project_id,id)
);
create table thuyen.world_events (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id), episode_id uuid,
 event jsonb not null check(jsonb_typeof(event)='object' and octet_length(event::text)<=32768),
 created_at timestamptz not null default now(), unique(project_id,id), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create table thuyen.scripts (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, episode_id uuid not null,
 unique(project_id,id), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create table thuyen.script_versions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, script_id uuid not null,
 version int not null check(version>0), document jsonb not null check(octet_length(document::text)<=1048576), sha256 thuyen.sha256 not null,
 unique(project_id,id), unique(project_id,script_id,version), foreign key(project_id,script_id) references thuyen.scripts(project_id,id)
);
create table thuyen.storyboards (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, episode_id uuid not null, script_version_id uuid not null,
 unique(project_id,id), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id),
 foreign key(project_id,script_version_id) references thuyen.script_versions(project_id,id)
);
create table thuyen.shots (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, storyboard_id uuid not null,
 ordinal int not null check(ordinal>0), unique(project_id,id), unique(project_id,storyboard_id,ordinal),
 foreign key(project_id,storyboard_id) references thuyen.storyboards(project_id,id)
);
create table thuyen.shot_versions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, shot_id uuid not null, asset_id uuid,
 version int not null check(version>0), specification jsonb not null check(octet_length(specification::text)<=65536),
 unique(project_id,id), unique(project_id,shot_id,version), foreign key(project_id,shot_id) references thuyen.shots(project_id,id),
 foreign key(project_id,asset_id) references thuyen.assets(project_id,id)
);
create table thuyen.production_packages (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, episode_id uuid not null,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=1048576),
 sha256 thuyen.sha256 not null, created_at timestamptz not null default now(), unique(project_id,id), unique(project_id,id,sha256),
 foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create table thuyen.approvals (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, package_id uuid not null, package_sha256 thuyen.sha256 not null,
 approved_by uuid not null references auth.users(id), approved_at timestamptz not null default now(),
 unique(project_id,id), unique(project_id,package_id), foreign key(project_id,package_id,package_sha256) references thuyen.production_packages(project_id,id,sha256)
);
create table thuyen.production_jobs (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, episode_id uuid not null,
 idempotency_key text not null check(length(idempotency_key) between 1 and 128),
 kind text not null check(kind in ('inspect_video','extract_keyframes','assemble_episode','compare_versions','transcode_video','verify_asset')),
 input_sha256 thuyen.sha256 not null, payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=65536),
 status text not null default 'queued' check(status in ('queued','running','succeeded','failed','cancelled')),
 attempts int not null default 0 check(attempts between 0 and 5), fence bigint not null default 0 check(fence>=0), generation int not null default 1,
 worker_id text, lease_until timestamptz, available_at timestamptz not null default now(),
 output_sha256 thuyen.sha256, result jsonb, error_code text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(project_id,id), unique(project_id,idempotency_key), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create index on thuyen.production_jobs(status,available_at,lease_until);
create table thuyen.job_outbox (
 id bigint generated always as identity primary key, project_id uuid not null, job_id uuid not null, input_sha256 thuyen.sha256 not null,
 dispatch_generation int not null check(dispatch_generation>0), available_at timestamptz not null default now(),
 dispatcher text, fence bigint not null default 0, lease_until timestamptz, dispatched_at timestamptz,
 unique(job_id,dispatch_generation), foreign key(project_id,job_id) references thuyen.production_jobs(project_id,id)
);
create index on thuyen.job_outbox(available_at,lease_until) where dispatched_at is null;
create table thuyen.quality_reviews (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, shot_version_id uuid not null, inspection_job_id uuid not null,
 evidence jsonb not null check(octet_length(evidence::text)<=65536), created_at timestamptz not null default now(), unique(project_id,id),
 foreign key(project_id,shot_version_id) references thuyen.shot_versions(project_id,id),
 foreign key(project_id,inspection_job_id) references thuyen.production_jobs(project_id,id)
);
create table thuyen.revision_requests (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, review_id uuid not null,
 correction text not null check(length(correction) between 1 and 4000), unique(project_id,id),
 foreign key(project_id,review_id) references thuyen.quality_reviews(project_id,id)
);
create table thuyen.cost_ledger (
 id uuid primary key default gen_random_uuid(), project_id uuid not null, episode_id uuid not null,
 idempotency_key text not null, entry_type text not null check(entry_type in ('reserve','settle','release','manual')),
 micros bigint not null check(micros>=0), created_at timestamptz not null default now(),
 unique(project_id,idempotency_key), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create table thuyen.audit_events (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id),
 request_id uuid not null, event_type text not null check(length(event_type) between 1 and 100),
 created_at timestamptz not null default now(), unique(project_id,request_id,event_type)
);
create table thuyen.learning_memory (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references thuyen.projects(id), episode_id uuid,
 lesson jsonb not null check(jsonb_typeof(lesson)='object' and octet_length(lesson::text)<=32768),
 created_at timestamptz not null default now(), unique(project_id,id), foreign key(project_id,episode_id) references thuyen.episodes(project_id,id)
);
create table thuyen.upload_sessions (
 id uuid primary key, project_id uuid not null references thuyen.projects(id), actor_id uuid not null references auth.users(id),
 staging_key text not null unique, byte_count bigint not null check(byte_count between 1 and 1073741824), sha256 thuyen.sha256 not null,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','video/mp4','audio/mpeg','audio/wav','audio/mp4')),
 mode text not null check(mode in ('single','multipart')), part_size bigint, upload_id text,
 expires_at timestamptz not null, state text not null default 'reserved' check(state in ('reserved','uploading','verifying','verified','aborted','failed')),
 version int not null default 1, asset_id uuid, created_at timestamptz not null default now(),
 unique(project_id,id), foreign key(project_id,asset_id) references thuyen.assets(project_id,id),
 check(staging_key='projects/'||project_id::text||'/uploads/'||id::text),
 check((mode='single' and part_size is null) or (mode='multipart' and part_size between 5242880 and 67108864))
);
create index on thuyen.upload_sessions(project_id,state,expires_at);

-- Explicit default-deny. Service-side mutations/RPCs are separate from browser reads.
do $$ declare t text; begin
 for t in select tablename from pg_catalog.pg_tables where schemaname='thuyen' loop
  execute format('alter table thuyen.%I enable row level security',t);
  execute format('revoke all on thuyen.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert,update,delete on thuyen.%I to service_role',t);
  if t not in ('job_outbox','upload_sessions','audit_events') then
   execute format('grant select on thuyen.%I to authenticated',t);
   execute format('create policy member_read on thuyen.%I for select to authenticated using (thuyen_private.member_role(%I) is not null)',t,case when t='projects' then 'id' else 'project_id' end);
  end if;
 end loop;
end $$;
grant usage,select on all sequences in schema thuyen to service_role;
-- No direct browser writes except owner package approval; immutable approval timestamp is server-generated.
grant insert(project_id,package_id,package_sha256,approved_by) on thuyen.approvals to authenticated;
create policy owner_approve on thuyen.approvals for insert to authenticated with check(
 thuyen_private.member_role(project_id)='owner' and approved_by=auth.uid()
);
-- Prevent mutation/deletion of approved evidence, even via service-role accidentally.
create function thuyen_private.reject_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'immutable_record' using errcode='55000'; end $$;
revoke all on function thuyen_private.reject_immutable() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['approvals','production_packages','script_versions','shot_versions','character_revisions','assets','cost_ledger','audit_events'] loop
  execute format('create trigger immutable_record before update or delete on thuyen.%I for each row execute function thuyen_private.reject_immutable()',t);
 end loop;
end $$;
-- actor RPCs are private server APIs; caller maps a verified issuer subject to a trusted auth.users UUID.
create function thuyen.get_actor_project_ids(p_actor_id uuid) returns setof uuid language sql stable set search_path='' as $$
select p.id from thuyen.projects p where p.owner_id=p_actor_id or exists(select 1 from thuyen.project_members m where m.project_id=p.id and m.user_id=p_actor_id)
$$;
create function thuyen.get_actor_projects(p_actor_id uuid) returns setof thuyen.projects language sql stable set search_path='' as $$
select p.* from thuyen.projects p where p.id in (select thuyen.get_actor_project_ids(p_actor_id)) order by p.created_at,p.id
$$;
create function thuyen.get_actor_project_context(p_actor_id uuid,p_project_id uuid) returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object('project',to_jsonb(p),
 'episodes',coalesce((select jsonb_agg(to_jsonb(e)) from (select * from thuyen.episodes where project_id=p.id order by episode_number limit 100) e),'[]'::jsonb),
 'characters',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from thuyen.characters where project_id=p.id order by name limit 100) c),'[]'::jsonb),
 'world_events',coalesce((select jsonb_agg(to_jsonb(w)) from (select * from thuyen.world_events where project_id=p.id order by created_at desc limit 100) w),'[]'::jsonb))
from thuyen.projects p where p.id=p_project_id and p.id in (select thuyen.get_actor_project_ids(p_actor_id))
$$;
create function thuyen.get_actor_role(p_actor_id uuid,p_project_id uuid) returns text language sql stable set search_path='' as $$
select case when p.owner_id=p_actor_id then 'owner' else m.role end
from thuyen.projects p left join thuyen.project_members m on m.project_id=p.id and m.user_id=p_actor_id where p.id=p_project_id
$$;
create table thuyen.oauth_identities (
 issuer text not null check(length(issuer) between 1 and 512),
 subject text not null check(length(subject) between 1 and 512),
 user_id uuid not null references auth.users(id), primary key(issuer,subject)
);
alter table thuyen.oauth_identities enable row level security;
revoke all on thuyen.oauth_identities from public,anon,authenticated,service_role;
grant select,insert,delete on thuyen.oauth_identities to service_role;
create function thuyen.get_actor_projects(p_issuer text,p_subject text) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from thuyen.get_actor_projects(
 (select user_id from thuyen.oauth_identities where issuer=p_issuer and subject=p_subject)) x
$$;
create function thuyen.get_actor_project_context(p_issuer text,p_subject text,p_project_id uuid) returns jsonb language sql stable set search_path='' as $$
select thuyen.get_actor_project_context(
 (select user_id from thuyen.oauth_identities where issuer=p_issuer and subject=p_subject),p_project_id)
$$;
-- Transactional outbox: idempotent enqueue; same key may only replay the exact request.
create function thuyen.enqueue_job(p_project_id uuid,p_episode_id uuid,p_idempotency_key text,p_kind text,p_input_sha256 text,p_payload jsonb)
returns thuyen.production_jobs language plpgsql set search_path='' as $$
declare j thuyen.production_jobs; inserted boolean; begin
 insert into thuyen.production_jobs(project_id,episode_id,idempotency_key,kind,input_sha256,payload)
 values(p_project_id,p_episode_id,p_idempotency_key,p_kind,p_input_sha256,p_payload)
 on conflict(project_id,idempotency_key) do nothing returning * into j;
 inserted:=found;
 if not inserted then
  select * into strict j from thuyen.production_jobs where project_id=p_project_id and idempotency_key=p_idempotency_key;
  if j.episode_id is distinct from p_episode_id or j.kind is distinct from p_kind or j.input_sha256 is distinct from p_input_sha256 or j.payload is distinct from p_payload then
   raise exception 'idempotency_conflict' using errcode='23505';
  end if;
 else
  insert into thuyen.job_outbox(project_id,job_id,input_sha256,dispatch_generation) values(j.project_id,j.id,j.input_sha256,j.generation);
 end if;
 return j;
end $$;
create function thuyen.claim_job(p_job_id uuid,p_project_id uuid,p_input_sha256 text,p_worker_id text,p_lease_seconds integer)
returns thuyen.production_jobs language plpgsql set search_path='' as $$
declare j thuyen.production_jobs; begin
 if p_lease_seconds not between 5 and 300 or length(p_worker_id) not between 1 and 128 then raise exception 'invalid_lease'; end if;
 update thuyen.production_jobs set status='failed',error_code='attempt_limit',worker_id=null,lease_until=null,updated_at=clock_timestamp()
 where id=p_job_id and project_id=p_project_id and input_sha256=p_input_sha256 and status='running' and lease_until<=clock_timestamp() and attempts>=5;
 update thuyen.production_jobs set status='running',worker_id=p_worker_id,lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds),attempts=attempts+1,fence=fence+1,updated_at=clock_timestamp()
 where id=p_job_id and project_id=p_project_id and input_sha256=p_input_sha256 and attempts<5 and
 ((status='queued' and available_at<=clock_timestamp()) or (status='running' and lease_until<=clock_timestamp()))
 returning * into j;
 return j;
end $$;
create function thuyen.get_job_dispatch_state(p_job_id uuid,p_project_id uuid,p_input_sha256 text)
returns text language sql stable set search_path='' as $$
select status from thuyen.production_jobs where id=p_job_id and project_id=p_project_id and input_sha256=p_input_sha256
$$;
create function thuyen.heartbeat_job(p_job_id uuid,p_worker_id text,p_fence bigint,p_lease_seconds integer)
returns boolean language plpgsql set search_path='' as $$ begin
 if p_lease_seconds not between 5 and 300 then raise exception 'invalid_lease'; end if;
 update thuyen.production_jobs set lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds),updated_at=clock_timestamp()
 where id=p_job_id and status='running' and worker_id=p_worker_id and fence=p_fence and lease_until>clock_timestamp();
 return found;
end $$;
create function thuyen.complete_job(p_job_id uuid,p_worker_id text,p_fence bigint,p_output_sha256 text,p_result jsonb)
returns boolean language plpgsql set search_path='' as $$ begin
 if p_output_sha256 is null or p_output_sha256 !~ '^[0-9a-f]{64}$' or p_result is null or jsonb_typeof(p_result)<>'object' or octet_length(p_result::text)>65536 then raise exception 'invalid_result'; end if;
 update thuyen.production_jobs set status='succeeded',output_sha256=p_output_sha256,result=p_result,worker_id=null,lease_until=null,updated_at=clock_timestamp()
 where id=p_job_id and status='running' and worker_id=p_worker_id and fence=p_fence and lease_until>clock_timestamp();
 return found;
end $$;
create function thuyen.fail_job(p_job_id uuid,p_worker_id text,p_fence bigint,p_retryable boolean,p_error_code text)
returns boolean language plpgsql set search_path='' as $$
declare j thuyen.production_jobs; begin
 if p_error_code is null or p_error_code !~ '^[a-z0-9_]{1,64}$' then raise exception 'invalid_error_code'; end if;
 update thuyen.production_jobs set status=case when p_retryable and attempts<5 then 'queued' else 'failed' end,
 worker_id=null,lease_until=null,error_code=p_error_code,generation=generation+1,
 available_at=clock_timestamp()+make_interval(secs=>least(60,power(2,attempts)::integer)),updated_at=clock_timestamp()
 where id=p_job_id and status='running' and worker_id=p_worker_id and fence=p_fence and lease_until>clock_timestamp() returning * into j;
 if not found then return false; end if;
 if j.status='queued' then insert into thuyen.job_outbox(project_id,job_id,input_sha256,dispatch_generation,available_at) values(j.project_id,j.id,j.input_sha256,j.generation,j.available_at); end if;
 return true;
end $$;
create function thuyen.claim_outbox(p_dispatcher text,p_limit integer,p_lease_seconds integer)
returns setof thuyen.job_outbox language plpgsql set search_path='' as $$ begin
 if p_limit not between 1 and 100 or p_lease_seconds not between 5 and 300 or length(p_dispatcher) not between 1 and 128 then raise exception 'invalid_dispatch'; end if;
 return query with selected as (
  select id from thuyen.job_outbox where dispatched_at is null and available_at<=clock_timestamp() and (lease_until is null or lease_until<=clock_timestamp())
  order by id limit p_limit for update skip locked
 ) update thuyen.job_outbox o set dispatcher=p_dispatcher,fence=o.fence+1,lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds)
 from selected s where o.id=s.id returning o.*;
end $$;
create function thuyen.ack_outbox(p_id bigint,p_dispatcher text,p_fence bigint)
returns boolean language plpgsql set search_path='' as $$ begin
 update thuyen.job_outbox set dispatched_at=clock_timestamp(),lease_until=null where id=p_id and dispatcher=p_dispatcher and fence=p_fence and dispatched_at is null and lease_until>clock_timestamp();
 return found;
end $$;
-- R2 session reserve locks project row; all remaining mutation paths are service-only.
alter table thuyen.assets add column etag text check(length(etag)<=256);
create function thuyen.reserve_upload(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_staging_key text,p_byte_count bigint,p_sha256 text,p_mime_type text,p_expires_at timestamptz,p_mode text,p_part_size bigint)
returns thuyen.upload_sessions language plpgsql set search_path='' as $$
declare u thuyen.upload_sessions; quota bigint; reserved bigint; used bigint; begin
 if coalesce(thuyen.get_actor_role(p_actor_id,p_project_id),'') not in ('owner','editor') then raise exception 'not_authorized' using errcode='42501'; end if;
 if p_expires_at<=clock_timestamp() or p_expires_at>clock_timestamp()+interval '1 day' then raise exception 'invalid_expiry'; end if;
 select storage_quota_bytes into strict quota from thuyen.projects where id=p_project_id for update;
 select * into u from thuyen.upload_sessions where id=p_session_id;
 if found then
 if u.actor_id is distinct from p_actor_id or u.project_id is distinct from p_project_id or u.staging_key is distinct from p_staging_key or u.byte_count is distinct from p_byte_count or u.sha256 is distinct from p_sha256 or u.mime_type is distinct from p_mime_type or u.expires_at is distinct from p_expires_at or u.mode is distinct from p_mode or u.part_size is distinct from p_part_size then raise exception 'idempotency_conflict' using errcode='23505'; end if;
 return u;
 end if;
 -- Aborted/failed/expired objects retain reservation until trusted cleanup confirms deletion.
 select coalesce(sum(byte_count),0) into reserved from thuyen.upload_sessions where project_id=p_project_id and state<>'verified';
 select coalesce(sum(byte_count),0) into used from thuyen.assets where project_id=p_project_id;
 if p_byte_count is null or p_byte_count<=0 or used+reserved+p_byte_count>quota then raise exception 'quota_exceeded' using errcode='22023'; end if;
 insert into thuyen.upload_sessions(id,project_id,actor_id,staging_key,byte_count,sha256,mime_type,expires_at,mode,part_size)
 values(p_session_id,p_project_id,p_actor_id,p_staging_key,p_byte_count,p_sha256,p_mime_type,p_expires_at,p_mode,p_part_size) returning * into u;
 return u;
end $$;
create function thuyen.get_upload(p_actor_id uuid,p_project_id uuid,p_session_id uuid)
returns thuyen.upload_sessions language sql stable set search_path='' as $$
select u from thuyen.upload_sessions u where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and thuyen.get_actor_role(p_actor_id,p_project_id) in ('owner','editor')
$$;
create function thuyen.set_upload_id(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_expected_version integer,p_upload_id text)
returns thuyen.upload_sessions language plpgsql set search_path='' as $$ declare u thuyen.upload_sessions; begin
 if p_upload_id is null or length(p_upload_id) not between 1 and 2048 then raise exception 'invalid_upload_id'; end if;
 update thuyen.upload_sessions set upload_id=p_upload_id,state='uploading',version=version+1 where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and version=p_expected_version and state='reserved' and mode='multipart' and expires_at>clock_timestamp() and thuyen.get_actor_role(p_actor_id,p_project_id) in ('owner','editor') returning * into u;
 return u;
end $$;
create function thuyen.claim_upload_verification(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_expected_version integer)
returns thuyen.upload_sessions language plpgsql set search_path='' as $$ declare u thuyen.upload_sessions; begin
 update thuyen.upload_sessions set state='verifying',version=version+1 where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and version=p_expected_version and state in ('reserved','uploading') and expires_at>clock_timestamp() and thuyen.get_actor_role(p_actor_id,p_project_id) in ('owner','editor') returning * into u;
 return u;
end $$;
create function thuyen.release_upload_verification(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_expected_version integer)
returns boolean language plpgsql set search_path='' as $$ begin
 update thuyen.upload_sessions set state=case when upload_id is null then 'reserved' else 'uploading' end,version=version+1 where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and version=p_expected_version and state='verifying' and thuyen.get_actor_role(p_actor_id,p_project_id) in ('owner','editor');
 return found;
end $$;
create function thuyen.finalize_upload(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_expected_version integer,p_object_key text,p_verified_bytes bigint,p_verified_sha256 text,p_verified_mime_type text,p_etag text)
returns thuyen.assets language plpgsql set search_path='' as $$ declare u thuyen.upload_sessions; a thuyen.assets; begin
 if coalesce(thuyen.get_actor_role(p_actor_id,p_project_id),'') not in ('owner','editor') then raise exception 'not_authorized' using errcode='42501'; end if;
 perform 1 from thuyen.projects where id=p_project_id for update;
 select * into u from thuyen.upload_sessions where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and version=p_expected_version and state='verifying' and expires_at>clock_timestamp() for update;
 if not found then return null; end if;
 if p_object_key is distinct from u.staging_key or p_verified_bytes is distinct from u.byte_count or p_verified_sha256 is distinct from u.sha256 or p_verified_mime_type is distinct from u.mime_type or p_etag is null or p_etag !~ '^"[0-9a-fA-F]{32}(-[0-9]+)?"$' then raise exception 'integrity_mismatch'; end if;
 insert into thuyen.assets(id,project_id,object_key,byte_count,sha256,mime_type,etag) values(u.id,p_project_id,p_object_key,p_verified_bytes,p_verified_sha256,p_verified_mime_type,p_etag) returning * into a;
 update thuyen.upload_sessions set state='verified',asset_id=a.id,version=version+1 where id=u.id;
 return a;
end $$;
create function thuyen.abort_upload(p_actor_id uuid,p_project_id uuid,p_session_id uuid,p_expected_version integer)
returns boolean language plpgsql set search_path='' as $$ begin
 update thuyen.upload_sessions set state='aborted',version=version+1 where id=p_session_id and project_id=p_project_id and actor_id=p_actor_id and version=p_expected_version and state in ('reserved','uploading') and thuyen.get_actor_role(p_actor_id,p_project_id) in ('owner','editor');
 return found;
end $$;
create function thuyen.get_asset(p_actor_id uuid,p_project_id uuid,p_asset_id uuid)
returns thuyen.assets language sql stable set search_path='' as $$
select a from thuyen.assets a where a.id=p_asset_id and a.project_id=p_project_id and thuyen.get_actor_role(p_actor_id,p_project_id) is not null
$$;
create function thuyen.get_job_asset(p_job_id uuid,p_worker_id text,p_fence bigint,p_asset_id uuid)
returns jsonb language sql volatile set search_path='' as $$
select jsonb_build_object('id',a.id,'project_id',a.project_id,'object_key',a.object_key,
 'bytes',a.byte_count,'sha256',a.sha256,'mime',a.mime_type,'etag',a.etag)
from thuyen.production_jobs j join thuyen.assets a on a.project_id=j.project_id and a.id=p_asset_id
where j.id=p_job_id and j.worker_id=p_worker_id and j.fence=p_fence and j.status='running' and j.lease_until>clock_timestamp()
 and j.kind='verify_asset' and j.payload->>'asset_id'=p_asset_id::text and j.input_sha256=a.sha256
$$;
-- Grant exact RPC execution only to service-role; all functions use security invoker and fixed search_path.
revoke all on all functions in schema thuyen from public,anon,authenticated;
grant execute on all functions in schema thuyen to service_role;
revoke all on all tables in schema thuyen_private from public,anon,authenticated;
commit;
