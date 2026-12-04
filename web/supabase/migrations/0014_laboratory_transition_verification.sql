-- POCKETDENTAL PRO: make laboratory transitions verifiable and preserve supplied notes.
create or replace function public.record_lab_order_event()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
 v_note text;
begin
 if tg_op='INSERT' then
  v_note:='Lab order created';
 elsif new.status is distinct from old.status then
  v_note:=nullif(current_setting('app.lab_order_event_note',true),'');
  if v_note is null then
   v_note:='Status changed to '||new.status;
  end if;
 else
  return new;
 end if;
 insert into public.lab_order_events(practice_id,lab_order_id,event_status,note,actor_user_id)
 values(new.practice_id,new.id,new.status,v_note,auth.uid());
 return new;
end;
$$;

create or replace function public.transition_lab_order(
 p_order_id uuid,
 p_new_status text,
 p_note text default ''
) returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
 v_order public.lab_orders%rowtype;
 v_user uuid;
 v_updated_status text;
begin
 v_user:=auth.uid();
 if v_user is null then
  raise exception 'Authentication required';
 end if;
 if p_new_status not in ('SENT','RECEIVED','FITTED','CANCELLED') then
  raise exception 'Invalid laboratory status';
 end if;
 if length(coalesce(p_note,''))>500 then
  raise exception 'Status note is too long';
 end if;

 select * into v_order
 from public.lab_orders
 where id=p_order_id
 for update;

 if not found then
  raise exception 'Laboratory order not found';
 end if;

 if not public.has_practice_role(
  v_order.practice_id,
  array['owner','admin','dentist','receptionist']
 ) then
  raise exception 'Your clinic role cannot update laboratory orders';
 end if;

 if (v_order.status='DRAFT' and p_new_status not in ('SENT','CANCELLED'))
  or (v_order.status='SENT' and p_new_status not in ('RECEIVED','CANCELLED'))
  or (v_order.status='RECEIVED' and p_new_status not in ('FITTED','CANCELLED'))
  or v_order.status in ('FITTED','CANCELLED') then
  raise exception 'This laboratory status transition is not allowed';
 end if;

 perform set_config('app.lab_order_event_note',coalesce(p_note,''),true);

 update public.lab_orders
 set status=p_new_status
 where id=p_order_id
 returning status into v_updated_status;

 if not found then
  raise exception 'Laboratory status update affected zero rows; no change was saved';
 end if;

 if v_updated_status is distinct from p_new_status then
  raise exception 'Laboratory status verification failed: expected %, got %',
   p_new_status,coalesce(v_updated_status,'NULL');
 end if;

 return p_order_id;
end;
$$;

revoke all on function public.transition_lab_order(uuid,text,text) from public;
grant execute on function public.transition_lab_order(uuid,text,text) to authenticated;
