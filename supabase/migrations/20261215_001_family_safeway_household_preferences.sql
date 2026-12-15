-- Household-approved Safeway product selections; no automatic cart mutations.
create table if not exists public.family_safeway_preferences (
 household_id uuid not null references public.family_households(id) on delete cascade,
 ingredient_key text not null check (char_length(ingredient_key) between 1 and 150),
 search_phrase text not null check (char_length(search_phrase) between 1 and 150),
 product_name text check (product_name is null or char_length(product_name) between 1 and 200),
 product_id text check (product_id is null or product_id ~ '^[0-9]{5,30}$'),
 package_size text check (package_size is null or char_length(package_size) between 1 and 100),
 store_id text not null default '1477' check (store_id ~ '^[0-9]{1,10}$'),
 approved_at timestamptz,
 approved_by uuid references auth.users(id),
 updated_at timestamptz not null default now(),
 primary key(household_id,ingredient_key),
 constraint approved_product_complete check (
  (product_id is null and product_name is null and approved_at is null and approved_by is null)
  or (product_id is not null and product_name is not null and approved_at is not null and approved_by is not null)
 )
);
create index if not exists idx_family_safeway_preferences_updated
 on public.family_safeway_preferences(household_id,updated_at desc);
alter table public.family_safeway_preferences enable row level security;
revoke all on public.family_safeway_preferences from public,anon;
grant select,insert,update,delete on public.family_safeway_preferences to authenticated;
create policy "Household members read Safeway preferences" on public.family_safeway_preferences
 for select to authenticated using ((select private.is_family_member(household_id)));
create policy "Household members add Safeway preferences" on public.family_safeway_preferences
 for insert to authenticated with check (
  (select private.is_family_member(household_id)) and (approved_by is null or approved_by=(select auth.uid()))
 );
create policy "Household members edit Safeway preferences" on public.family_safeway_preferences
 for update to authenticated using ((select private.is_family_member(household_id)))
 with check ((select private.is_family_member(household_id)) and (approved_by is null or approved_by=(select auth.uid())));
create policy "Household members delete Safeway preferences" on public.family_safeway_preferences
 for delete to authenticated using ((select private.is_family_member(household_id)));
