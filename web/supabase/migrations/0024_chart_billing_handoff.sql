-- Link clinical surface chart entries to reviewable estimates and invoices.
alter table public.tooth_surface_items
  add constraint tooth_surface_items_id_practice_unique unique (id, practice_id);

alter table public.treatment_plans
  add column source_surface_item_id uuid,
  add constraint treatment_plans_source_surface_same_practice_fk
    foreign key (source_surface_item_id, practice_id)
    references public.tooth_surface_items(id, practice_id);
create unique index treatment_plans_source_surface_unique
  on public.treatment_plans(source_surface_item_id)
  where source_surface_item_id is not null;
grant insert (source_surface_item_id) on public.treatment_plans to authenticated;

alter table public.invoices
  add column source_surface_item_id uuid,
  add constraint invoices_source_surface_same_practice_fk
    foreign key (source_surface_item_id, practice_id)
    references public.tooth_surface_items(id, practice_id);
create unique index invoices_source_surface_unique
  on public.invoices(source_surface_item_id)
  where source_surface_item_id is not null;

