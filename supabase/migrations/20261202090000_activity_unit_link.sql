-- Aktivite ↔ daire bağı (Daire Defteri). Portföy olmayan daireler için de geçerlidir.
begin;
alter table public.activities
  add column unit_case_id uuid,
  add column unit_role text check (unit_role in ('owner','management','tenant','agent','other')),
  add constraint activities_unit_case_owner foreign key (unit_case_id, user_id) references public.prospecting_cases(id, user_id);
create index activities_unit_case_idx on public.activities(unit_case_id) where unit_case_id is not null;
alter table public.prospecting_cases add column property_id text references public.properties(id) on delete set null;

-- Malikle görüşme daireye bağlanınca hiç başlanmamış kayıt "Takipte" olur; başka aşamalara dokunulmaz.
create function public.activity_unit_started() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.unit_case_id is not null and new.unit_role = 'owner' and coalesce(new.status,'') <> 'Planlandı' then
    update public.prospecting_cases set stage = 'follow_up', version = version + 1
      where id = new.unit_case_id and user_id = new.user_id and stage = 'pool';
  end if;
  return null;
end;
$$;
revoke all on function public.activity_unit_started() from public, anon;
create trigger activity_unit_started after insert or update of unit_case_id, unit_role, status on public.activities
  for each row execute function public.activity_unit_started();

-- Listede olmayan daireyi ekler; aynı site/blok/daire varsa onu döndürür.
create function public.prospecting_add_unit(p_input jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid(); office uuid; person uuid; cid uuid;
  v_site text := trim(coalesce(p_input->>'site_name','')); v_site_id text := nullif(p_input->>'site_id','');
  v_block text := trim(coalesce(p_input->>'block','')); v_unit text := trim(coalesce(p_input->>'unit',''));
  v_name text := trim(coalesce(p_input->>'owner_name',''));
  v_phone text := right(regexp_replace(coalesce(p_input->>'owner_phone',''),'[^0-9]','','g'),10);
begin
  if uid is null then raise exception 'Oturum gerekli'; end if;
  if v_site = '' or v_unit = '' or length(v_site) > 200 or length(v_block) > 50 or length(v_unit) > 50 or length(v_name) > 200 then
    raise exception 'Site ve daire numarası gerekli'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select id into cid from public.prospecting_cases where user_id = uid
    and (lower(trim(site_name)) = lower(v_site) or (v_site_id is not null and site_id = v_site_id))
    and lower(trim(block)) = lower(v_block)
    and regexp_replace(lower(trim(unit)),'^0+([0-9])','\1') = regexp_replace(lower(v_unit),'^0+([0-9])','\1')
    order by created_at limit 1;
  if found then return cid; end if;
  if length(v_phone) <> 10 then v_phone := ''; end if;
  select office_id into office from public.profiles where id = uid;
  insert into public.prospecting_contacts(user_id,office_id,identity_key,name,phone)
    values(uid,office,
      case when v_name = '' then md5('unknown|'||lower(v_site)||'|'||lower(v_block)||'|'||lower(v_unit)) else md5(lower(v_name)||'|'||v_phone) end,
      case when v_name = '' then 'Malik bilinmiyor' else v_name end,v_phone)
    on conflict(user_id,identity_key) do update set identity_key = excluded.identity_key returning id into person;
  insert into public.prospecting_cases(user_id,office_id,contact_id,site_name,site_id,block,unit,source_kind,source_key,source_url,source_metadata,transaction_type,stage)
    values(uid,office,person,v_site,v_site_id,v_block,v_unit,'manual','manual:'||gen_random_uuid()::text,'',
      jsonb_build_object('Eklenme biçimi','Görüşme formundan'),'Belirsiz','pool') returning id into cid;
  return cid;
end;
$$;
revoke all on function public.prospecting_add_unit(jsonb) from public, anon;
grant execute on function public.prospecting_add_unit(jsonb) to authenticated;

-- Daire portföye dönüştü: ilan bağlanır, görüşme geçmişi aynen kalır.
create function public.prospecting_convert_unit(p_case_id uuid, p_property_id text) returns void
language plpgsql security invoker set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Oturum gerekli'; end if;
  if not exists(select 1 from public.properties where id = p_property_id and user_id = uid) then raise exception 'İlan bulunamadı'; end if;
  update public.prospecting_cases set property_id = p_property_id, stage = 'won', next_action = '', next_action_at = null,
    closed_reason = 'Portföye dönüştü', version = version + 1 where id = p_case_id and user_id = uid;
  if not found then raise exception 'Daire kaydı bulunamadı'; end if;
end;
$$;
revoke all on function public.prospecting_convert_unit(uuid,text) from public, anon;
grant execute on function public.prospecting_convert_unit(uuid,text) to authenticated;
commit;
