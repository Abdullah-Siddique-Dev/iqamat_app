-- =====================================================================
-- IQAMAT E ISLAM APP  |  schema.sql
-- The complete, final database structure as of Phase 6:
--   25 tables, 89 functions, 37 security policies, plus the starting data
--   (10 managerial roles and 16 cards).
--
-- USE IT ONLY ON A NEW, EMPTY SUPABASE PROJECT (for example the live project).
-- HOW TO RUN: Supabase > SQL Editor > New query > paste all > Run.
-- THEN make yourself the MD (see the end of this file).
--
-- An EXISTING project (your working or friends project) must keep getting the
-- small phase files in order instead; running this file there would fail with
-- "already exists" errors.
-- =====================================================================

SET check_function_bodies = false;

--
-- Name: approve_user(uuid, text, integer, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.approve_user(p_user uuid, p_role text DEFAULT 'general_member'::text, p_card integer DEFAULT NULL::integer, p_head uuid DEFAULT NULL::uuid, p_area integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_requested int; v_card int;
begin
  if not public.has_permission('approve_users') then
    raise exception 'You are not allowed to approve users';
  end if;
  if not exists (select 1 from public.managerial_roles where role_key = p_role) then
    raise exception 'Unknown role: %', p_role;
  end if;
  if p_role <> 'general_member' and not public.has_permission('assign_roles') then
    raise exception 'You are not allowed to assign this role';
  end if;
  if p_role = 'md' and not public.is_md() then
    raise exception 'Only the MD can create another MD';
  end if;

  select requested_card_id into v_requested from public.profiles where id = p_user;
  if not found then raise exception 'User not found'; end if;

  if p_card is not null and p_card is distinct from v_requested
     and not public.has_permission('assign_cards') then
    raise exception 'You are not allowed to change the card';
  end if;
  v_card := coalesce(p_card, v_requested);
  if v_card is not null and not exists (select 1 from public.cards where id = v_card) then
    raise exception 'Unknown card';
  end if;

  update public.profiles
     set approval_status = 'approved', role_key = p_role, card_id = v_card,
         approved_by = auth.uid(), approved_at = now(), card_changed_at = now()
   where id = p_user;

  perform public.write_audit('user_approved', p_user,
    jsonb_build_object('role', p_role, 'card_id', v_card));

  -- choose the committee in the same step (MD only)
  if p_head is not null then
    if not public.is_md() then raise exception 'Only the MD can place people in a committee'; end if;
    perform public.place_in_team(p_user, p_head);
  end if;

  -- choose the Dars area in the same step (only for a Representative)
  if p_area is not null then
    if not public.is_md() then raise exception 'Only the MD can choose the area'; end if;
    if p_role <> 'representative' then raise exception 'An area is only for a Representative'; end if;
    perform public.assign_area_representative(p_area, p_user, false);
  end if;
end $$;


--
-- Name: assign_area_representative(integer, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.assign_area_representative(p_area integer, p_user uuid, p_replace boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_name text; v_current uuid; v_other text; v_user text;
begin
  if not public.is_md() then raise exception 'Only the MD can assign a Representative'; end if;
  select name, representative_id into v_name, v_current from public.dars_areas where id = p_area;
  if not found then raise exception 'Area not found'; end if;
  select full_name into v_user from public.profiles
   where id = p_user and role_key = 'representative' and approval_status = 'approved';
  if not found then raise exception 'Give this person the Representative role first'; end if;

  select name into v_other from public.dars_areas where representative_id = p_user and id <> p_area limit 1;
  if v_other is not null then
    raise exception '% is already the Representative of %. Remove them from that area first', v_user, v_other;
  end if;
  if v_current is not null and v_current <> p_user and not p_replace then
    raise exception 'This area already has a Representative. Remove them first, or choose to replace them';
  end if;

  update public.dars_areas set representative_id = p_user where id = p_area;
  update public.profiles set area_id = p_area where id = p_user;
  perform public.write_audit('area_representative_set', p_user, jsonb_build_object('area', v_name));
end $$;


--
-- Name: assign_to_team(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.assign_to_team(p_member uuid, p_head uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_md() then raise exception 'Only the MD can place people in a team'; end if;
  perform public.place_in_team(p_member, p_head);
end $$;


--
-- Name: can_assign_card_tasks(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_assign_card_tasks() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(public.current_role_key() in ('md', 'hr_head', 'hr_member'), false)
         or public.has_permission('assign_card_tasks')
$$;


--
-- Name: can_post_event(text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_post_event(p_type text, p_area integer) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r text := public.current_role_key();
begin
  if r in ('md', 'dg') then return true; end if;
  if r = 'representative' then
    return p_type = 'dars' and p_area is not null
       and exists (select 1 from public.dars_areas
                   where id = p_area and representative_id = auth.uid());
  end if;
  if r = 'research_head' then return p_type in ('workshop', 'collective_dawah'); end if;
  if r = 'it_head' then return p_type = 'technical_workshop'; end if;
  return false;
end $$;


--
-- Name: can_review_card_tasks(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_review_card_tasks() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_md() or coalesce(public.current_role_key() = 'hr_head', false)
$$;


--
-- Name: can_review_task(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_review_task(p_task bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_md() or exists (
    select 1 from public.tasks t
    left join public.profiles c on c.id = t.created_by
    where t.id = p_task and (t.created_by = auth.uid() or c.supervisor_id = auth.uid()))
$$;


--
-- Name: can_see_dars_area(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_see_dars_area(p_area integer) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(public.current_role_key() in ('md', 'dg'), false)
      or exists (select 1 from public.dars_areas a where a.id = p_area and a.representative_id = auth.uid())
$$;


--
-- Name: cancel_card_task(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_card_task(p_task bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not (public.can_review_card_tasks() or public.is_card_task_creator(p_task)) then
    raise exception 'You are not allowed to cancel this task';
  end if;
  update public.card_tasks set state = 'cancelled', updated_at = now() where id = p_task;
end $$;


--
-- Name: cancel_event(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_event(p_event bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare e public.events%rowtype;
begin
  select * into e from public.events where id = p_event;
  if not found then raise exception 'Event not found'; end if;
  if not (public.is_md()
          or (e.created_by = auth.uid() and public.can_post_event(e.event_type, e.area_id))) then
    raise exception 'You are not allowed to cancel this event';
  end if;
  update public.events set status = 'cancelled', updated_at = now() where id = p_event;
end $$;


--
-- Name: cancel_meeting(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_meeting(p_meeting bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not (public.is_md() or public.is_meeting_creator(p_meeting)) then
    raise exception 'You are not allowed to cancel this meeting';
  end if;
  update public.meetings set status = 'cancelled', updated_at = now() where id = p_meeting;
end $$;


--
-- Name: cancel_task(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_task(p_task bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not (public.is_md() or public.is_task_creator(p_task)) then
    raise exception 'You are not allowed to cancel this task';
  end if;
  update public.tasks set state = 'cancelled', updated_at = now() where id = p_task;
end $$;


--
-- Name: committee_label_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.committee_label_of(p_user uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case h.role_key
    when 'representative' then coalesce(
      (select a.name from public.dars_areas a where a.representative_id = h.id order by a.id limit 1)
        || ' committee', 'Area committee')
    when 'research_head' then 'Research committee'
    when 'it_head'       then 'IT committee'
    when 'hr_head'       then 'HR committee'
  end
  from public.profiles p
  join public.profiles h on h.id = p.supervisor_id
  where p.id = p_user and p.role_key = 'committee'
$$;


--
-- Name: complete_planned_hours(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.complete_planned_hours(p_id bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update public.volunteer_entries set kind = 'logged'
   where id = p_id and user_id = auth.uid() and kind = 'planned' and started_at <= now();
  if not found then raise exception 'This planned time has not started yet, or was not found'; end if;
end $$;


--
-- Name: count_card_targets(integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.count_card_targets(p_card_id integer DEFAULT NULL::integer, p_tier text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.can_assign_card_tasks() then raise exception 'You are not allowed to give card tasks'; end if;
  return (select count(*)::int from public.profiles p
          left join public.cards c on c.id = p.card_id
          where p.approval_status = 'approved' and p.role_key <> 'md' and p.id <> auth.uid()
            and ((p_card_id is not null and p.card_id = p_card_id)
              or (p_card_id is null and p_tier is not null and c.tier = p_tier)));
end $$;


--
-- Name: create_card_task(text, text, text, text, timestamp with time zone, text, boolean, integer, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_card_task(p_title text, p_target_kind text, p_task_type text DEFAULT 'other'::text, p_priority text DEFAULT 'medium'::text, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_description text DEFAULT NULL::text, p_requires_approval boolean DEFAULT true, p_card_id integer DEFAULT NULL::integer, p_tier text DEFAULT NULL::text, p_assignees uuid[] DEFAULT NULL::uuid[]) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_ids uuid[]; v_name text; v_id bigint; v_requested int;
begin
  if not public.can_assign_card_tasks() then raise exception 'You are not allowed to give card tasks'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_task_type not in ('physical','research','report','technical','other') then raise exception 'Unknown task type'; end if;
  if p_priority not in ('low','medium','high','urgent') then raise exception 'Unknown priority'; end if;
  if p_target_kind not in ('card','tier','people') then raise exception 'Choose who receives the task'; end if;
  if p_due_at is not null and p_due_at < now() - interval '1 minute' then
    raise exception 'Choose a due time in the future';
  end if;

  if p_target_kind = 'card' then
    if p_card_id is null then raise exception 'Choose a card'; end if;
    select array_agg(p.id) into v_ids from public.profiles p
     where p.approval_status = 'approved' and p.role_key <> 'md' and p.id <> auth.uid() and p.card_id = p_card_id;
  elsif p_target_kind = 'tier' then
    if p_tier is null then raise exception 'Choose a tier'; end if;
    select array_agg(p.id) into v_ids from public.profiles p join public.cards c on c.id = p.card_id
     where p.approval_status = 'approved' and p.role_key <> 'md' and p.id <> auth.uid() and c.tier = p_tier;
  else
    select array_agg(distinct x) into v_ids from unnest(p_assignees) as x where x <> auth.uid();
    v_requested := coalesce(cardinality(v_ids), 0);
    if v_requested > 0 and (select count(*) from public.profiles
         where id = any(v_ids) and approval_status = 'approved' and role_key <> 'md') <> v_requested then
      raise exception 'Some of the chosen people cannot receive card tasks (the MD does not receive them)';
    end if;
  end if;
  if v_ids is null or cardinality(v_ids) = 0 then
    raise exception 'No members match this choice yet';
  end if;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.card_tasks (title, description, task_type, priority, due_at, requires_approval,
                                 target_kind, target_card_id, target_tier, creator_name, created_by)
  values (trim(p_title), p_description, p_task_type, p_priority, p_due_at, coalesce(p_requires_approval, true),
          p_target_kind, case when p_target_kind = 'card' then p_card_id end,
          case when p_target_kind = 'tier' then p_tier end, v_name, auth.uid())
  returning id into v_id;
  insert into public.card_task_assignees (task_id, user_id) select v_id, x from unnest(v_ids) as x;
  return v_id;
end $$;


--
-- Name: create_event(text, text, timestamp with time zone, text, timestamp with time zone, text, text, text, text, text, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_event(p_type text, p_title text, p_starts_at timestamp with time zone, p_description text DEFAULT NULL::text, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_location text DEFAULT NULL::text, p_map_link text DEFAULT NULL::text, p_contact_phone text DEFAULT NULL::text, p_speaker text DEFAULT NULL::text, p_fee_text text DEFAULT NULL::text, p_area_id integer DEFAULT NULL::integer, p_is_compulsory boolean DEFAULT false) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id bigint;
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if p_type not in ('dars','workshop','technical_workshop','collective_dawah','special') then
    raise exception 'Unknown event type';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_type = 'dars' and p_area_id is null then raise exception 'Choose the Dars area'; end if;
  if not public.can_post_event(p_type, p_area_id) then
    raise exception 'You are not allowed to post this kind of event';
  end if;

  insert into public.events (event_type, title, description, starts_at, ends_at, location,
      map_link, contact_phone, speaker, fee_text, area_id, is_compulsory, created_by)
  values (p_type, trim(p_title), p_description, p_starts_at, p_ends_at, p_location,
      p_map_link, p_contact_phone, p_speaker, p_fee_text,
      case when p_type = 'dars' then p_area_id else null end, coalesce(p_is_compulsory, false),
      auth.uid())
  returning id into v_id;
  return v_id;
end $$;


--
-- Name: create_goal_template(text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_goal_template(p_name text, p_period text, p_minutes integer) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id bigint;
begin
  if public.current_role_key() not in ('md', 'dg', 'representative', 'research_head', 'it_head', 'hr_head') then
    raise exception 'Only heads can create goal templates';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give the template a name'; end if;
  if p_period not in ('weekly', 'monthly') then raise exception 'Choose weekly or monthly'; end if;
  if p_minutes not between 1 and 20000 then raise exception 'Enter a sensible number of hours'; end if;
  insert into public.goal_templates (name, period, minutes, created_by)
  values (trim(p_name), p_period, p_minutes, auth.uid()) returning id into v_id;
  return v_id;
end $$;


--
-- Name: create_meeting(text, timestamp with time zone, text, text, boolean, uuid[], boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_meeting(p_title text, p_starts_at timestamp with time zone, p_agenda text DEFAULT NULL::text, p_location text DEFAULT NULL::text, p_is_mandatory boolean DEFAULT true, p_participants uuid[] DEFAULT NULL::uuid[], p_whole_team boolean DEFAULT false) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r text := public.current_role_key();
  v_ids uuid[];
  v_name text;
  v_id bigint;
begin
  if r not in ('md', 'dg', 'representative', 'research_head', 'it_head', 'hr_head') then
    raise exception 'Your role cannot schedule meetings';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_starts_at < now() - interval '1 minute' then raise exception 'Choose a time in the future'; end if;

  if p_whole_team then
    select array_agg(id) into v_ids from public.profiles
     where supervisor_id = auth.uid() and approval_status = 'approved';
  else
    select array_agg(distinct x) into v_ids from unnest(p_participants) as x where x <> auth.uid();
  end if;
  if v_ids is null or cardinality(v_ids) = 0 then raise exception 'Choose at least one person'; end if;
  if exists (select 1 from public.profiles where id = any(v_ids) and role_key = 'md') then
    raise exception 'The MD cannot be invited to a meeting. Send a meeting request to the MD instead';
  end if;

  if r in ('md', 'dg') then
    if (select count(*) from public.profiles
         where id = any(v_ids) and approval_status = 'approved') <> cardinality(v_ids) then
      raise exception 'Some of the chosen people are not approved members';
    end if;
  else
    if (select count(*) from public.profiles
         where id = any(v_ids) and approval_status = 'approved'
           and supervisor_id = auth.uid()) <> cardinality(v_ids) then
      raise exception 'You can only invite members of your own team';
    end if;
  end if;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.meetings (title, agenda, starts_at, location, is_mandatory, organiser_name, created_by)
  values (trim(p_title), p_agenda, p_starts_at, p_location, coalesce(p_is_mandatory, true), v_name, auth.uid())
  returning id into v_id;

  insert into public.meeting_participants (meeting_id, user_id)
  select v_id, x from unnest(v_ids) as x;
  return v_id;
end $$;


--
-- Name: create_task(text, text, text, timestamp with time zone, text, boolean, uuid[], boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_task(p_title text, p_task_type text DEFAULT 'other'::text, p_priority text DEFAULT 'medium'::text, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_description text DEFAULT NULL::text, p_requires_approval boolean DEFAULT true, p_assignees uuid[] DEFAULT NULL::uuid[], p_whole_team boolean DEFAULT false) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r text := public.current_role_key();
  v_head uuid;
  v_ids uuid[];
  v_valid int;
  v_state text := 'active';
  v_name text;
  v_id bigint;
begin
  if r not in ('md','dg','representative','research_head','it_head','hr_head','trainee') then
    raise exception 'Your role cannot give tasks';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_task_type not in ('physical','research','report','technical','other') then raise exception 'Unknown task type'; end if;
  if p_priority not in ('low','medium','high','urgent') then raise exception 'Unknown priority'; end if;
  if p_due_at is not null and p_due_at < now() - interval '1 minute' then
    raise exception 'Choose a due time in the future';
  end if;

  if r = 'trainee' then
    select supervisor_id into v_head from public.profiles where id = auth.uid();
    if v_head is null then raise exception 'You are not placed in a team yet'; end if;
    v_state := 'proposed';
  end if;

  if p_whole_team then
    if r in ('md','dg') then raise exception 'Choose the people for this task'; end if;
    select array_agg(id) into v_ids from public.profiles
     where approval_status = 'approved'
       and case when r = 'trainee' then supervisor_id = v_head and role_key = 'committee'
                else supervisor_id = auth.uid() end;
  else
    select array_agg(distinct x) into v_ids from unnest(p_assignees) as x where x <> auth.uid();
  end if;
  if v_ids is null or cardinality(v_ids) = 0 then raise exception 'Choose at least one person'; end if;

  select count(*) into v_valid from public.profiles
   where id = any(v_ids) and approval_status = 'approved'
     and case
           when r = 'md' then true
           when r = 'dg' then role_key in ('representative','research_head','it_head','hr_head')
           when r = 'trainee' then supervisor_id = v_head and role_key = 'committee'
           else supervisor_id = auth.uid() end;
  if v_valid <> cardinality(v_ids) then
    raise exception 'You can only give tasks to people in your own team';
  end if;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.tasks (title, description, task_type, priority, due_at, requires_approval,
                            state, creator_name, created_by)
  values (trim(p_title), p_description, p_task_type, p_priority, p_due_at,
          coalesce(p_requires_approval, true), v_state, v_name, auth.uid())
  returning id into v_id;

  insert into public.task_assignees (task_id, user_id) select v_id, x from unnest(v_ids) as x;
  return v_id;
end $$;


--
-- Name: current_role_key(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.current_role_key() RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select role_key from public.profiles
  where id = auth.uid() and approval_status = 'approved'
$$;


--
-- Name: decide_card_change(bigint, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_card_change(p_request bigint, p_approve boolean, p_remarks text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r public.card_change_requests%rowtype;
begin
  if not public.has_permission('assign_cards') then
    raise exception 'You are not allowed to decide card requests';
  end if;
  select * into r from public.card_change_requests where id = p_request for update;
  if not found or r.status <> 'pending' then
    raise exception 'Request not found or already decided';
  end if;

  if p_approve then
    update public.profiles
       set card_id = r.requested_card_id, card_changed_at = now()
     where id = r.user_id;
  end if;

  update public.card_change_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), remarks = p_remarks
   where id = p_request;
  perform public.write_audit(
    case when p_approve then 'card_change_approved' else 'card_change_rejected' end,
    r.user_id, jsonb_build_object('card_id', r.requested_card_id));
end $$;


--
-- Name: decide_meeting_request(bigint, boolean, timestamp with time zone, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_meeting_request(p_request bigint, p_approve boolean, p_scheduled_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_location text DEFAULT NULL::text, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare q public.meeting_requests%rowtype; v_when timestamptz; v_name text; v_meeting bigint;
begin
  select * into q from public.meeting_requests where id = p_request for update;
  if not found or q.status <> 'pending' then raise exception 'Request not found or already decided'; end if;
  if q.target_id is distinct from auth.uid() then
    raise exception 'Only the person this request was sent to can decide it';
  end if;

  if p_approve then
    v_when := coalesce(p_scheduled_at, q.expected_at);
    if v_when < now() - interval '1 minute' then raise exception 'Choose a time in the future'; end if;
    select full_name into v_name from public.profiles where id = auth.uid();
    insert into public.meetings (title, agenda, starts_at, location, is_mandatory, organiser_name, created_by, request_id)
    values (q.title, q.reason, v_when, nullif(trim(p_location), ''), true, v_name, auth.uid(), q.id)
    returning id into v_meeting;
    insert into public.meeting_participants (meeting_id, user_id) values (v_meeting, q.requested_by);
    update public.meeting_requests
       set status = 'approved', scheduled_at = v_when, meeting_id = v_meeting,
           decision_note = nullif(trim(p_note), ''), decided_at = now()
     where id = p_request;
  else
    update public.meeting_requests
       set status = 'declined', decision_note = nullif(trim(p_note), ''), decided_at = now()
     where id = p_request;
  end if;
end $$;


--
-- Name: decide_role_change(bigint, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_role_change(p_request bigint, p_approve boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r public.role_change_requests%rowtype; v_old text;
begin
  if not public.is_md() then raise exception 'Only the MD can decide role changes'; end if;
  select * into r from public.role_change_requests where id = p_request for update;
  if not found or r.status <> 'pending' then
    raise exception 'Request not found or already decided';
  end if;

  if p_approve then
    select role_key into v_old from public.profiles where id = r.target_user_id;
    if v_old = 'md' then raise exception 'The MD role cannot be changed this way'; end if;
    update public.profiles set role_key = r.requested_role where id = r.target_user_id;
  end if;

  update public.role_change_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_request;
  perform public.write_audit(
    case when p_approve then 'role_change_approved' else 'role_change_rejected' end,
    r.target_user_id, jsonb_build_object('role', r.requested_role));
end $$;


--
-- Name: decide_task_proposal(bigint, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_task_proposal(p_task bigint, p_approve boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task;
  if not found or t.state <> 'proposed' then raise exception 'This task is not waiting for approval'; end if;
  if not public.can_review_task(p_task) or (t.created_by = auth.uid() and not public.is_md()) then
    raise exception 'You are not allowed to decide this task';
  end if;
  update public.tasks
     set state = case when p_approve then 'active' else 'cancelled' end, updated_at = now()
   where id = p_task;
end $$;


--
-- Name: delete_goal_template(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_goal_template(p_id bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.goal_templates
   where id = p_id and (created_by = auth.uid() or public.is_md());
end $$;


--
-- Name: delete_user(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_user(p_user uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_role text;
begin
  if not public.is_md() then raise exception 'Only the MD can delete users'; end if;
  if p_user = auth.uid() then raise exception 'You cannot delete your own account'; end if;
  select role_key into v_role from public.profiles where id = p_user;
  if not found then raise exception 'User not found'; end if;
  if v_role = 'md' and (select count(*) from public.profiles
       where role_key = 'md' and approval_status = 'approved') <= 1 then
    raise exception 'The last MD account cannot be deleted';
  end if;
  perform public.write_audit('user_deleted', p_user, jsonb_build_object('role', v_role));
  delete from auth.users where id = p_user;
end $$;


--
-- Name: delete_volunteer_entry(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_volunteer_entry(p_id bigint) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from public.volunteer_entries where id = p_id and user_id = auth.uid();
$$;


--
-- Name: get_card_task_coassignees(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_card_task_coassignees(p_task bigint) RETURNS TABLE(full_name text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.full_name
  from public.card_task_assignees a join public.profiles p on p.id = a.user_id
  where a.task_id = p_task and a.user_id <> auth.uid()
    and (public.is_card_task_assignee(p_task) or public.can_review_card_tasks() or public.is_card_task_creator(p_task))
  order by p.full_name
$$;


--
-- Name: get_committee_labels(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_committee_labels(p_users uuid[]) RETURNS TABLE(user_id uuid, committee_label text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select u, public.committee_label_of(u)
  from unnest(p_users) as u
  where public.is_approved() and public.committee_label_of(u) is not null
$$;


--
-- Name: get_event_registrants(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_event_registrants(p_event bigint) RETURNS TABLE(member_id uuid, member_name text, member_phone text, area_name text, registered_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r text := public.current_role_key();
begin
  if not (
    r in ('md', 'dg', 'research_head', 'it_head', 'hr_head')
    or exists (select 1 from public.events e
               where e.id = p_event and e.created_by = auth.uid())
    or (r = 'representative' and exists (
          select 1 from public.events e
          join public.dars_areas a on a.id = e.area_id
          where e.id = p_event and a.representative_id = auth.uid()))
  ) then
    raise exception 'You are not allowed to see who registered for this event';
  end if;

  return query
    select reg.user_id, p.full_name, p.phone, a.name, reg.created_at
    from public.event_registrations reg
    join public.profiles p on p.id = reg.user_id
    left join public.dars_areas a on a.id = p.area_id
    where reg.event_id = p_event
    order by reg.created_at;
end $$;


--
-- Name: get_event_registration_count(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_event_registration_count(p_event bigint) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when public.is_approved()
              then (select count(*)::int from public.event_registrations where event_id = p_event)
              else 0 end
$$;


--
-- Name: get_my_committee(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_committee() RETURNS TABLE(member_id uuid, member_name text, member_phone text, role_label text, card_label text, card_tier text, is_head boolean, committee_name text, is_me boolean)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_head uuid; h public.profiles%rowtype; v_name text;
begin
  select pr.supervisor_id into v_head from public.profiles pr
   where pr.id = auth.uid() and pr.approval_status = 'approved';
  if v_head is null then return; end if;

  select * into h from public.profiles where id = v_head;
  v_name := case h.role_key
    when 'representative' then coalesce(
      (select a.name from public.dars_areas a where a.representative_id = h.id order by a.id limit 1)
        || ' committee', 'Area committee')
    when 'research_head' then 'Research committee'
    when 'it_head'       then 'IT committee'
    when 'hr_head'       then 'HR committee'
    else 'Committee' end;

  return query
    select p.id, p.full_name, p.phone, r.label,
           case when p.id = auth.uid() then c.label end,   -- members cannot see each other's cards
           case when p.id = auth.uid() then c.tier end,
           (p.id = v_head), v_name, (p.id = auth.uid())
    from public.profiles p
    left join public.managerial_roles r on r.role_key = p.role_key
    left join public.cards c on c.id = p.card_id
    where (p.id = v_head or p.supervisor_id = v_head) and p.approval_status = 'approved'
    order by (p.id = v_head) desc, p.full_name;
end $$;


--
-- Name: get_my_dars_attendance(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_dars_attendance(p_from date DEFAULT NULL::date) RETURNS TABLE(held_on date, title text, area_name text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select da.held_on, ev.title, a.name
  from public.dars_attendance_members m
  join public.dars_attendance da on da.id = m.report_id
  join public.events ev on ev.id = da.event_id
  left join public.dars_areas a on a.id = da.area_id
  where m.user_id = auth.uid() and (p_from is null or da.held_on >= p_from)
  order by da.held_on desc
  limit 100
$$;


--
-- Name: get_stats(date, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_stats(p_from date, p_to date) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r text := public.current_role_key();
  v_all boolean;
  v_area int;
  v_area_name text;
  v_members uuid[];
  v_weeks numeric;
  j_members jsonb; j_dars jsonb; j_events jsonb; j_meetings jsonb;
  j_tasks jsonb; j_card jsonb; j_trackers jsonb;
begin
  if r is null or r not in ('md', 'dg', 'representative', 'research_head', 'it_head', 'hr_head') then
    raise exception 'Only the MD, DG and heads can see statistics';
  end if;
  if p_to < p_from or p_to - p_from > 732 then raise exception 'Choose a valid period'; end if;
  v_all := r in ('md', 'dg');
  v_weeks := greatest(1, (p_to - p_from + 1) / 7.0);
  select a.id, a.name into v_area, v_area_name from public.dars_areas a where a.representative_id = auth.uid() limit 1;

  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_members
  from public.profiles p
  where p.approval_status = 'approved' and p.id <> auth.uid()
    and (v_all or p.supervisor_id = auth.uid()
         or (r = 'representative' and v_area is not null and p.area_id = v_area));

  -- members
  select jsonb_build_object(
    'total', cardinality(v_members),
    'pending', case when v_all then (select count(*) from public.profiles where approval_status = 'pending') end,
    'by_role', coalesce((select jsonb_agg(jsonb_build_object('label', x.label, 'n', x.n) order by x.rank_level)
        from (select mr.label, mr.rank_level, count(*) n from public.profiles p
              join public.managerial_roles mr on mr.role_key = p.role_key
              where p.id = any(v_members) group by mr.label, mr.rank_level) x), '[]'::jsonb),
    'by_tier', coalesce((select jsonb_agg(jsonb_build_object('label', initcap(x.tier), 'n', x.n) order by x.ord)
        from (select c.tier, count(*) n,
                     case c.tier when 'metal' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end ord
              from public.profiles p join public.cards c on c.id = p.card_id
              where p.id = any(v_members) group by c.tier) x), '[]'::jsonb),
    'joined', coalesce((select jsonb_agg(jsonb_build_object('label', to_char(g.m, 'Mon YYYY'), 'n', coalesce(c.n, 0)) order by g.m)
        from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') as g(m)
        left join (select date_trunc('month', p.created_at)::date mo, count(*) n
                   from public.profiles p where p.id = any(v_members) group by 1) c on c.mo = g.m::date), '[]'::jsonb),
    'by_area', case when v_all then coalesce((select jsonb_agg(jsonb_build_object('label', a.name,
          'n', (select count(*) from public.profiles p where p.area_id = a.id and p.approval_status = 'approved')) order by a.name)
        from public.dars_areas a where a.is_active), '[]'::jsonb) end
  ) into j_members;

  -- Dars attendance (the MD, DG and Representatives)
  if v_all or r = 'representative' then
    select jsonb_build_object(
      'held', (select count(*) from public.events e
                where e.event_type = 'dars' and e.status = 'scheduled' and e.starts_at < now()
                  and (e.starts_at at time zone 'Asia/Karachi')::date between p_from and p_to
                  and (v_all or e.area_id = v_area)),
      'reports', s.reports, 'total', s.total, 'avg_total', s.avg_total,
      'avg_committee', s.avg_c, 'avg_others', s.avg_o,
      'series', coalesce((select jsonb_agg(jsonb_build_object('label', to_char(x.held_on, 'DD Mon'), 'title', x.title,
            'area', x.area, 'committee', x.committee_count, 'others', x.others_count, 'total', x.total) order by x.held_on)
          from (select da.held_on, ev.title, a.name area, da.committee_count, da.others_count, da.total
                from public.dars_attendance da join public.events ev on ev.id = da.event_id
                left join public.dars_areas a on a.id = da.area_id
                where da.held_on between p_from and p_to and (v_all or da.area_id = v_area)
                order by da.held_on desc limit 12) x), '[]'::jsonb),
      'by_area', case when v_all then coalesce((select jsonb_agg(jsonb_build_object('label', y.area, 'n', y.avg_total, 'reports', y.reports) order by y.area)
          from (select a.name area, count(*) reports, round(avg(da.total), 1) avg_total
                from public.dars_attendance da join public.dars_areas a on a.id = da.area_id
                where da.held_on between p_from and p_to group by a.name) y), '[]'::jsonb) end
    ) into j_dars
    from (select count(*)::int reports, coalesce(sum(da.total), 0)::int total,
                 coalesce(round(avg(da.total), 1), 0) avg_total,
                 coalesce(round(avg(da.committee_count), 1), 0) avg_c,
                 coalesce(round(avg(da.others_count), 1), 0) avg_o
          from public.dars_attendance da
          where da.held_on between p_from and p_to and (v_all or da.area_id = v_area)) s;
  end if;

  -- events and workshops (registrations are the "coming" numbers)
  with ev as (
    select e.id, e.title, e.event_type, e.starts_at,
           (select count(*) from public.event_registrations er where er.event_id = e.id)::int reg
    from public.events e
    where e.status = 'scheduled'
      and (e.starts_at at time zone 'Asia/Karachi')::date between p_from and p_to
      and (v_all or e.created_by = auth.uid() or (r = 'representative' and v_area is not null and e.area_id = v_area))
  )
  select jsonb_build_object(
    'total', (select count(*) from ev),
    'registered', (select coalesce(sum(reg), 0) from ev),
    'avg_registered', (select coalesce(round(avg(reg), 1), 0) from ev),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('label', t.label, 'events', t.n, 'registered', t.reg, 'avg', t.av) order by t.label)
        from (select case event_type when 'dars' then 'Dars' when 'workshop' then 'Workshop'
                                     when 'technical_workshop' then 'Technical workshop'
                                     when 'collective_dawah' then 'Collective Dawah' else 'Special' end label,
                     count(*) n, sum(reg) reg, round(avg(reg), 1) av
              from ev group by 1) t), '[]'::jsonb),
    'series', coalesce((select jsonb_agg(jsonb_build_object('label', to_char(x.starts_at at time zone 'Asia/Karachi', 'DD Mon'),
          'title', x.title, 'type', x.event_type, 'registered', x.reg) order by x.starts_at)
        from (select * from ev order by starts_at desc limit 12) x), '[]'::jsonb)
  ) into j_events;

  -- meetings
  with mt as (
    select m.id, m.status from public.meetings m
    where (m.starts_at at time zone 'Asia/Karachi')::date between p_from and p_to
      and (v_all or m.created_by = auth.uid())
  )
  select jsonb_build_object(
    'scheduled', (select count(*) from mt where status = 'scheduled'),
    'cancelled', (select count(*) from mt where status = 'cancelled'),
    'coming',     (select count(*) from public.meeting_participants mp join mt on mt.id = mp.meeting_id where mp.response = 'coming'),
    'not_coming', (select count(*) from public.meeting_participants mp join mt on mt.id = mp.meeting_id where mp.response = 'not_coming'),
    'pending',    (select count(*) from public.meeting_participants mp join mt on mt.id = mp.meeting_id where mp.response = 'pending')
  ) into j_meetings;

  -- team tasks
  with t as (
    select ta.id from public.tasks ta
    where ta.state = 'active' and ta.created_at::date between p_from and p_to
      and (v_all or ta.created_by = auth.uid())
  )
  select jsonb_build_object(
    'tasks', (select count(*) from t),
    'given', count(a.*),
    'approved', count(*) filter (where a.status = 'approved'),
    'submitted', count(*) filter (where a.status = 'submitted'),
    'pending', count(*) filter (where a.status = 'pending'),
    'changes', count(*) filter (where a.status = 'changes_requested'),
    'rate', case when count(a.*) = 0 then 0 else round(100.0 * count(*) filter (where a.status = 'approved') / count(a.*)) end
  ) into j_tasks
  from public.task_assignees a join t on t.id = a.task_id;

  -- card tasks (MD, DG, HR Head)
  if r in ('md', 'dg', 'hr_head') then
    with t as (
      select ct.id from public.card_tasks ct
      where ct.state = 'active' and ct.created_at::date between p_from and p_to
    )
    select jsonb_build_object(
      'tasks', (select count(*) from t),
      'given', count(a.*),
      'approved', count(*) filter (where a.status = 'approved'),
      'submitted', count(*) filter (where a.status = 'submitted'),
      'pending', count(*) filter (where a.status = 'pending'),
      'changes', count(*) filter (where a.status = 'changes_requested'),
      'rate', case when count(a.*) = 0 then 0 else round(100.0 * count(*) filter (where a.status = 'approved') / count(a.*)) end
    ) into j_card
    from public.card_task_assignees a join t on t.id = a.task_id;
  end if;

  -- trackers of the members in scope
  select jsonb_build_object(
    'members', cardinality(v_members),
    'weeks', round(v_weeks, 1),
    'quran_days', (select count(*) from public.quran_days q where q.user_id = any(v_members) and q.day between p_from and p_to),
    'namaz', (select count(*) from public.namaz_log n where n.user_id = any(v_members) and n.day between p_from and p_to),
    'jamaat', (select count(*) from public.namaz_log n where n.user_id = any(v_members) and n.day between p_from and p_to and n.jamaat),
    'minutes', (select coalesce(sum(v.minutes), 0) from public.volunteer_entries v
                 where v.user_id = any(v_members) and v.kind = 'logged' and v.ended_at is not null
                   and v.started_at::date between p_from and p_to)
  ) into j_trackers;

  return jsonb_build_object(
    'scope', case when v_all then 'Everything'
                  when r = 'representative' then coalesce(v_area_name || ' area and committee', 'Your committee')
                  else 'Your committee and what you organised' end,
    'members', j_members, 'dars', j_dars, 'events', j_events, 'meetings', j_meetings,
    'tasks', j_tasks, 'card_tasks', j_card, 'trackers', j_trackers);
end $$;


--
-- Name: get_task_coassignees(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_task_coassignees(p_task bigint) RETURNS TABLE(full_name text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.full_name
  from public.task_assignees a
  join public.profiles p on p.id = a.user_id
  where a.task_id = p_task and a.user_id <> auth.uid()
    and (public.is_task_assignee(p_task) or public.can_review_task(p_task))
  order by p.full_name
$$;


--
-- Name: get_team_progress(date, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_team_progress(p_from date, p_to date) RETURNS TABLE(member_id uuid, member_name text, role_label text, q_days integer, n_prayers integer, n_jamaat integer, v_minutes integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r text := public.current_role_key();
begin
  if r is null or r not in ('md', 'representative', 'research_head', 'it_head', 'hr_head') then
    raise exception 'Only the MD and heads can see team progress';
  end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'Choose a valid period'; end if;

  return query
    select p.id, p.full_name, mr.label,
      (select count(*)::int from public.quran_days q where q.user_id = p.id and q.day between p_from and p_to),
      (select count(*)::int from public.namaz_log n where n.user_id = p.id and n.day between p_from and p_to),
      (select count(*)::int from public.namaz_log n where n.user_id = p.id and n.day between p_from and p_to and n.jamaat),
      (select coalesce(sum(v.minutes), 0)::int from public.volunteer_entries v
        where v.user_id = p.id and v.kind = 'logged' and v.ended_at is not null
          and v.started_at::date between p_from and p_to)
    from public.profiles p
    left join public.managerial_roles mr on mr.role_key = p.role_key
    where p.approval_status = 'approved' and p.id <> auth.uid()
      and ( r = 'md'
            or p.supervisor_id = auth.uid()
            or (r = 'representative' and p.area_id in
                  (select a.id from public.dars_areas a where a.representative_id = auth.uid())) )
    order by p.full_name;
end $$;


--
-- Name: grant_permission(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.grant_permission(p_user uuid, p_permission text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_md() then raise exception 'Only the MD can grant permissions'; end if;
  insert into public.extra_permissions (user_id, permission, granted_by)
  values (p_user, p_permission, auth.uid())
  on conflict do nothing;
  perform public.write_audit('permission_granted', p_user,
    jsonb_build_object('permission', p_permission));
end $$;


--
-- Name: guard_area_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_area_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_md()
     and new.representative_id is distinct from old.representative_id then
    raise exception 'Only the MD can change the area Representative';
  end if;
  return new;
end $$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_card int;
begin
  begin
    v_card := nullif(new.raw_user_meta_data ->> 'requested_card_id', '')::int;
  exception when others then
    v_card := null;
  end;
  if v_card is not null
     and not exists (select 1 from public.cards where id = v_card and is_active) then
    v_card := null;
  end if;

  insert into public.profiles (id, full_name, email, phone, requested_card_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    coalesce(nullif(new.phone, ''), new.raw_user_meta_data ->> 'phone'),
    v_card
  );
  return new;
end $$;


--
-- Name: has_permission(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_permission(p_permission text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_md()
      or exists (
        select 1
        from public.extra_permissions ep
        join public.profiles pr on pr.id = ep.user_id
        where ep.user_id = auth.uid()
          and ep.permission = p_permission
          and pr.approval_status = 'approved')
$$;


--
-- Name: is_approved(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_approved() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.current_role_key() is not null
$$;


--
-- Name: is_card_task_assignee(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_card_task_assignee(p_task bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.card_task_assignees where task_id = p_task and user_id = auth.uid())
$$;


--
-- Name: is_card_task_creator(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_card_task_creator(p_task bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.card_tasks where id = p_task and created_by = auth.uid())
$$;


--
-- Name: is_md(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_md() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(public.current_role_key() = 'md', false)
$$;


--
-- Name: is_meeting_creator(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_meeting_creator(p_meeting bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.meetings where id = p_meeting and created_by = auth.uid())
$$;


--
-- Name: is_meeting_participant(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_meeting_participant(p_meeting bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.meeting_participants
                 where meeting_id = p_meeting and user_id = auth.uid())
$$;


--
-- Name: is_task_assignee(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_task_assignee(p_task bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.task_assignees where task_id = p_task and user_id = auth.uid())
$$;


--
-- Name: is_task_creator(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_task_creator(p_task bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.tasks where id = p_task and created_by = auth.uid())
$$;


--
-- Name: list_committees(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_committees() RETURNS TABLE(head_id uuid, head_name text, head_role_key text, head_role_label text, committee_name text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_md() then raise exception 'Only the MD can list committees'; end if;
  return query
    select h.id, h.full_name, h.role_key, r.label,
      case h.role_key
        when 'representative' then coalesce(
          (select a.name from public.dars_areas a where a.representative_id = h.id order by a.id limit 1)
            || ' committee', h.full_name || ' committee')
        when 'research_head' then 'Research committee'
        when 'it_head'       then 'IT committee'
        when 'hr_head'       then 'HR committee'
      end
    from public.profiles h
    join public.managerial_roles r on r.role_key = h.role_key
    where h.approval_status = 'approved'
      and h.role_key in ('representative', 'research_head', 'it_head', 'hr_head')
    order by 5, 2;
end $$;


--
-- Name: list_meeting_targets(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_meeting_targets() RETURNS TABLE(target_id uuid, target_name text, role_label text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id, p.full_name, r.label
  from public.profiles p join public.managerial_roles r on r.role_key = p.role_key
  where p.approval_status = 'approved' and p.id <> auth.uid()
    and public.current_role_key() in ('representative', 'research_head', 'it_head', 'hr_head', 'dg')
    and (p.role_key = 'md' or (p.role_key = 'dg' and public.current_role_key() <> 'dg'))
  order by (p.role_key = 'md') desc, p.full_name
$$;


--
-- Name: log_volunteer_hours(timestamp with time zone, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_volunteer_hours(p_started_at timestamp with time zone, p_minutes integer, p_note text DEFAULT NULL::text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id bigint;
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Enter between 1 minute and 24 hours'; end if;
  if p_started_at > now() + interval '1 hour' then raise exception 'That time has not come yet. Use "Plan hours" instead'; end if;
  if p_started_at < now() - interval '31 days' then raise exception 'You can add hours from the last 30 days'; end if;
  insert into public.volunteer_entries (user_id, kind, started_at, ended_at, minutes, note)
  values (auth.uid(), 'logged', p_started_at, p_started_at + make_interval(mins => p_minutes), p_minutes, nullif(trim(p_note), ''))
  returning id into v_id;
  return v_id;
end $$;


--
-- Name: mark_card_task_seen(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_card_task_seen(p_task bigint) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update public.card_task_assignees set giver_seen = true
   where task_id = p_task and giver_seen = false and public.is_card_task_creator(p_task);
$$;


--
-- Name: mark_task_seen(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_task_seen(p_task bigint) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update public.task_assignees set giver_seen = true
   where task_id = p_task and giver_seen = false and public.is_task_creator(p_task);
$$;


--
-- Name: my_supervisor_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_supervisor_id() RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select supervisor_id from public.profiles where id = auth.uid()
$$;


--
-- Name: place_in_team(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.place_in_team(p_member uuid, p_head uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m public.profiles%rowtype; h public.profiles%rowtype;
begin
  select * into m from public.profiles where id = p_member;
  if not found then raise exception 'Member not found'; end if;
  if m.approval_status <> 'approved'
     or m.role_key not in ('committee', 'trainee', 'hr_member') then
    raise exception 'Only Committee, Trainee or HR Member roles are placed in a committee';
  end if;

  if p_head is null then
    update public.profiles set supervisor_id = null where id = p_member;
    perform public.write_audit('team_removed', p_member, '{}'::jsonb);
    return;
  end if;

  select * into h from public.profiles where id = p_head and approval_status = 'approved';
  if not found or h.role_key not in ('representative', 'research_head', 'it_head', 'hr_head') then
    raise exception 'Choose a Representative or a department head';
  end if;
  if m.role_key = 'trainee' and h.role_key <> 'representative' then
    raise exception 'A Trainee works under a Representative';
  end if;
  if m.role_key = 'hr_member' and h.role_key <> 'hr_head' then
    raise exception 'An HR Member works under the HR Head';
  end if;
  if m.role_key = 'committee' and h.role_key = 'hr_head' then
    raise exception 'Committee members follow a Representative, Research Head or IT Head';
  end if;

  update public.profiles set supervisor_id = p_head where id = p_member;
  perform public.write_audit('team_assigned', p_member, jsonb_build_object('head_name', h.full_name));
end $$;


--
-- Name: plan_volunteer_hours(timestamp with time zone, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.plan_volunteer_hours(p_starts_at timestamp with time zone, p_minutes integer, p_note text DEFAULT NULL::text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id bigint;
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Enter between 1 minute and 24 hours'; end if;
  if p_starts_at < now() - interval '1 minute' then raise exception 'Choose a time in the future'; end if;
  insert into public.volunteer_entries (user_id, kind, started_at, ended_at, minutes, note)
  values (auth.uid(), 'planned', p_starts_at, p_starts_at + make_interval(mins => p_minutes), p_minutes, nullif(trim(p_note), ''))
  returning id into v_id;
  return v_id;
end $$;


--
-- Name: register_for_event(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.register_for_event(p_event bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare e public.events%rowtype;
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  select * into e from public.events where id = p_event;
  if not found then raise exception 'Event not found'; end if;
  if e.status <> 'scheduled' then raise exception 'This event was cancelled'; end if;
  if e.starts_at < now() then raise exception 'This event has already started'; end if;
  insert into public.event_registrations (event_id, user_id)
  values (p_event, auth.uid())
  on conflict do nothing;
end $$;


--
-- Name: reject_user(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reject_user(p_user uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.has_permission('approve_users') then
    raise exception 'You are not allowed to reject users';
  end if;
  update public.profiles
     set approval_status = 'rejected', role_key = null, card_id = null
   where id = p_user and role_key is distinct from 'md';
  if not found then raise exception 'User not found or cannot be rejected'; end if;
  perform public.write_audit('user_rejected', p_user, '{}'::jsonb);
end $$;


--
-- Name: remove_area_representative(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_area_representative(p_area integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_name text; v_rep uuid;
begin
  if not public.is_md() then raise exception 'Only the MD can remove a Representative'; end if;
  select name, representative_id into v_name, v_rep from public.dars_areas where id = p_area;
  if not found then raise exception 'Area not found'; end if;
  update public.dars_areas set representative_id = null where id = p_area;
  if v_rep is not null then
    perform public.write_audit('area_representative_removed', v_rep, jsonb_build_object('area', v_name));
  end if;
end $$;


--
-- Name: rep_after_role_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rep_after_role_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if old.role_key = 'representative' and new.role_key is distinct from 'representative' then
    update public.dars_areas set representative_id = null where representative_id = new.id;
  end if;
  return null;
end $$;


--
-- Name: request_card_change(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_card_change(p_card integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare me public.profiles%rowtype;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found or me.approval_status <> 'approved' then
    raise exception 'Your account is not approved yet';
  end if;
  if not exists (select 1 from public.cards where id = p_card and is_active) then
    raise exception 'Unknown or inactive card';
  end if;
  if p_card is not distinct from me.card_id then
    raise exception 'You already have this card';
  end if;
  if exists (select 1 from public.card_change_requests
             where user_id = me.id and status = 'pending') then
    raise exception 'You already have a pending card request';
  end if;
  if me.card_changed_at is not null
     and me.card_changed_at > now() - interval '7 days' then
    raise exception 'You can request a card change 7 days after your last change';
  end if;
  insert into public.card_change_requests (user_id, requested_card_id)
  values (me.id, p_card);
  perform public.write_audit('card_change_requested', me.id,
    jsonb_build_object('card_id', p_card));
end $$;


--
-- Name: request_meeting(text, timestamp with time zone, text, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_meeting(p_title text, p_expected_at timestamp with time zone, p_reason text DEFAULT NULL::text, p_urgency integer DEFAULT 3, p_target uuid DEFAULT NULL::uuid) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r text := public.current_role_key(); v_target uuid; v_name text; v_id bigint;
begin
  if r is null then raise exception 'Your account is not approved'; end if;
  if r in ('dg', 'representative', 'research_head', 'it_head', 'hr_head') then
    if p_target is not null then
      -- heads and Representatives may ask the MD or a DG; the DG asks the MD
      select id into v_target from public.profiles
       where id = p_target and approval_status = 'approved' and id <> auth.uid()
         and (role_key = 'md' or (role_key = 'dg' and r <> 'dg'));
      if v_target is null then raise exception 'You can only request a meeting with the MD or a DG'; end if;
    else
      select id into v_target from public.profiles where role_key = 'md' and approval_status = 'approved' limit 1;
    end if;
  elsif r = 'general_member' then
    select a.representative_id into v_target
      from public.profiles p join public.dars_areas a on a.id = p.area_id where p.id = auth.uid();
    if v_target is null then
      raise exception 'Choose your Dars area first, and make sure it has a Representative';
    end if;
  elsif r in ('committee', 'trainee', 'hr_member') then
    select supervisor_id into v_target from public.profiles where id = auth.uid();
    if v_target is null then raise exception 'You have not been placed in a committee yet'; end if;
  else
    raise exception 'Your role cannot request a meeting';
  end if;
  if v_target is null then raise exception 'There is no one to send this request to yet'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_expected_at < now() - interval '1 minute' then raise exception 'Choose a time in the future'; end if;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.meeting_requests (requested_by, requester_name, target_id, title, reason, urgency, expected_at)
  values (auth.uid(), v_name, v_target, trim(p_title), p_reason,
          greatest(0, least(coalesce(p_urgency, 3), 5)), p_expected_at)
  returning id into v_id;
  return v_id;
end $$;


--
-- Name: request_role_change(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_role_change(p_user uuid, p_role text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if public.current_role_key() is distinct from 'hr_head' then
    raise exception 'Only the HR Head can request role changes';
  end if;
  if p_role = 'md' then raise exception 'The MD role cannot be requested'; end if;
  if not exists (select 1 from public.managerial_roles where role_key = p_role) then
    raise exception 'Unknown role: %', p_role;
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'User not found';
  end if;
  insert into public.role_change_requests (target_user_id, requested_role, requested_by)
  values (p_user, p_role, auth.uid());
  perform public.write_audit('role_change_requested', p_user,
    jsonb_build_object('role', p_role));
end $$;


--
-- Name: respond_to_meeting(bigint, text, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.respond_to_meeting(p_meeting bigint, p_response text, p_reason text DEFAULT NULL::text, p_suggested_at timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m public.meetings%rowtype;
begin
  if p_response not in ('coming', 'not_coming') then raise exception 'Choose coming or not coming'; end if;
  select * into m from public.meetings where id = p_meeting;
  if not found then raise exception 'Meeting not found'; end if;
  if m.status <> 'scheduled' then raise exception 'This meeting was cancelled'; end if;
  if m.starts_at < now() then raise exception 'This meeting has already started'; end if;

  update public.meeting_participants
     set response = p_response,
         reason = case when p_response = 'not_coming' then nullif(trim(p_reason), '') else null end,
         suggested_at = case when p_response = 'not_coming' then p_suggested_at else null end,
         responded_at = now()
   where meeting_id = p_meeting and user_id = auth.uid();
  if not found then raise exception 'You are not invited to this meeting'; end if;
end $$;


--
-- Name: review_card_task(bigint, uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.review_card_task(p_task bigint, p_user uuid, p_approve boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.can_review_card_tasks() then
    raise exception 'Only the MD and the HR Head can approve card tasks';
  end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then raise exception 'Tell them what to change'; end if;
  update public.card_task_assignees
     set status = case when p_approve then 'approved' else 'changes_requested' end,
         review_note = nullif(trim(p_note), ''), reviewed_at = now()
   where task_id = p_task and user_id = p_user and status = 'submitted';
  if not found then raise exception 'Nothing to review for this person'; end if;
end $$;


--
-- Name: review_task(bigint, uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.review_task(p_task bigint, p_user uuid, p_approve boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.can_review_task(p_task) then raise exception 'You are not allowed to review this task'; end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then
    raise exception 'Tell them what to change';
  end if;
  update public.task_assignees
     set status = case when p_approve then 'approved' else 'changes_requested' end,
         review_note = nullif(trim(p_note), ''), reviewed_at = now()
   where task_id = p_task and user_id = p_user and status = 'submitted';
  if not found then raise exception 'Nothing to review for this person'; end if;
end $$;


--
-- Name: revoke_permission(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revoke_permission(p_user uuid, p_permission text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_md() then raise exception 'Only the MD can revoke permissions'; end if;
  delete from public.extra_permissions
   where user_id = p_user and permission = p_permission;
  perform public.write_audit('permission_revoked', p_user,
    jsonb_build_object('permission', p_permission));
end $$;


--
-- Name: save_goals(integer, integer, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_goals(p_quran_days integer, p_namaz integer, p_period text, p_minutes integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if p_quran_days not between 1 and 7 then raise exception 'The Quran goal is 1 to 7 days a week'; end if;
  if p_namaz not between 1 and 14 then raise exception 'The Namaz goal is 1 to 14 prayers a week'; end if;
  if p_period not in ('weekly', 'monthly') then raise exception 'Choose weekly or monthly'; end if;
  if p_minutes not between 0 and 20000 then raise exception 'Enter a sensible number of hours'; end if;
  insert into public.tracker_goals (user_id, quran_days_per_week, namaz_per_week, volunteer_period, volunteer_minutes, updated_at)
  values (auth.uid(), p_quran_days, p_namaz, p_period, p_minutes, now())
  on conflict (user_id) do update
    set quran_days_per_week = excluded.quran_days_per_week, namaz_per_week = excluded.namaz_per_week,
        volunteer_period = excluded.volunteer_period, volunteer_minutes = excluded.volunteer_minutes,
        updated_at = now();
end $$;


--
-- Name: search_people(text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.search_people(p_role text DEFAULT NULL::text, p_query text DEFAULT NULL::text, p_limit integer DEFAULT 30) RETURNS TABLE(person_id uuid, full_name text, role_key text, role_label text, area_name text, committee_label text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r text := public.current_role_key();
  heads text[] := array['representative', 'research_head', 'it_head', 'hr_head'];
  q text := lower(trim(coalesce(p_query, '')));
begin
  if r not in ('md', 'dg', 'hr_head', 'hr_member') then
    raise exception 'Only the MD, DG or HR can search members';
  end if;
  if r = 'dg' and p_role is not null and not (p_role = any(heads)) then
    raise exception 'The DG can choose heads only';
  end if;

  return query
    select p.id, p.full_name, p.role_key, mr.label, a.name, public.committee_label_of(p.id)
    from public.profiles p
    left join public.managerial_roles mr on mr.role_key = p.role_key
    left join public.dars_areas a on a.id = p.area_id
    where p.approval_status = 'approved'
      and p.id <> auth.uid()
      and (p_role is null or p.role_key = p_role)
      and (r in ('md', 'hr_head', 'hr_member') or p.role_key = any(heads))
      and (q = '' or position(q in lower(p.full_name)) > 0)
    order by p.full_name
    limit greatest(1, least(coalesce(p_limit, 30), 100));
end $$;


--
-- Name: set_my_area(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_my_area(p_area integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if not exists (select 1 from public.dars_areas where id = p_area and is_active) then
    raise exception 'Area not found';
  end if;
  update public.profiles set area_id = p_area where id = auth.uid();
end $$;


--
-- Name: set_namaz(date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_namaz(p_day date, p_prayer text, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if p_prayer not in ('fajr', 'isha') then raise exception 'Choose Fajr or Isha'; end if;
  if p_status not in ('none', 'alone', 'jamaat') then raise exception 'Unknown status'; end if;
  if not public.tracker_day_ok(p_day) then raise exception 'You can mark days from the last 30 days, up to today'; end if;
  if p_status = 'none' then
    delete from public.namaz_log where user_id = auth.uid() and day = p_day and prayer = p_prayer;
  else
    insert into public.namaz_log (user_id, day, prayer, jamaat)
    values (auth.uid(), p_day, p_prayer, p_status = 'jamaat')
    on conflict (user_id, day, prayer) do update set jamaat = excluded.jamaat;
  end if;
end $$;


--
-- Name: set_quran_day(date, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_quran_day(p_day date, p_read boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if not public.tracker_day_ok(p_day) then raise exception 'You can mark days from the last 30 days, up to today'; end if;
  if p_read then
    insert into public.quran_days (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
  else
    delete from public.quran_days where user_id = auth.uid() and day = p_day;
  end if;
end $$;


--
-- Name: set_user_card(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_user_card(p_user uuid, p_card integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_old int;
begin
  if not public.has_permission('assign_cards') then
    raise exception 'You are not allowed to change cards';
  end if;
  if not exists (select 1 from public.cards where id = p_card and is_active) then
    raise exception 'Unknown or inactive card';
  end if;
  select card_id into v_old from public.profiles where id = p_user;
  if not found then raise exception 'User not found'; end if;

  update public.profiles set card_id = p_card, card_changed_at = now() where id = p_user;
  perform public.write_audit('card_changed', p_user,
    jsonb_build_object('from', v_old, 'to', p_card));
end $$;


--
-- Name: set_user_role(uuid, text, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_user_role(p_user uuid, p_role text, p_head uuid DEFAULT NULL::uuid, p_area integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_old text;
begin
  if not exists (select 1 from public.managerial_roles where role_key = p_role) then
    raise exception 'Unknown role: %', p_role;
  end if;
  select role_key into v_old from public.profiles where id = p_user;
  if not found then raise exception 'User not found'; end if;

  if not public.is_md() then
    if not public.has_permission('assign_roles') then
      raise exception 'You are not allowed to assign roles';
    end if;
    if p_role = 'md' or v_old = 'md' then
      raise exception 'Only the MD can change the MD role';
    end if;
  end if;

  if v_old = 'md' and p_role <> 'md'
     and (select count(*) from public.profiles
          where role_key = 'md' and approval_status = 'approved') <= 1 then
    raise exception 'The last MD account cannot be changed';
  end if;

  update public.profiles set role_key = p_role where id = p_user;
  perform public.write_audit('role_changed', p_user,
    jsonb_build_object('from', v_old, 'to', p_role));

  if p_head is not null then
    if not public.is_md() then raise exception 'Only the MD can place people in a committee'; end if;
    perform public.place_in_team(p_user, p_head);
  end if;

  if p_area is not null then
    if not public.is_md() then raise exception 'Only the MD can choose the area'; end if;
    if p_role <> 'representative' then raise exception 'An area is only for a Representative'; end if;
    perform public.assign_area_representative(p_area, p_user, false);
  end if;
end $$;


--
-- Name: start_volunteer_timer(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_volunteer_timer(p_note text DEFAULT NULL::text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id bigint;
begin
  if not public.is_approved() then raise exception 'Your account is not approved'; end if;
  if exists (select 1 from public.volunteer_entries
             where user_id = auth.uid() and kind = 'logged' and ended_at is null) then
    raise exception 'A timer is already running';
  end if;
  insert into public.volunteer_entries (user_id, kind, started_at, note)
  values (auth.uid(), 'logged', now(), nullif(trim(p_note), ''))
  returning id into v_id;
  return v_id;
end $$;


--
-- Name: stop_volunteer_timer(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stop_volunteer_timer(p_note text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare e public.volunteer_entries%rowtype; v_min int;
begin
  select * into e from public.volunteer_entries
   where user_id = auth.uid() and kind = 'logged' and ended_at is null for update;
  if not found then raise exception 'No timer is running'; end if;
  v_min := greatest(1, least(1440, round(extract(epoch from (now() - e.started_at)) / 60)::int));
  update public.volunteer_entries
     set ended_at = now(), minutes = v_min, note = coalesce(nullif(trim(p_note), ''), note)
   where id = e.id;
  return v_min;
end $$;


--
-- Name: submit_card_task(bigint, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_card_task(p_task bigint, p_note text DEFAULT NULL::text, p_link text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t public.card_tasks%rowtype; a public.card_task_assignees%rowtype;
begin
  select * into t from public.card_tasks where id = p_task;
  if not found or t.state <> 'active' then raise exception 'This task is not open'; end if;
  select * into a from public.card_task_assignees where task_id = p_task and user_id = auth.uid();
  if not found then raise exception 'This task was not given to you'; end if;
  if a.status not in ('pending', 'changes_requested') then raise exception 'You have already handed this task in'; end if;
  if t.task_type <> 'physical' and coalesce(trim(p_note), '') = '' and coalesce(trim(p_link), '') = '' then
    raise exception 'Add a short note or a link to your work';
  end if;
  update public.card_task_assignees
     set status = case when t.requires_approval then 'submitted' else 'approved' end,
         submission_note = nullif(trim(p_note), ''), submission_link = nullif(trim(p_link), ''),
         submitted_at = now(), review_note = null, reviewed_at = null,
         giver_seen = t.requires_approval
   where task_id = p_task and user_id = auth.uid();
end $$;


--
-- Name: submit_dars_attendance(bigint, integer, uuid[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_dars_attendance(p_event bigint, p_others integer, p_present uuid[] DEFAULT NULL::uuid[], p_note text DEFAULT NULL::text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r text := public.current_role_key();
  e public.events%rowtype; v_rep uuid; v_ids uuid[]; v_report bigint; v_name text;
begin
  if r not in ('representative', 'md') then
    raise exception 'Only the Representative of the area can report Dars attendance';
  end if;
  select * into e from public.events where id = p_event;
  if not found or e.event_type <> 'dars' or e.area_id is null then raise exception 'Choose a Dars event'; end if;
  if e.status <> 'scheduled' then raise exception 'This Dars was cancelled'; end if;
  if e.starts_at > now() then raise exception 'You can report attendance once the Dars has started'; end if;
  select representative_id into v_rep from public.dars_areas where id = e.area_id;
  if r = 'representative' and v_rep is distinct from auth.uid() then
    raise exception 'You are not the Representative of this area';
  end if;
  if p_others is null or p_others < 0 or p_others > 5000 then
    raise exception 'Enter how many others came (0 or more)';
  end if;

  select array_agg(distinct x) into v_ids from unnest(coalesce(p_present, '{}'::uuid[])) as x;
  if v_ids is not null and (select count(*) from public.profiles
       where id = any(v_ids) and approval_status = 'approved' and (r = 'md' or supervisor_id = auth.uid()))
     <> cardinality(v_ids) then
    raise exception 'You can only mark members of your own committee';
  end if;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.dars_attendance (event_id, area_id, held_on, others_count, committee_count, note, submitted_by, submitter_name)
  values (p_event, e.area_id, (e.starts_at at time zone 'Asia/Karachi')::date, p_others,
          coalesce(cardinality(v_ids), 0), nullif(trim(p_note), ''), auth.uid(), v_name)
  on conflict (event_id) do update
    set others_count = excluded.others_count, committee_count = excluded.committee_count,
        note = excluded.note, submitted_by = excluded.submitted_by,
        submitter_name = excluded.submitter_name, updated_at = now()
  returning id into v_report;

  delete from public.dars_attendance_members where report_id = v_report;
  if v_ids is not null then
    insert into public.dars_attendance_members (report_id, user_id) select v_report, x from unnest(v_ids) as x;
  end if;
  return v_report;
end $$;


--
-- Name: submit_task(bigint, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_task(p_task bigint, p_note text DEFAULT NULL::text, p_link text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t public.tasks%rowtype; a public.task_assignees%rowtype;
begin
  select * into t from public.tasks where id = p_task;
  if not found or t.state <> 'active' then raise exception 'This task is not open'; end if;
  select * into a from public.task_assignees where task_id = p_task and user_id = auth.uid();
  if not found then raise exception 'This task was not given to you'; end if;
  if a.status not in ('pending', 'changes_requested') then
    raise exception 'You have already handed this task in';
  end if;
  if t.task_type <> 'physical' and coalesce(trim(p_note), '') = '' and coalesce(trim(p_link), '') = '' then
    raise exception 'Add a short note or a link to your work';
  end if;

  update public.task_assignees
     set status = case when t.requires_approval then 'submitted' else 'approved' end,
         submission_note = nullif(trim(p_note), ''), submission_link = nullif(trim(p_link), ''),
         submitted_at = now(), review_note = null, reviewed_at = null,
         giver_seen = t.requires_approval   -- a task marked done without approval shows as new to the giver
   where task_id = p_task and user_id = auth.uid();
end $$;


--
-- Name: team_after_role_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.team_after_role_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- a head who loses the head role leaves their team without a head
  if old.role_key in ('representative', 'research_head', 'it_head', 'hr_head')
     and new.role_key is distinct from old.role_key then
    update public.profiles set supervisor_id = null where supervisor_id = new.id;
  end if;
  return null;
end $$;


--
-- Name: team_before_role_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.team_before_role_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- a person who is no longer Committee / Trainee / HR Member follows nobody
  if new.role_key is distinct from old.role_key
     and coalesce(new.role_key, '') not in ('committee', 'trainee', 'hr_member') then
    new.supervisor_id := null;
  end if;
  return new;
end $$;


--
-- Name: tracker_day_ok(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tracker_day_ok(p_day date) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
  -- a day from the last 30 days up to tomorrow (covers time zones ahead of UTC)
  select p_day between (now() at time zone 'utc')::date - 30 and (now() at time zone 'utc')::date + 1
$$;


--
-- Name: unregister_from_event(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.unregister_from_event(p_event bigint) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from public.event_registrations where event_id = p_event and user_id = auth.uid();
$$;


--
-- Name: update_card_task(bigint, text, text, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_card_task(p_task bigint, p_title text, p_description text DEFAULT NULL::text, p_priority text DEFAULT 'medium'::text, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t public.card_tasks%rowtype;
begin
  select * into t from public.card_tasks where id = p_task;
  if not found then raise exception 'Task not found'; end if;
  if not (public.can_review_card_tasks() or t.created_by = auth.uid()) then
    raise exception 'You are not allowed to change this task';
  end if;
  if t.state = 'cancelled' then raise exception 'This task was cancelled'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_priority not in ('low','medium','high','urgent') then raise exception 'Unknown priority'; end if;
  update public.card_tasks set title = trim(p_title), description = p_description,
         priority = p_priority, due_at = p_due_at, updated_at = now() where id = p_task;
end $$;


--
-- Name: update_event(bigint, text, timestamp with time zone, text, timestamp with time zone, text, text, text, text, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_event(p_event bigint, p_title text, p_starts_at timestamp with time zone, p_description text DEFAULT NULL::text, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_location text DEFAULT NULL::text, p_map_link text DEFAULT NULL::text, p_contact_phone text DEFAULT NULL::text, p_speaker text DEFAULT NULL::text, p_fee_text text DEFAULT NULL::text, p_is_compulsory boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare e public.events%rowtype;
begin
  select * into e from public.events where id = p_event;
  if not found then raise exception 'Event not found'; end if;
  if e.status = 'cancelled' then raise exception 'This event was cancelled'; end if;
  if not (public.is_md()
          or (e.created_by = auth.uid() and public.can_post_event(e.event_type, e.area_id))) then
    raise exception 'You are not allowed to change this event';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;

  update public.events
     set title = trim(p_title), starts_at = p_starts_at, description = p_description,
         ends_at = p_ends_at, location = p_location, map_link = p_map_link,
         contact_phone = p_contact_phone, speaker = p_speaker, fee_text = p_fee_text,
         is_compulsory = coalesce(p_is_compulsory, false), updated_at = now()
   where id = p_event;
end $$;


--
-- Name: update_meeting(bigint, text, timestamp with time zone, text, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_meeting(p_meeting bigint, p_title text, p_starts_at timestamp with time zone, p_agenda text DEFAULT NULL::text, p_location text DEFAULT NULL::text, p_is_mandatory boolean DEFAULT true) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m public.meetings%rowtype;
begin
  select * into m from public.meetings where id = p_meeting;
  if not found then raise exception 'Meeting not found'; end if;
  if not (public.is_md() or m.created_by = auth.uid()) then
    raise exception 'You are not allowed to change this meeting';
  end if;
  if m.status = 'cancelled' then raise exception 'This meeting was cancelled'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;

  update public.meetings
     set title = trim(p_title), agenda = p_agenda, starts_at = p_starts_at,
         location = p_location, is_mandatory = coalesce(p_is_mandatory, true), updated_at = now()
   where id = p_meeting;

  if p_starts_at is distinct from m.starts_at then
    update public.meeting_participants
       set response = 'pending', reason = null, suggested_at = null, responded_at = null
     where meeting_id = p_meeting;
  end if;
end $$;


--
-- Name: update_task(bigint, text, text, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_task(p_task bigint, p_title text, p_description text DEFAULT NULL::text, p_priority text DEFAULT 'medium'::text, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task;
  if not found then raise exception 'Task not found'; end if;
  if not (public.is_md() or t.created_by = auth.uid()) then raise exception 'You are not allowed to change this task'; end if;
  if t.state = 'cancelled' then raise exception 'This task was cancelled'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Enter a title'; end if;
  if p_priority not in ('low','medium','high','urgent') then raise exception 'Unknown priority'; end if;
  update public.tasks
     set title = trim(p_title), description = p_description, priority = p_priority,
         due_at = p_due_at, updated_at = now()
   where id = p_task;
end $$;


--
-- Name: write_audit(text, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.write_audit(p_action text, p_target uuid, p_details jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  insert into public.audit_log (actor_id, action, target_user_id, details)
  values (auth.uid(), p_action, p_target, coalesce(p_details, '{}'::jsonb));
$$;




--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    actor_id uuid,
    action text NOT NULL,
    target_user_id uuid,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: card_change_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_change_requests (
    id bigint NOT NULL,
    user_id uuid NOT NULL,
    requested_card_id integer NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    remarks text,
    CONSTRAINT card_change_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);


--
-- Name: card_change_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.card_change_requests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.card_change_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: card_task_assignees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_task_assignees (
    task_id bigint NOT NULL,
    user_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    submission_note text,
    submission_link text,
    submitted_at timestamp with time zone,
    review_note text,
    reviewed_at timestamp with time zone,
    giver_seen boolean DEFAULT true NOT NULL,
    CONSTRAINT card_task_assignees_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'submitted'::text, 'approved'::text, 'changes_requested'::text])))
);


--
-- Name: card_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_tasks (
    id bigint NOT NULL,
    title text NOT NULL,
    description text,
    task_type text DEFAULT 'other'::text NOT NULL,
    priority text DEFAULT 'medium'::text NOT NULL,
    due_at timestamp with time zone,
    requires_approval boolean DEFAULT true NOT NULL,
    state text DEFAULT 'active'::text NOT NULL,
    target_kind text NOT NULL,
    target_card_id integer,
    target_tier text,
    creator_name text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT card_tasks_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT card_tasks_state_check CHECK ((state = ANY (ARRAY['active'::text, 'cancelled'::text]))),
    CONSTRAINT card_tasks_target_kind_check CHECK ((target_kind = ANY (ARRAY['card'::text, 'tier'::text, 'people'::text]))),
    CONSTRAINT card_tasks_target_tier_check CHECK ((target_tier = ANY (ARRAY['metal'::text, 'silver'::text, 'gold'::text, 'diamond'::text]))),
    CONSTRAINT card_tasks_task_type_check CHECK ((task_type = ANY (ARRAY['physical'::text, 'research'::text, 'report'::text, 'technical'::text, 'other'::text]))),
    CONSTRAINT card_tasks_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0))
);


--
-- Name: card_tasks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.card_tasks ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.card_tasks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cards (
    id integer NOT NULL,
    tier text NOT NULL,
    level text NOT NULL,
    label text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT cards_level_check CHECK ((level = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text]))),
    CONSTRAINT cards_tier_check CHECK ((tier = ANY (ARRAY['metal'::text, 'silver'::text, 'gold'::text, 'diamond'::text])))
);


--
-- Name: cards_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.cards ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.cards_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: dars_areas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dars_areas (
    id integer NOT NULL,
    name text NOT NULL,
    dars_type text DEFAULT 'weekly'::text NOT NULL,
    schedule_text text,
    start_date date,
    location text,
    map_link text,
    contact_name text,
    contact_phone text,
    dars_plan text,
    representative_id uuid,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT dars_areas_dars_type_check CHECK ((dars_type = ANY (ARRAY['weekly'::text, 'biweekly'::text, 'monthly'::text])))
);


--
-- Name: dars_areas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.dars_areas ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.dars_areas_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: dars_attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dars_attendance (
    id bigint NOT NULL,
    event_id bigint NOT NULL,
    area_id integer,
    held_on date NOT NULL,
    others_count integer DEFAULT 0 NOT NULL,
    committee_count integer DEFAULT 0 NOT NULL,
    total integer GENERATED ALWAYS AS ((others_count + committee_count)) STORED,
    note text,
    submitted_by uuid,
    submitter_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT dars_attendance_committee_count_check CHECK ((committee_count >= 0)),
    CONSTRAINT dars_attendance_others_count_check CHECK (((others_count >= 0) AND (others_count <= 5000)))
);


--
-- Name: dars_attendance_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.dars_attendance ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.dars_attendance_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: dars_attendance_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dars_attendance_members (
    report_id bigint NOT NULL,
    user_id uuid NOT NULL
);


--
-- Name: event_registrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_registrations (
    event_id bigint NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id bigint NOT NULL,
    event_type text NOT NULL,
    title text NOT NULL,
    description text,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone,
    location text,
    map_link text,
    contact_phone text,
    speaker text,
    fee_text text,
    area_id integer,
    is_compulsory boolean DEFAULT false NOT NULL,
    status text DEFAULT 'scheduled'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT events_event_type_check CHECK ((event_type = ANY (ARRAY['dars'::text, 'workshop'::text, 'technical_workshop'::text, 'collective_dawah'::text, 'special'::text]))),
    CONSTRAINT events_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'cancelled'::text])))
);


--
-- Name: events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: extra_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.extra_permissions (
    user_id uuid NOT NULL,
    permission text NOT NULL,
    granted_by uuid,
    granted_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT extra_permissions_permission_check CHECK ((permission = ANY (ARRAY['approve_users'::text, 'assign_roles'::text, 'assign_cards'::text, 'assign_card_tasks'::text, 'generate_reports'::text, 'view_all_members'::text])))
);


--
-- Name: goal_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.goal_templates (
    id bigint NOT NULL,
    name text NOT NULL,
    period text NOT NULL,
    minutes integer NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT goal_templates_minutes_check CHECK (((minutes >= 1) AND (minutes <= 20000))),
    CONSTRAINT goal_templates_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT goal_templates_period_check CHECK ((period = ANY (ARRAY['weekly'::text, 'monthly'::text])))
);


--
-- Name: goal_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.goal_templates ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.goal_templates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: managerial_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.managerial_roles (
    role_key text NOT NULL,
    label text NOT NULL,
    rank_level integer NOT NULL,
    description text
);


--
-- Name: meeting_participants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_participants (
    meeting_id bigint NOT NULL,
    user_id uuid NOT NULL,
    response text DEFAULT 'pending'::text NOT NULL,
    reason text,
    suggested_at timestamp with time zone,
    responded_at timestamp with time zone,
    CONSTRAINT meeting_participants_response_check CHECK ((response = ANY (ARRAY['pending'::text, 'coming'::text, 'not_coming'::text])))
);


--
-- Name: meeting_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_requests (
    id bigint NOT NULL,
    requested_by uuid NOT NULL,
    requester_name text,
    title text NOT NULL,
    reason text,
    urgency integer DEFAULT 3 NOT NULL,
    expected_at timestamp with time zone NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    decision_note text,
    scheduled_at timestamp with time zone,
    meeting_id bigint,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    target_id uuid,
    CONSTRAINT meeting_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'declined'::text]))),
    CONSTRAINT meeting_requests_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0)),
    CONSTRAINT meeting_requests_urgency_check CHECK (((urgency >= 0) AND (urgency <= 5)))
);


--
-- Name: meeting_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.meeting_requests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.meeting_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: meetings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meetings (
    id bigint NOT NULL,
    title text NOT NULL,
    agenda text,
    starts_at timestamp with time zone NOT NULL,
    location text,
    is_mandatory boolean DEFAULT true NOT NULL,
    status text DEFAULT 'scheduled'::text NOT NULL,
    organiser_name text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    request_id bigint,
    CONSTRAINT meetings_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'cancelled'::text])))
);


--
-- Name: meetings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.meetings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.meetings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: namaz_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.namaz_log (
    user_id uuid DEFAULT auth.uid() NOT NULL,
    day date NOT NULL,
    prayer text NOT NULL,
    jamaat boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT namaz_log_prayer_check CHECK ((prayer = ANY (ARRAY['fajr'::text, 'isha'::text])))
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    full_name text DEFAULT ''::text NOT NULL,
    email text,
    phone text,
    avatar_url text,
    role_key text,
    card_id integer,
    requested_card_id integer,
    approval_status text DEFAULT 'pending'::text NOT NULL,
    approved_by uuid,
    approved_at timestamp with time zone,
    card_changed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    area_id integer,
    supervisor_id uuid,
    CONSTRAINT profiles_approval_status_check CHECK ((approval_status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);


--
-- Name: quran_days; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quran_days (
    user_id uuid DEFAULT auth.uid() NOT NULL,
    day date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: role_change_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_change_requests (
    id bigint NOT NULL,
    target_user_id uuid NOT NULL,
    requested_role text NOT NULL,
    requested_by uuid,
    status text DEFAULT 'pending'::text NOT NULL,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    CONSTRAINT role_change_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);


--
-- Name: role_change_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.role_change_requests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.role_change_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: task_assignees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_assignees (
    task_id bigint NOT NULL,
    user_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    submission_note text,
    submission_link text,
    submitted_at timestamp with time zone,
    review_note text,
    reviewed_at timestamp with time zone,
    giver_seen boolean DEFAULT true NOT NULL,
    CONSTRAINT task_assignees_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'submitted'::text, 'approved'::text, 'changes_requested'::text])))
);


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    id bigint NOT NULL,
    title text NOT NULL,
    description text,
    task_type text DEFAULT 'other'::text NOT NULL,
    priority text DEFAULT 'medium'::text NOT NULL,
    due_at timestamp with time zone,
    requires_approval boolean DEFAULT true NOT NULL,
    state text DEFAULT 'active'::text NOT NULL,
    creator_name text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tasks_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT tasks_state_check CHECK ((state = ANY (ARRAY['proposed'::text, 'active'::text, 'cancelled'::text]))),
    CONSTRAINT tasks_task_type_check CHECK ((task_type = ANY (ARRAY['physical'::text, 'research'::text, 'report'::text, 'technical'::text, 'other'::text])))
);


--
-- Name: tasks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.tasks ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tasks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: todos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.todos (
    id bigint NOT NULL,
    user_id uuid DEFAULT auth.uid() NOT NULL,
    title text NOT NULL,
    description text,
    due_at timestamp with time zone,
    done boolean DEFAULT false NOT NULL,
    done_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT todos_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0))
);


--
-- Name: todos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.todos ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.todos_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: tracker_goals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tracker_goals (
    user_id uuid DEFAULT auth.uid() NOT NULL,
    quran_days_per_week integer DEFAULT 5 NOT NULL,
    namaz_per_week integer DEFAULT 10 NOT NULL,
    volunteer_period text DEFAULT 'weekly'::text NOT NULL,
    volunteer_minutes integer DEFAULT 420 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tracker_goals_namaz_per_week_check CHECK (((namaz_per_week >= 1) AND (namaz_per_week <= 14))),
    CONSTRAINT tracker_goals_quran_days_per_week_check CHECK (((quran_days_per_week >= 1) AND (quran_days_per_week <= 7))),
    CONSTRAINT tracker_goals_volunteer_minutes_check CHECK (((volunteer_minutes >= 0) AND (volunteer_minutes <= 20000))),
    CONSTRAINT tracker_goals_volunteer_period_check CHECK ((volunteer_period = ANY (ARRAY['weekly'::text, 'monthly'::text])))
);


--
-- Name: volunteer_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.volunteer_entries (
    id bigint NOT NULL,
    user_id uuid DEFAULT auth.uid() NOT NULL,
    kind text NOT NULL,
    started_at timestamp with time zone NOT NULL,
    ended_at timestamp with time zone,
    minutes integer,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT volunteer_entries_kind_check CHECK ((kind = ANY (ARRAY['logged'::text, 'planned'::text]))),
    CONSTRAINT volunteer_entries_minutes_check CHECK (((minutes >= 1) AND (minutes <= 1440)))
);


--
-- Name: volunteer_entries_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.volunteer_entries ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.volunteer_entries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: card_change_requests card_change_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_change_requests
    ADD CONSTRAINT card_change_requests_pkey PRIMARY KEY (id);


--
-- Name: card_task_assignees card_task_assignees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_task_assignees
    ADD CONSTRAINT card_task_assignees_pkey PRIMARY KEY (task_id, user_id);


--
-- Name: card_tasks card_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_tasks
    ADD CONSTRAINT card_tasks_pkey PRIMARY KEY (id);


--
-- Name: cards cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cards
    ADD CONSTRAINT cards_pkey PRIMARY KEY (id);


--
-- Name: cards cards_tier_level_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cards
    ADD CONSTRAINT cards_tier_level_key UNIQUE (tier, level);


--
-- Name: dars_areas dars_areas_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_areas
    ADD CONSTRAINT dars_areas_name_key UNIQUE (name);


--
-- Name: dars_areas dars_areas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_areas
    ADD CONSTRAINT dars_areas_pkey PRIMARY KEY (id);


--
-- Name: dars_attendance dars_attendance_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance
    ADD CONSTRAINT dars_attendance_event_id_key UNIQUE (event_id);


--
-- Name: dars_attendance_members dars_attendance_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance_members
    ADD CONSTRAINT dars_attendance_members_pkey PRIMARY KEY (report_id, user_id);


--
-- Name: dars_attendance dars_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance
    ADD CONSTRAINT dars_attendance_pkey PRIMARY KEY (id);


--
-- Name: event_registrations event_registrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_registrations
    ADD CONSTRAINT event_registrations_pkey PRIMARY KEY (event_id, user_id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: extra_permissions extra_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extra_permissions
    ADD CONSTRAINT extra_permissions_pkey PRIMARY KEY (user_id, permission);


--
-- Name: goal_templates goal_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.goal_templates
    ADD CONSTRAINT goal_templates_pkey PRIMARY KEY (id);


--
-- Name: managerial_roles managerial_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.managerial_roles
    ADD CONSTRAINT managerial_roles_pkey PRIMARY KEY (role_key);


--
-- Name: meeting_participants meeting_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_pkey PRIMARY KEY (meeting_id, user_id);


--
-- Name: meeting_requests meeting_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_requests
    ADD CONSTRAINT meeting_requests_pkey PRIMARY KEY (id);


--
-- Name: meetings meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_pkey PRIMARY KEY (id);


--
-- Name: namaz_log namaz_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.namaz_log
    ADD CONSTRAINT namaz_log_pkey PRIMARY KEY (user_id, day, prayer);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: quran_days quran_days_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_days
    ADD CONSTRAINT quran_days_pkey PRIMARY KEY (user_id, day);


--
-- Name: role_change_requests role_change_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_change_requests
    ADD CONSTRAINT role_change_requests_pkey PRIMARY KEY (id);


--
-- Name: task_assignees task_assignees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_assignees
    ADD CONSTRAINT task_assignees_pkey PRIMARY KEY (task_id, user_id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: todos todos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.todos
    ADD CONSTRAINT todos_pkey PRIMARY KEY (id);


--
-- Name: tracker_goals tracker_goals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tracker_goals
    ADD CONSTRAINT tracker_goals_pkey PRIMARY KEY (user_id);


--
-- Name: volunteer_entries volunteer_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.volunteer_entries
    ADD CONSTRAINT volunteer_entries_pkey PRIMARY KEY (id);


--
-- Name: audit_log_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_created_at_idx ON public.audit_log USING btree (created_at DESC);


--
-- Name: card_change_requests_user_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX card_change_requests_user_id_status_idx ON public.card_change_requests USING btree (user_id, status);


--
-- Name: card_task_assignees_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX card_task_assignees_user_id_idx ON public.card_task_assignees USING btree (user_id);


--
-- Name: card_tasks_created_by_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX card_tasks_created_by_idx ON public.card_tasks USING btree (created_by);


--
-- Name: dars_attendance_area_id_held_on_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX dars_attendance_area_id_held_on_idx ON public.dars_attendance USING btree (area_id, held_on);


--
-- Name: dars_attendance_members_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX dars_attendance_members_user_id_idx ON public.dars_attendance_members USING btree (user_id);


--
-- Name: events_starts_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX events_starts_at_idx ON public.events USING btree (starts_at);


--
-- Name: meeting_participants_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX meeting_participants_user_id_idx ON public.meeting_participants USING btree (user_id);


--
-- Name: meeting_requests_requested_by_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX meeting_requests_requested_by_idx ON public.meeting_requests USING btree (requested_by);


--
-- Name: meeting_requests_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX meeting_requests_status_idx ON public.meeting_requests USING btree (status);


--
-- Name: meeting_requests_target_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX meeting_requests_target_id_idx ON public.meeting_requests USING btree (target_id);


--
-- Name: meetings_starts_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX meetings_starts_at_idx ON public.meetings USING btree (starts_at);


--
-- Name: one_area_per_representative; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX one_area_per_representative ON public.dars_areas USING btree (representative_id) WHERE (representative_id IS NOT NULL);


--
-- Name: one_running_timer; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX one_running_timer ON public.volunteer_entries USING btree (user_id) WHERE ((kind = 'logged'::text) AND (ended_at IS NULL));


--
-- Name: profiles_supervisor_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_supervisor_id_idx ON public.profiles USING btree (supervisor_id);


--
-- Name: role_change_requests_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX role_change_requests_status_idx ON public.role_change_requests USING btree (status);


--
-- Name: task_assignees_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_assignees_user_id_idx ON public.task_assignees USING btree (user_id);


--
-- Name: tasks_created_by_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tasks_created_by_idx ON public.tasks USING btree (created_by);


--
-- Name: todos_user_id_done_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX todos_user_id_done_idx ON public.todos USING btree (user_id, done);


--
-- Name: volunteer_entries_user_id_started_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX volunteer_entries_user_id_started_at_idx ON public.volunteer_entries USING btree (user_id, started_at);


--
-- Name: dars_areas guard_area_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_area_update BEFORE UPDATE ON public.dars_areas FOR EACH ROW EXECUTE FUNCTION public.guard_area_update();


--
-- Name: profiles rep_after_role_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER rep_after_role_change AFTER UPDATE OF role_key ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.rep_after_role_change();


--
-- Name: profiles team_after_role_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_after_role_change AFTER UPDATE OF role_key ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.team_after_role_change();


--
-- Name: profiles team_before_role_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_before_role_change BEFORE UPDATE OF role_key ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.team_before_role_change();


--
-- Name: card_change_requests card_change_requests_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_change_requests
    ADD CONSTRAINT card_change_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: card_change_requests card_change_requests_requested_card_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_change_requests
    ADD CONSTRAINT card_change_requests_requested_card_id_fkey FOREIGN KEY (requested_card_id) REFERENCES public.cards(id);


--
-- Name: card_change_requests card_change_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_change_requests
    ADD CONSTRAINT card_change_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: card_task_assignees card_task_assignees_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_task_assignees
    ADD CONSTRAINT card_task_assignees_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.card_tasks(id) ON DELETE CASCADE;


--
-- Name: card_task_assignees card_task_assignees_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_task_assignees
    ADD CONSTRAINT card_task_assignees_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: card_tasks card_tasks_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_tasks
    ADD CONSTRAINT card_tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: card_tasks card_tasks_target_card_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_tasks
    ADD CONSTRAINT card_tasks_target_card_id_fkey FOREIGN KEY (target_card_id) REFERENCES public.cards(id) ON DELETE SET NULL;


--
-- Name: dars_areas dars_areas_representative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_areas
    ADD CONSTRAINT dars_areas_representative_id_fkey FOREIGN KEY (representative_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: dars_attendance dars_attendance_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance
    ADD CONSTRAINT dars_attendance_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.dars_areas(id) ON DELETE SET NULL;


--
-- Name: dars_attendance dars_attendance_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance
    ADD CONSTRAINT dars_attendance_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: dars_attendance_members dars_attendance_members_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance_members
    ADD CONSTRAINT dars_attendance_members_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.dars_attendance(id) ON DELETE CASCADE;


--
-- Name: dars_attendance_members dars_attendance_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance_members
    ADD CONSTRAINT dars_attendance_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: dars_attendance dars_attendance_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dars_attendance
    ADD CONSTRAINT dars_attendance_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: event_registrations event_registrations_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_registrations
    ADD CONSTRAINT event_registrations_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_registrations event_registrations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_registrations
    ADD CONSTRAINT event_registrations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: events events_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.dars_areas(id) ON DELETE SET NULL;


--
-- Name: events events_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: extra_permissions extra_permissions_granted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extra_permissions
    ADD CONSTRAINT extra_permissions_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: extra_permissions extra_permissions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extra_permissions
    ADD CONSTRAINT extra_permissions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: goal_templates goal_templates_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.goal_templates
    ADD CONSTRAINT goal_templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: meeting_participants meeting_participants_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE CASCADE;


--
-- Name: meeting_participants meeting_participants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: meeting_requests meeting_requests_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_requests
    ADD CONSTRAINT meeting_requests_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE SET NULL;


--
-- Name: meeting_requests meeting_requests_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_requests
    ADD CONSTRAINT meeting_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: meeting_requests meeting_requests_target_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_requests
    ADD CONSTRAINT meeting_requests_target_id_fkey FOREIGN KEY (target_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: meetings meetings_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: meetings meetings_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.meeting_requests(id) ON DELETE SET NULL;


--
-- Name: namaz_log namaz_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.namaz_log
    ADD CONSTRAINT namaz_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: profiles profiles_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.dars_areas(id) ON DELETE SET NULL;


--
-- Name: profiles profiles_card_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_card_id_fkey FOREIGN KEY (card_id) REFERENCES public.cards(id);


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_requested_card_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_requested_card_id_fkey FOREIGN KEY (requested_card_id) REFERENCES public.cards(id);


--
-- Name: profiles profiles_role_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_role_key_fkey FOREIGN KEY (role_key) REFERENCES public.managerial_roles(role_key);


--
-- Name: profiles profiles_supervisor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_supervisor_id_fkey FOREIGN KEY (supervisor_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: quran_days quran_days_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_days
    ADD CONSTRAINT quran_days_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: role_change_requests role_change_requests_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_change_requests
    ADD CONSTRAINT role_change_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: role_change_requests role_change_requests_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_change_requests
    ADD CONSTRAINT role_change_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: role_change_requests role_change_requests_requested_role_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_change_requests
    ADD CONSTRAINT role_change_requests_requested_role_fkey FOREIGN KEY (requested_role) REFERENCES public.managerial_roles(role_key);


--
-- Name: role_change_requests role_change_requests_target_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_change_requests
    ADD CONSTRAINT role_change_requests_target_user_id_fkey FOREIGN KEY (target_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: task_assignees task_assignees_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_assignees
    ADD CONSTRAINT task_assignees_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_assignees task_assignees_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_assignees
    ADD CONSTRAINT task_assignees_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: todos todos_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.todos
    ADD CONSTRAINT todos_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: tracker_goals tracker_goals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tracker_goals
    ADD CONSTRAINT tracker_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: volunteer_entries volunteer_entries_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.volunteer_entries
    ADD CONSTRAINT volunteer_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: role_change_requests HR reads own role requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "HR reads own role requests" ON public.role_change_requests FOR SELECT TO authenticated USING ((requested_by = auth.uid()));


--
-- Name: cards MD edits cards; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD edits cards" ON public.cards TO authenticated USING (public.is_md()) WITH CHECK (public.is_md());


--
-- Name: dars_areas MD manages areas; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD manages areas" ON public.dars_areas TO authenticated USING (public.is_md()) WITH CHECK (public.is_md());


--
-- Name: todos MD manages own to-do; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD manages own to-do" ON public.todos TO authenticated USING (((user_id = auth.uid()) AND public.is_md())) WITH CHECK (((user_id = auth.uid()) AND public.is_md()));


--
-- Name: cards MD reads all cards; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD reads all cards" ON public.cards FOR SELECT TO authenticated USING (public.is_md());


--
-- Name: audit_log MD reads history log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD reads history log" ON public.audit_log FOR SELECT TO authenticated USING (public.is_md());


--
-- Name: extra_permissions MD reads permissions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD reads permissions" ON public.extra_permissions FOR SELECT TO authenticated USING (public.is_md());


--
-- Name: role_change_requests MD reads role requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "MD reads role requests" ON public.role_change_requests FOR SELECT TO authenticated USING (public.is_md());


--
-- Name: dars_areas Representative edits own area; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Representative edits own area" ON public.dars_areas FOR UPDATE TO authenticated USING ((representative_id = auth.uid())) WITH CHECK ((representative_id = auth.uid()));


--
-- Name: dars_areas approved read areas; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "approved read areas" ON public.dars_areas FOR SELECT TO authenticated USING (public.is_approved());


--
-- Name: events approved read events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "approved read events" ON public.events FOR SELECT TO authenticated USING (public.is_approved());


--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: card_change_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.card_change_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: card_task_assignees; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.card_task_assignees ENABLE ROW LEVEL SECURITY;

--
-- Name: card_tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.card_tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: cards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;

--
-- Name: cards cards readable by anyone; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "cards readable by anyone" ON public.cards FOR SELECT TO anon, authenticated USING (is_active);


--
-- Name: dars_areas; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dars_areas ENABLE ROW LEVEL SECURITY;

--
-- Name: dars_attendance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dars_attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: dars_attendance_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dars_attendance_members ENABLE ROW LEVEL SECURITY;

--
-- Name: event_registrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

--
-- Name: events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

--
-- Name: extra_permissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.extra_permissions ENABLE ROW LEVEL SECURITY;

--
-- Name: goal_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.goal_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles heads read their team; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "heads read their team" ON public.profiles FOR SELECT TO authenticated USING ((supervisor_id = auth.uid()));


--
-- Name: managerial_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.managerial_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: meeting_participants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;

--
-- Name: meeting_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meeting_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: meetings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

--
-- Name: namaz_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.namaz_log ENABLE ROW LEVEL SECURITY;

--
-- Name: event_registrations organisers read registrations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "organisers read registrations" ON public.event_registrations FOR SELECT TO authenticated USING ((public.is_md() OR (EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_registrations.event_id) AND (e.created_by = auth.uid()))))));


--
-- Name: tracker_goals own goals; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "own goals" ON public.tracker_goals FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: namaz_log own namaz; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "own namaz" ON public.namaz_log FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: quran_days own quran days; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "own quran days" ON public.quran_days FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: volunteer_entries own volunteer; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "own volunteer" ON public.volunteer_entries FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: quran_days; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.quran_days ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles read my head; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read my head" ON public.profiles FOR SELECT TO authenticated USING ((id = public.my_supervisor_id()));


--
-- Name: card_change_requests read own card requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read own card requests" ON public.card_change_requests FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: extra_permissions read own permissions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read own permissions" ON public.extra_permissions FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: profiles read own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read own profile" ON public.profiles FOR SELECT TO authenticated USING ((id = auth.uid()));


--
-- Name: event_registrations read own registrations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read own registrations" ON public.event_registrations FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: role_change_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.role_change_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: managerial_roles roles readable; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "roles readable" ON public.managerial_roles FOR SELECT TO authenticated USING (true);


--
-- Name: dars_attendance see area attendance; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see area attendance" ON public.dars_attendance FOR SELECT TO authenticated USING (public.can_see_dars_area(area_id));


--
-- Name: dars_attendance_members see attendance members; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see attendance members" ON public.dars_attendance_members FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.can_see_dars_area(( SELECT d.area_id
   FROM public.dars_attendance d
  WHERE (d.id = dars_attendance_members.report_id)))));


--
-- Name: card_task_assignees see card task answers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see card task answers" ON public.card_task_assignees FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.can_review_card_tasks() OR public.is_card_task_creator(task_id)));


--
-- Name: card_tasks see card tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see card tasks" ON public.card_tasks FOR SELECT TO authenticated USING ((public.can_review_card_tasks() OR public.is_card_task_creator(id) OR ((state = 'active'::text) AND public.is_card_task_assignee(id))));


--
-- Name: meeting_participants see meeting answers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see meeting answers" ON public.meeting_participants FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.is_md() OR public.is_meeting_creator(meeting_id)));


--
-- Name: meeting_requests see my meeting requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see my meeting requests" ON public.meeting_requests FOR SELECT TO authenticated USING (((requested_by = auth.uid()) OR (target_id = auth.uid())));


--
-- Name: meetings see my meetings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see my meetings" ON public.meetings FOR SELECT TO authenticated USING ((public.is_md() OR public.is_meeting_creator(id) OR public.is_meeting_participant(id)));


--
-- Name: tasks see my tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see my tasks" ON public.tasks FOR SELECT TO authenticated USING ((public.is_md() OR public.is_task_creator(id) OR public.can_review_task(id) OR ((state <> 'proposed'::text) AND public.is_task_assignee(id))));


--
-- Name: task_assignees see task answers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "see task answers" ON public.task_assignees FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.can_review_task(task_id)));


--
-- Name: card_change_requests staff read card requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "staff read card requests" ON public.card_change_requests FOR SELECT TO authenticated USING (public.has_permission('assign_cards'::text));


--
-- Name: profiles staff read profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "staff read profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_permission('view_all_members'::text));


--
-- Name: task_assignees; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;

--
-- Name: tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: goal_templates templates for all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "templates for all" ON public.goal_templates FOR SELECT TO authenticated USING (public.is_approved());


--
-- Name: todos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;

--
-- Name: tracker_goals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tracker_goals ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles update own basics; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "update own basics" ON public.profiles FOR UPDATE TO authenticated USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));


--
-- Name: volunteer_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.volunteer_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;


--
-- Name: FUNCTION approve_user(p_user uuid, p_role text, p_card integer, p_head uuid, p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.approve_user(p_user uuid, p_role text, p_card integer, p_head uuid, p_area integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.approve_user(p_user uuid, p_role text, p_card integer, p_head uuid, p_area integer) TO authenticated;


--
-- Name: FUNCTION assign_area_representative(p_area integer, p_user uuid, p_replace boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.assign_area_representative(p_area integer, p_user uuid, p_replace boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assign_area_representative(p_area integer, p_user uuid, p_replace boolean) TO authenticated;


--
-- Name: FUNCTION assign_to_team(p_member uuid, p_head uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.assign_to_team(p_member uuid, p_head uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assign_to_team(p_member uuid, p_head uuid) TO authenticated;


--
-- Name: FUNCTION can_assign_card_tasks(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_assign_card_tasks() FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_assign_card_tasks() TO authenticated;


--
-- Name: FUNCTION can_post_event(p_type text, p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_post_event(p_type text, p_area integer) FROM PUBLIC;


--
-- Name: FUNCTION can_review_card_tasks(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_review_card_tasks() FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_review_card_tasks() TO authenticated;


--
-- Name: FUNCTION can_review_task(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_review_task(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_review_task(p_task bigint) TO authenticated;


--
-- Name: FUNCTION can_see_dars_area(p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_see_dars_area(p_area integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_see_dars_area(p_area integer) TO authenticated;


--
-- Name: FUNCTION cancel_card_task(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cancel_card_task(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_card_task(p_task bigint) TO authenticated;


--
-- Name: FUNCTION cancel_event(p_event bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cancel_event(p_event bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_event(p_event bigint) TO authenticated;


--
-- Name: FUNCTION cancel_meeting(p_meeting bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cancel_meeting(p_meeting bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_meeting(p_meeting bigint) TO authenticated;


--
-- Name: FUNCTION cancel_task(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cancel_task(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_task(p_task bigint) TO authenticated;


--
-- Name: FUNCTION committee_label_of(p_user uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.committee_label_of(p_user uuid) FROM PUBLIC;


--
-- Name: FUNCTION complete_planned_hours(p_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.complete_planned_hours(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.complete_planned_hours(p_id bigint) TO authenticated;


--
-- Name: FUNCTION count_card_targets(p_card_id integer, p_tier text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.count_card_targets(p_card_id integer, p_tier text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.count_card_targets(p_card_id integer, p_tier text) TO authenticated;


--
-- Name: FUNCTION create_card_task(p_title text, p_target_kind text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_card_id integer, p_tier text, p_assignees uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_card_task(p_title text, p_target_kind text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_card_id integer, p_tier text, p_assignees uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_card_task(p_title text, p_target_kind text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_card_id integer, p_tier text, p_assignees uuid[]) TO authenticated;


--
-- Name: FUNCTION create_event(p_type text, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_area_id integer, p_is_compulsory boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_event(p_type text, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_area_id integer, p_is_compulsory boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_event(p_type text, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_area_id integer, p_is_compulsory boolean) TO authenticated;


--
-- Name: FUNCTION create_goal_template(p_name text, p_period text, p_minutes integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_goal_template(p_name text, p_period text, p_minutes integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_goal_template(p_name text, p_period text, p_minutes integer) TO authenticated;


--
-- Name: FUNCTION create_meeting(p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean, p_participants uuid[], p_whole_team boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_meeting(p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean, p_participants uuid[], p_whole_team boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_meeting(p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean, p_participants uuid[], p_whole_team boolean) TO authenticated;


--
-- Name: FUNCTION create_task(p_title text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_assignees uuid[], p_whole_team boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_task(p_title text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_assignees uuid[], p_whole_team boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_task(p_title text, p_task_type text, p_priority text, p_due_at timestamp with time zone, p_description text, p_requires_approval boolean, p_assignees uuid[], p_whole_team boolean) TO authenticated;


--
-- Name: FUNCTION current_role_key(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.current_role_key() FROM PUBLIC;
GRANT ALL ON FUNCTION public.current_role_key() TO authenticated;


--
-- Name: FUNCTION decide_card_change(p_request bigint, p_approve boolean, p_remarks text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.decide_card_change(p_request bigint, p_approve boolean, p_remarks text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decide_card_change(p_request bigint, p_approve boolean, p_remarks text) TO authenticated;


--
-- Name: FUNCTION decide_meeting_request(p_request bigint, p_approve boolean, p_scheduled_at timestamp with time zone, p_location text, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.decide_meeting_request(p_request bigint, p_approve boolean, p_scheduled_at timestamp with time zone, p_location text, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decide_meeting_request(p_request bigint, p_approve boolean, p_scheduled_at timestamp with time zone, p_location text, p_note text) TO authenticated;


--
-- Name: FUNCTION decide_role_change(p_request bigint, p_approve boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.decide_role_change(p_request bigint, p_approve boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decide_role_change(p_request bigint, p_approve boolean) TO authenticated;


--
-- Name: FUNCTION decide_task_proposal(p_task bigint, p_approve boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.decide_task_proposal(p_task bigint, p_approve boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decide_task_proposal(p_task bigint, p_approve boolean) TO authenticated;


--
-- Name: FUNCTION delete_goal_template(p_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_goal_template(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_goal_template(p_id bigint) TO authenticated;


--
-- Name: FUNCTION delete_user(p_user uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_user(p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_user(p_user uuid) TO authenticated;


--
-- Name: FUNCTION delete_volunteer_entry(p_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_volunteer_entry(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_volunteer_entry(p_id bigint) TO authenticated;


--
-- Name: FUNCTION get_card_task_coassignees(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_card_task_coassignees(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_card_task_coassignees(p_task bigint) TO authenticated;


--
-- Name: FUNCTION get_committee_labels(p_users uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_committee_labels(p_users uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_committee_labels(p_users uuid[]) TO authenticated;


--
-- Name: FUNCTION get_event_registrants(p_event bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_event_registrants(p_event bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_event_registrants(p_event bigint) TO authenticated;


--
-- Name: FUNCTION get_event_registration_count(p_event bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_event_registration_count(p_event bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_event_registration_count(p_event bigint) TO authenticated;


--
-- Name: FUNCTION get_my_committee(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_my_committee() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_committee() TO authenticated;


--
-- Name: FUNCTION get_my_dars_attendance(p_from date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_my_dars_attendance(p_from date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_dars_attendance(p_from date) TO authenticated;


--
-- Name: FUNCTION get_stats(p_from date, p_to date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_stats(p_from date, p_to date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_stats(p_from date, p_to date) TO authenticated;


--
-- Name: FUNCTION get_task_coassignees(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_task_coassignees(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_task_coassignees(p_task bigint) TO authenticated;


--
-- Name: FUNCTION get_team_progress(p_from date, p_to date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_team_progress(p_from date, p_to date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_team_progress(p_from date, p_to date) TO authenticated;


--
-- Name: FUNCTION grant_permission(p_user uuid, p_permission text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.grant_permission(p_user uuid, p_permission text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.grant_permission(p_user uuid, p_permission text) TO authenticated;


--
-- Name: FUNCTION guard_area_update(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_area_update() FROM PUBLIC;


--
-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;


--
-- Name: FUNCTION has_permission(p_permission text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.has_permission(p_permission text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_permission(p_permission text) TO authenticated;


--
-- Name: FUNCTION is_approved(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_approved() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_approved() TO authenticated;


--
-- Name: FUNCTION is_card_task_assignee(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_card_task_assignee(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_card_task_assignee(p_task bigint) TO authenticated;


--
-- Name: FUNCTION is_card_task_creator(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_card_task_creator(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_card_task_creator(p_task bigint) TO authenticated;


--
-- Name: FUNCTION is_md(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_md() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_md() TO authenticated;


--
-- Name: FUNCTION is_meeting_creator(p_meeting bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_meeting_creator(p_meeting bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_meeting_creator(p_meeting bigint) TO authenticated;


--
-- Name: FUNCTION is_meeting_participant(p_meeting bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_meeting_participant(p_meeting bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_meeting_participant(p_meeting bigint) TO authenticated;


--
-- Name: FUNCTION is_task_assignee(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_task_assignee(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_task_assignee(p_task bigint) TO authenticated;


--
-- Name: FUNCTION is_task_creator(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_task_creator(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_task_creator(p_task bigint) TO authenticated;


--
-- Name: FUNCTION list_committees(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.list_committees() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_committees() TO authenticated;


--
-- Name: FUNCTION list_meeting_targets(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.list_meeting_targets() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_meeting_targets() TO authenticated;


--
-- Name: FUNCTION log_volunteer_hours(p_started_at timestamp with time zone, p_minutes integer, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.log_volunteer_hours(p_started_at timestamp with time zone, p_minutes integer, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.log_volunteer_hours(p_started_at timestamp with time zone, p_minutes integer, p_note text) TO authenticated;


--
-- Name: FUNCTION mark_card_task_seen(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mark_card_task_seen(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.mark_card_task_seen(p_task bigint) TO authenticated;


--
-- Name: FUNCTION mark_task_seen(p_task bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mark_task_seen(p_task bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.mark_task_seen(p_task bigint) TO authenticated;


--
-- Name: FUNCTION my_supervisor_id(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.my_supervisor_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_supervisor_id() TO authenticated;


--
-- Name: FUNCTION place_in_team(p_member uuid, p_head uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.place_in_team(p_member uuid, p_head uuid) FROM PUBLIC;


--
-- Name: FUNCTION plan_volunteer_hours(p_starts_at timestamp with time zone, p_minutes integer, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.plan_volunteer_hours(p_starts_at timestamp with time zone, p_minutes integer, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.plan_volunteer_hours(p_starts_at timestamp with time zone, p_minutes integer, p_note text) TO authenticated;


--
-- Name: FUNCTION register_for_event(p_event bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.register_for_event(p_event bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.register_for_event(p_event bigint) TO authenticated;


--
-- Name: FUNCTION reject_user(p_user uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reject_user(p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reject_user(p_user uuid) TO authenticated;


--
-- Name: FUNCTION remove_area_representative(p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.remove_area_representative(p_area integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.remove_area_representative(p_area integer) TO authenticated;


--
-- Name: FUNCTION rep_after_role_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.rep_after_role_change() FROM PUBLIC;


--
-- Name: FUNCTION request_card_change(p_card integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.request_card_change(p_card integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_card_change(p_card integer) TO authenticated;


--
-- Name: FUNCTION request_meeting(p_title text, p_expected_at timestamp with time zone, p_reason text, p_urgency integer, p_target uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.request_meeting(p_title text, p_expected_at timestamp with time zone, p_reason text, p_urgency integer, p_target uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_meeting(p_title text, p_expected_at timestamp with time zone, p_reason text, p_urgency integer, p_target uuid) TO authenticated;


--
-- Name: FUNCTION request_role_change(p_user uuid, p_role text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.request_role_change(p_user uuid, p_role text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_role_change(p_user uuid, p_role text) TO authenticated;


--
-- Name: FUNCTION respond_to_meeting(p_meeting bigint, p_response text, p_reason text, p_suggested_at timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.respond_to_meeting(p_meeting bigint, p_response text, p_reason text, p_suggested_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.respond_to_meeting(p_meeting bigint, p_response text, p_reason text, p_suggested_at timestamp with time zone) TO authenticated;


--
-- Name: FUNCTION review_card_task(p_task bigint, p_user uuid, p_approve boolean, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.review_card_task(p_task bigint, p_user uuid, p_approve boolean, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.review_card_task(p_task bigint, p_user uuid, p_approve boolean, p_note text) TO authenticated;


--
-- Name: FUNCTION review_task(p_task bigint, p_user uuid, p_approve boolean, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.review_task(p_task bigint, p_user uuid, p_approve boolean, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.review_task(p_task bigint, p_user uuid, p_approve boolean, p_note text) TO authenticated;


--
-- Name: FUNCTION revoke_permission(p_user uuid, p_permission text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revoke_permission(p_user uuid, p_permission text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.revoke_permission(p_user uuid, p_permission text) TO authenticated;


--
-- Name: FUNCTION save_goals(p_quran_days integer, p_namaz integer, p_period text, p_minutes integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.save_goals(p_quran_days integer, p_namaz integer, p_period text, p_minutes integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_goals(p_quran_days integer, p_namaz integer, p_period text, p_minutes integer) TO authenticated;


--
-- Name: FUNCTION search_people(p_role text, p_query text, p_limit integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.search_people(p_role text, p_query text, p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.search_people(p_role text, p_query text, p_limit integer) TO authenticated;


--
-- Name: FUNCTION set_my_area(p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_my_area(p_area integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_my_area(p_area integer) TO authenticated;


--
-- Name: FUNCTION set_namaz(p_day date, p_prayer text, p_status text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_namaz(p_day date, p_prayer text, p_status text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_namaz(p_day date, p_prayer text, p_status text) TO authenticated;


--
-- Name: FUNCTION set_quran_day(p_day date, p_read boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_quran_day(p_day date, p_read boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_quran_day(p_day date, p_read boolean) TO authenticated;


--
-- Name: FUNCTION set_user_card(p_user uuid, p_card integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_user_card(p_user uuid, p_card integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_user_card(p_user uuid, p_card integer) TO authenticated;


--
-- Name: FUNCTION set_user_role(p_user uuid, p_role text, p_head uuid, p_area integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_user_role(p_user uuid, p_role text, p_head uuid, p_area integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_user_role(p_user uuid, p_role text, p_head uuid, p_area integer) TO authenticated;


--
-- Name: FUNCTION start_volunteer_timer(p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.start_volunteer_timer(p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.start_volunteer_timer(p_note text) TO authenticated;


--
-- Name: FUNCTION stop_volunteer_timer(p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stop_volunteer_timer(p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.stop_volunteer_timer(p_note text) TO authenticated;


--
-- Name: FUNCTION submit_card_task(p_task bigint, p_note text, p_link text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.submit_card_task(p_task bigint, p_note text, p_link text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.submit_card_task(p_task bigint, p_note text, p_link text) TO authenticated;


--
-- Name: FUNCTION submit_dars_attendance(p_event bigint, p_others integer, p_present uuid[], p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.submit_dars_attendance(p_event bigint, p_others integer, p_present uuid[], p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.submit_dars_attendance(p_event bigint, p_others integer, p_present uuid[], p_note text) TO authenticated;


--
-- Name: FUNCTION submit_task(p_task bigint, p_note text, p_link text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.submit_task(p_task bigint, p_note text, p_link text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.submit_task(p_task bigint, p_note text, p_link text) TO authenticated;


--
-- Name: FUNCTION team_after_role_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.team_after_role_change() FROM PUBLIC;


--
-- Name: FUNCTION team_before_role_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.team_before_role_change() FROM PUBLIC;


--
-- Name: FUNCTION tracker_day_ok(p_day date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tracker_day_ok(p_day date) FROM PUBLIC;


--
-- Name: FUNCTION unregister_from_event(p_event bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.unregister_from_event(p_event bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.unregister_from_event(p_event bigint) TO authenticated;


--
-- Name: FUNCTION update_card_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_card_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_card_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone) TO authenticated;


--
-- Name: FUNCTION update_event(p_event bigint, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_is_compulsory boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_event(p_event bigint, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_is_compulsory boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_event(p_event bigint, p_title text, p_starts_at timestamp with time zone, p_description text, p_ends_at timestamp with time zone, p_location text, p_map_link text, p_contact_phone text, p_speaker text, p_fee_text text, p_is_compulsory boolean) TO authenticated;


--
-- Name: FUNCTION update_meeting(p_meeting bigint, p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_meeting(p_meeting bigint, p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_meeting(p_meeting bigint, p_title text, p_starts_at timestamp with time zone, p_agenda text, p_location text, p_is_mandatory boolean) TO authenticated;


--
-- Name: FUNCTION update_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_task(p_task bigint, p_title text, p_description text, p_priority text, p_due_at timestamp with time zone) TO authenticated;


--
-- Name: FUNCTION write_audit(p_action text, p_target uuid, p_details jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.write_audit(p_action text, p_target uuid, p_details jsonb) FROM PUBLIC;


--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.audit_log TO authenticated;


--
-- Name: TABLE card_change_requests; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.card_change_requests TO authenticated;


--
-- Name: TABLE card_task_assignees; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.card_task_assignees TO authenticated;


--
-- Name: TABLE card_tasks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.card_tasks TO authenticated;


--
-- Name: TABLE cards; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.cards TO authenticated;
GRANT SELECT ON TABLE public.cards TO anon;


--
-- Name: TABLE dars_areas; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.dars_areas TO authenticated;


--
-- Name: TABLE dars_attendance; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.dars_attendance TO authenticated;


--
-- Name: TABLE dars_attendance_members; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.dars_attendance_members TO authenticated;


--
-- Name: TABLE event_registrations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.event_registrations TO authenticated;


--
-- Name: TABLE events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.events TO authenticated;


--
-- Name: TABLE extra_permissions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.extra_permissions TO authenticated;


--
-- Name: TABLE goal_templates; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.goal_templates TO authenticated;


--
-- Name: TABLE managerial_roles; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.managerial_roles TO authenticated;


--
-- Name: TABLE meeting_participants; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.meeting_participants TO authenticated;


--
-- Name: TABLE meeting_requests; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.meeting_requests TO authenticated;


--
-- Name: TABLE meetings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.meetings TO authenticated;


--
-- Name: TABLE namaz_log; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.namaz_log TO authenticated;


--
-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.profiles TO authenticated;


--
-- Name: COLUMN profiles.full_name; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(full_name) ON TABLE public.profiles TO authenticated;


--
-- Name: COLUMN profiles.phone; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(phone) ON TABLE public.profiles TO authenticated;


--
-- Name: COLUMN profiles.avatar_url; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(avatar_url) ON TABLE public.profiles TO authenticated;


--
-- Name: TABLE quran_days; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.quran_days TO authenticated;


--
-- Name: TABLE role_change_requests; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.role_change_requests TO authenticated;


--
-- Name: TABLE task_assignees; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.task_assignees TO authenticated;


--
-- Name: TABLE tasks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.tasks TO authenticated;


--
-- Name: TABLE todos; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.todos TO authenticated;


--
-- Name: TABLE tracker_goals; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.tracker_goals TO authenticated;


--
-- Name: TABLE volunteer_entries; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.volunteer_entries TO authenticated;


-- ---------- Starting data ----------------------------------------------------
insert into public.managerial_roles (role_key, label, rank_level, description) values
  ('general_member','General Member',1,'Base member. No management tasks.'),
  ('committee','Committee',2,'Completes tasks given by a head or Representative.'),
  ('hr_member','HR Member',2,'Assigns card tasks and generates member reports (HR Head approves reports).'),
  ('trainee','Trainee',3,'Assistant to a Representative.'),
  ('representative','Representative',4,'Leads the committee, trainee and members of a Dars area.'),
  ('research_head','Research Head',4,'Leads the committee. Owns research and workshops.'),
  ('it_head','IT Head',4,'Leads the committee. Owns media and content.'),
  ('hr_head','HR Head',4,'Leads the HR Members. Owns card tasks and member reports.'),
  ('dg','DG',5,'Director General. Assigns tasks and goals to the heads.'),
  ('md','MD',6,'Managing Director. The admin, with full power including deletion.');

insert into public.cards (tier, level, label)
select t.tier, l.level, initcap(t.tier) || ' ' || l.level
from (values ('metal',1),('silver',2),('gold',3),('diamond',4)) as t(tier, ord)
cross join (values ('A'),('B'),('C'),('D')) as l(level)
order by t.ord, l.level;


-- ---------- Sign-up hook: every new login gets a pending profile ----------------
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

SET check_function_bodies = true;

-- =====================================================================
-- LAST STEP: make yourself the MD (once, after creating your account)
-- 1) Supabase > Authentication > Users > Add user (tick "Auto Confirm User").
-- 2) Run this in a NEW query, with YOUR email:
--
--   update public.profiles
--      set role_key = 'md', approval_status = 'approved', approved_at = now(),
--          card_id = coalesce(card_id, requested_card_id), card_changed_at = now()
--    where email = 'your-email@example.com'
--   returning email, role_key, approval_status;
-- =====================================================================
