-- POCKETDENTAL PRO: clinic-scoped laboratory orders and immutable status history.
create table if not exists public.lab_orders (
 id uuid primary key default gen_random_uuid(),
 practice_id uuid not null references public.practices(id) on delete cascade,
 branch_id uuid,
 patient_id uuid not null,
 order_number text not null,
 lab_name text not null,
 work_type text not null,
 tooth_code text not null default '',
 shade text not null default '',
 due_date date,
 status text not null default 'DRAFT' check(status in ('DRAFT','SENT','RECEIVED','FITTED','CANCELLED')),
 cost_paise bigint not null default 0 check(cost_paise between 0 and 1000000000),
 notes text not null default '',
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint lab_orders_patient_same_practice_fk foreign key(patient_id,practice_id) references public.patients(id,practice_id),
 constraint lab_orders_branch_same_practice_fk foreign key(branch_id,practice_id) references public.branches(id,practice_id),
 constraint lab_orders_number_length check(char_length(order_number) between 4 and 40),
 constraint lab_orders_lab_name_length check(char_length(btrim(lab_name)) between 2 and 120),
 constraint lab_orders_work_type_length check(char_length(btrim(work_type)) between 2 and 120),
 constraint lab_orders_tooth_length check(char_length(tooth_code)<=12),
 constraint lab_orders_shade_length check(char_length(shade)<=40),
 constraint lab_orders_notes_length check(char_length(notes)<=1000),
 unique(practice_id,order_number),
 unique(id,practice_id)
);
create index if not exists lab_orders_practice_due_idx on public.lab_orders(practice_id,due_date,status);
create index if not exists lab_orders_patient_time_idx on public.lab_orders(practice_id,patient_id,created_at desc);

create table if not exists public.lab_order_events (
 id uuid primary key default gen_random_uuid(),
 practice_id uuid not null references public.practices(id) on delete cascade,
 lab_order_id uuid not null,
 event_status text not null check(event_status in ('DRAFT','SENT','RECEIVED','FITTED','CANCELLED')),
 note text not null default '',
 actor_user_id uuid references auth.users(id),
 created_at timestamptz not null default now(),
 constraint lab_order_events_order_same_practice_fk foreign key(lab_order_id,practice_id) references public.lab_orders(id,practice_id) on delete cascade,
 constraint lab_order_events_note_length check(char_length(note)<=500)
);
create index if not exists lab_order_events_order_time_idx on public.lab_order_events(practice_id,lab_order_id,created_at desc);

create or replace function public.set_lab_order_updated_at()
returns trigger language plpgsql set search_path=public
as $$
begin
 new.updated_at:=now();
 return new;
end; $$;
drop trigger if exists lab_order_updated_at on public.lab_orders;
create trigger lab_order_updated_at before update on public.lab_orders
for each row execute function public.set_lab_order_updated_at();

create or replace function public.record_lab_order_event()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 if tg_op='INSERT' then
  insert into public.lab_order_events(practice_id,lab_order_id,event_status,note,actor_user_id)
  values(new.practice_id,new.id,new.status,'Lab order created',auth.uid());
 elsif new.status is distinct from old.status then
  insert into public.lab_order_events(practice_id,lab_order_id,event_status,note,actor_user_id)
  values(new.practice_id,new.id,new.status,'Status changed to '||new.status,auth.uid());
 end if;
 return new;
end; $$;
drop trigger if exists lab_order_event_after_write on public.lab_orders;
create trigger lab_order_event_after_write after insert or update on public.lab_orders
for each row execute function public.record_lab_order_event();

create or replace function public.prevent_lab_event_mutation()
returns trigger language plpgsql set search_path=public
as $$
begin
 raise exception 'Laboratory status history is append-only';
end; $$;
drop trigger if exists lab_order_events_immutable on public.lab_order_events;
create trigger lab_order_events_immutable before update or delete on public.lab_order_events
for each row execute function public.prevent_lab_event_mutation();

create or replace function public.transition_lab_order(
 p_order_id uuid,
 p_new_status text,
 p_note text default ''
) returns uuid language plpgsql security definer set search_path=public
as $$
declare v_order public.lab_orders%rowtype; v_user uuid;
begin
 v_user:=auth.uid();
 if v_user is null then raise exception 'Authentication required'; end if;
 if p_new_status not in ('SENT','RECEIVED','FITTED','CANCELLED') then raise exception 'Invalid laboratory status'; end if;
 if length(coalesce(p_note,''))>500 then raise exception 'Status note is too long'; end if;
 select * into v_order from public.lab_orders where id=p_order_id for update;
 if not found then raise exception 'Laboratory order not found'; end if;
 if not public.has_practice_role(v_order.practice_id,array['owner','admin','dentist','receptionist']) then
  raise exception 'Your clinic role cannot update laboratory orders';
 end if;
 if (v_order.status='DRAFT' and p_new_status not in ('SENT','CANCELLED'))
  or (v_order.status='SENT' and p_new_status not in ('RECEIVED','CANCELLED'))
  or (v_order.status='RECEIVED' and p_new_status not in ('FITTED','CANCELLED'))
  or v_order.status in ('FITTED','CANCELLED') then
  raise exception 'This laboratory status transition is not allowed';
 end if;
 update public.lab_orders set status=p_new_status,updated_at=now() where id=p_order_id;
 return p_order_id;
end; $$;

alter table public.lab_orders enable row level security;
alter table public.lab_order_events enable row level security;
create policy "clinic team read lab orders" on public.lab_orders for select to authenticated
 using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
create policy "clinical staff create lab orders" on public.lab_orders for insert to authenticated
 with check(created_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','dentist']));
create policy "authorized staff update lab orders" on public.lab_orders for update to authenticated
 using(public.has_practice_role(practice_id,array['owner','admin','dentist','receptionist']))
 with check(public.has_practice_role(practice_id,array['owner','admin','dentist','receptionist']));
create policy "clinic team read lab order history" on public.lab_order_events for select to authenticated
 using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
grant select,insert,update on public.lab_orders to authenticated;
grant select on public.lab_order_events to authenticated;
revoke all on function public.transition_lab_order(uuid,text,text) from public;
grant execute on function public.transition_lab_order(uuid,text,text) to authenticated;
