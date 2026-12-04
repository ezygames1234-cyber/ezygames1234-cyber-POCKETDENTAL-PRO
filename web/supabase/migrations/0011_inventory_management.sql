-- POCKETDENTAL PRO: clinic-scoped stock, suppliers and immutable stock movement history.
create table if not exists public.inventory_items (
 id uuid primary key default gen_random_uuid(), practice_id uuid not null references public.practices(id) on delete cascade,
 branch_id uuid, item_name text not null, category text not null default 'GENERAL', unit text not null default 'PCS',
 reorder_level numeric(14,3) not null default 0 check(reorder_level>=0), current_stock numeric(14,3) not null default 0 check(current_stock>=0),
 is_active boolean not null default true, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 constraint inventory_items_branch_same_practice_fk foreign key(branch_id,practice_id) references public.branches(id,practice_id),
 constraint inventory_items_name_length check(char_length(btrim(item_name)) between 2 and 120),
 constraint inventory_items_category_length check(char_length(btrim(category)) between 2 and 60),
 constraint inventory_items_unit_length check(char_length(btrim(unit)) between 1 and 20),
 unique(id,practice_id), unique(practice_id,branch_id,item_name)
);
create index if not exists inventory_items_practice_name_idx on public.inventory_items(practice_id,item_name);
create table if not exists public.inventory_suppliers (
 id uuid primary key default gen_random_uuid(), practice_id uuid not null references public.practices(id) on delete cascade,
 supplier_name text not null, phone text not null default '', email text not null default '', notes text not null default '',
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 constraint inventory_suppliers_name_length check(char_length(btrim(supplier_name)) between 2 and 120),
 constraint inventory_suppliers_phone_length check(char_length(phone)<=30),
 constraint inventory_suppliers_email_length check(char_length(email)<=160),
 unique(id,practice_id)
);
create index if not exists inventory_suppliers_practice_name_idx on public.inventory_suppliers(practice_id,supplier_name);
create table if not exists public.inventory_movements (
 id uuid primary key default gen_random_uuid(), practice_id uuid not null references public.practices(id) on delete cascade,
 item_id uuid not null, supplier_id uuid, movement_type text not null check(movement_type in ('PURCHASE','USAGE','ADJUSTMENT_IN','ADJUSTMENT_OUT')),
 quantity numeric(14,3) not null check(quantity>0), unit_cost_paise bigint check(unit_cost_paise is null or unit_cost_paise>=0),
 reference text not null default '', notes text not null default '', recorded_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 constraint inventory_movements_item_same_practice_fk foreign key(item_id,practice_id) references public.inventory_items(id,practice_id),
 constraint inventory_movements_supplier_same_practice_fk foreign key(supplier_id,practice_id) references public.inventory_suppliers(id,practice_id),
 constraint inventory_movements_reference_length check(char_length(reference)<=120),
 constraint inventory_movements_notes_length check(char_length(notes)<=500),
 constraint inventory_purchase_requires_supplier check(movement_type<>'PURCHASE' or supplier_id is not null)
);
create index if not exists inventory_movements_practice_time_idx on public.inventory_movements(practice_id,created_at desc);
create index if not exists inventory_movements_item_time_idx on public.inventory_movements(item_id,created_at desc);
create or replace function public.apply_inventory_movement()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_stock numeric(14,3); v_delta numeric(14,3);
begin
 select current_stock into v_stock from public.inventory_items where id=new.item_id and practice_id=new.practice_id for update;
 if not found then raise exception 'Inventory item not found in this clinic'; end if;
 if new.movement_type in ('PURCHASE','ADJUSTMENT_IN') then v_delta:=new.quantity; else v_delta:=-new.quantity; end if;
 if v_stock+v_delta<0 then raise exception 'Insufficient stock. Available quantity: %',v_stock; end if;
 update public.inventory_items set current_stock=v_stock+v_delta where id=new.item_id and practice_id=new.practice_id;
 return new;
end; $$;
drop trigger if exists inventory_movement_apply on public.inventory_movements;
create trigger inventory_movement_apply before insert on public.inventory_movements for each row execute function public.apply_inventory_movement();
alter table public.inventory_items enable row level security;
alter table public.inventory_suppliers enable row level security;
alter table public.inventory_movements enable row level security;
create policy "clinic staff read inventory items" on public.inventory_items for select to authenticated
using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
create policy "inventory managers add items" on public.inventory_items for insert to authenticated
with check(created_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']));
create policy "inventory managers update items" on public.inventory_items for update to authenticated
using(public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']))
with check(public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']));
create policy "clinic staff read suppliers" on public.inventory_suppliers for select to authenticated
using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
create policy "inventory managers add suppliers" on public.inventory_suppliers for insert to authenticated
with check(created_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']));
create policy "clinic staff read stock movements" on public.inventory_movements for select to authenticated
using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
create policy "authorized staff record stock movements" on public.inventory_movements for insert to authenticated
with check(recorded_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist','accountant']));
grant select,insert on public.inventory_items to authenticated;
grant update(reorder_level,is_active) on public.inventory_items to authenticated;
grant select,insert on public.inventory_suppliers to authenticated;
grant select,insert on public.inventory_movements to authenticated;
