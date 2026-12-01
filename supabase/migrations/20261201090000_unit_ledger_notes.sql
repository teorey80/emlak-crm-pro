-- Daire Defteri: malikten veya üçüncü kişiden (yönetim, kiracı, emlakçı) gelen notlar.
-- 'info' notları malikle görüşme sayılmaz ve arama aktivitesi üretmez.
begin;
alter table public.prospecting_events drop constraint prospecting_events_outcome_check;
alter table public.prospecting_events add constraint prospecting_events_outcome_check
  check (outcome in ('reached','no_answer','plan','do_not_contact','import','info'));
alter table public.prospecting_events
  add column spoke_with text check (spoke_with in ('owner','management','tenant','agent','other')),
  add column spoke_with_name text not null default '' check (length(spoke_with_name) <= 200);

create function public.prospecting_add_note(p_input jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid(); c public.prospecting_cases; blocked boolean; event uuid;
  request uuid := (p_input->>'request_id')::uuid;
  who text := p_input->>'spoke_with';
  body text := trim(coalesce(p_input->>'note',''));
  day date := (p_input->>'date')::date;
  due timestamptz := (p_input->>'next_action_at')::timestamptz;
  action text := trim(coalesce(p_input->>'next_action',''));
  new_stage text := p_input->>'stage';
  closing boolean; occurred timestamptz;
begin
  if uid is null or request is null then raise exception 'Oturum ve işlem kimliği gerekli'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  -- Cevabı kaybolan istek tekrarlanırsa ikinci not oluşmaz.
  select id into event from public.prospecting_events where user_id = uid and request_id = request;
  if found then return event; end if;
  select * into c from public.prospecting_cases where id = (p_input->>'case_id')::uuid and user_id = uid for update;
  if not found then raise exception 'Daire kaydı bulunamadı'; end if;
  if who is null or who not in ('owner','management','tenant','agent','other') then raise exception 'Kiminle görüşüldüğünü seçin'; end if;
  if body = '' or length(body) > 20000 then raise exception 'Not gerekli (en fazla 20.000 karakter)'; end if;
  if day is null or day > (now() at time zone 'Europe/Istanbul')::date then raise exception 'Görüşme tarihi boş veya gelecekte olamaz'; end if;
  new_stage := coalesce(nullif(new_stage,''), c.stage);
  closing := new_stage in ('won','lost');
  select do_not_contact into blocked from public.prospecting_contacts where id = c.contact_id and user_id = uid;
  if due is not null then
    if blocked then raise exception 'Bu kişi aranmak istemiyor; takip tarihi verilemez.'; end if;
    if closing then raise exception 'Kapanan kayda takip tarihi verilemez'; end if;
    if due <= now() or action = '' then raise exception 'Gelecekte bir takip tarihi ve sonraki adım gerekli'; end if;
  end if;
  occurred := least((day + time '12:00') at time zone 'Europe/Istanbul', now());
  insert into public.prospecting_events(user_id,case_id,request_id,occurred_at,date_precision,outcome,note,stage,next_action,next_action_at,spoke_with,spoke_with_name)
    values(uid,c.id,request,occurred,'day',case when who = 'owner' then 'reached' else 'info' end,body,new_stage,
      case when due is null then '' else action end,due,who,trim(coalesce(p_input->>'spoke_with_name','')))
    returning id into event;
  update public.prospecting_cases set stage = new_stage, last_note = body,
    search_notes = concat_ws(E'\n',nullif(search_notes,''),nullif(trim(coalesce(p_input->>'spoke_with_name','')),''),body),
    last_contact_at = case when who = 'owner' then greatest(last_contact_at,occurred) else last_contact_at end,
    -- Takip tarihi verilmediyse mevcut plan korunur.
    next_action = case when closing then '' when due is not null then action else next_action end,
    next_action_at = case when closing then null when due is not null then due else next_action_at end,
    closed_reason = case when closing then case when c.stage = new_stage and c.closed_reason <> '' then c.closed_reason else left(body,2000) end else '' end,
    version = version + 1 where id = c.id;
  return event;
end;
$$;
revoke all on function public.prospecting_add_note(jsonb) from public, anon;
grant execute on function public.prospecting_add_note(jsonb) to authenticated;

-- Eski kiralama kapanışları "Diğer" yerine mevcut "Kira Kontratı" tipiyle görünsün.
update public.activities set type = 'Kira Kontratı' where id like 'rental-activity-%' and type = 'Diğer';
commit;
