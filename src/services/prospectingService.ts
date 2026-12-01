import { supabase } from './supabaseClient';
import type { Activity, UnitOption, UnitSelection, ProspectNoteInput, ProspectCase, ProspectEvent, ProspectEventInput, ProspectImportRow, ProspectStartInput, ProspectActivitySource } from '../types';
import { attachProspectHistory, type LedgerActivity } from '../utils/prospecting';

export interface ProspectingRepository {
  start?: (input: ProspectStartInput) => Promise<string>;
  activity?: (id: string) => Promise<ProspectActivitySource>;
  list: () => Promise<ProspectCase[]>;
  history: (id: string) => Promise<ProspectEvent[]>;
  record: (input: ProspectEventInput) => Promise<void>;
  addNote?: (input: ProspectNoteInput) => Promise<void>;
  activities?: () => Promise<LedgerActivity[]>;
  importRows: (rows: ProspectImportRow[]) => Promise<{ added: number; skipped: number }>;
}

export function prospectingError(error: unknown): string {
  const issue = error as { code?: string; message?: string };
  if (issue?.code === '42P01' || issue?.code === 'PGRST205' || issue?.code === 'PGRST202') return 'Portföy Takibi henüz bu hesapta etkinleştirilmedi. Kurulum tamamlandıktan sonra yeniden deneyin.';
  return issue?.message || 'İşlem tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyin.';
}

async function listCases() {
    // Load every page before filtering: older records never disappear from search.
    const records: ProspectCase[] = [];
    let cursor: string | undefined;
    while (true) {
      let query = supabase.from('prospecting_cases').select('*, contact:prospecting_contacts!inner(id,name,phone,do_not_contact,customer_id)').order('id').limit(500);
      if (cursor) query = query.gt('id', cursor);
      const { data, error } = await query;
      if (error) throw error;
      const page = data as unknown as ProspectCase[];
      records.push(...page);
      if (page.length < 500) return records;
      cursor = page[page.length - 1].id;
    }
}

async function listEngagementEvents() {
  const events: ProspectEvent[] = [];
  let cursor: string | undefined;
  while (true) {
    let query = supabase.from('prospecting_events').select('*').order('id').limit(500);
    if (cursor) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error) throw error;
    const page = data as ProspectEvent[];
    events.push(...page);
    if (page.length < 500) return events;
    cursor = page[page.length - 1].id;
  }
}

// --- Daire seçici (arama/aktivite formları) ---
export async function listUnits(userId: string): Promise<UnitOption[]> {
  const rows: UnitOption[] = [];
  while (true) {
    const { data, error } = await supabase.from('prospecting_cases')
      .select('id,site_name,block,unit,stage,property_id,contact:prospecting_contacts!inner(id,name,phone,customer_id)')
      .eq('user_id', userId).order('id').range(rows.length, rows.length + 499);
    if (error) throw error;
    rows.push(...(data as unknown as UnitOption[]));
    if (data.length < 500) return rows;
  }
}

export async function addUnit(input: { site_id: string | null; site_name: string; block: string; unit: string; owner_name: string; owner_phone: string }): Promise<string> {
  const { data, error } = await supabase.rpc('prospecting_add_unit', { p_input: input });
  if (error) throw error;
  return data as string;
}

// Mevcut bir malik bağının üzerine yazmaz.
export async function linkUnitOwner(contactId: string, customerId: string): Promise<void> {
  const { error } = await supabase.from('prospecting_contacts').update({ customer_id: customerId }).eq('id', contactId).is('customer_id', null);
  if (error) throw error;
}
export async function linkSelectedOwner(selection: UnitSelection | null, customerId: string): Promise<void> {
  if (selection?.role === 'owner' && selection.linkOwner && selection.contactId) await linkUnitOwner(selection.contactId, customerId);
}

export async function convertUnit(caseId: string, propertyId: string): Promise<void> {
  const { error } = await supabase.rpc('prospecting_convert_unit', { p_case_id: caseId, p_property_id: propertyId });
  if (error) throw error;
}

export async function unitsById(ids: string[]): Promise<UnitOption[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('prospecting_cases')
    .select('id,site_name,block,unit,stage,property_id,contact:prospecting_contacts!inner(id,name,phone,customer_id)').in('id', ids);
  if (error) throw error;
  return data as unknown as UnitOption[];
}
export async function customerUnits(customerId: string): Promise<UnitOption[]> {
  const { data, error } = await supabase.from('prospecting_cases')
    .select('id,site_name,block,unit,stage,property_id,contact:prospecting_contacts!inner(id,name,phone,customer_id)').eq('contact.customer_id', customerId);
  if (error) throw error;
  return data as unknown as UnitOption[];
}

export const prospectingRepository: ProspectingRepository = {
  async start(input) {
    const { data, error } = await supabase.rpc('prospecting_start', { p_input: input });
    if (error) throw error;
    window.dispatchEvent(new Event('crm-tags-changed'));
    return data as string;
  },
  async activity(id) {
    const [activityResult, linkResult] = await Promise.all([
      supabase.from('activities').select('*').eq('id', id).single(),
      supabase.from('prospecting_activity_links').select('case_id').eq('activity_id', id).maybeSingle(),
    ]);
    if (activityResult.error) throw activityResult.error;
    if (linkResult.error) throw linkResult.error;
    const activity = activityResult.data as ProspectActivitySource['activity'];
    const { data: customer, error } = await supabase.from('customers').select('id,name,phone').eq('id', activity.customerId).single();
    if (error) throw error;
    return { activity, customer, linkedCaseId: linkResult.data?.case_id };
  },
  async list() {
    // A history read failure must not label real conversations as untouched.
    const [records, events, sites] = await Promise.all([listCases(), listEngagementEvents(), supabase.from('sites').select('id,name')]);
    if (sites.error) throw sites.error;
    const names = new Map((sites.data || []).map(site=>[site.id,site.name]));
    return attachProspectHistory(records.map(record=>({...record,site_name:names.get(record.site_id) || record.site_name})), events);
  },
  async history(id) {
    const events: ProspectEvent[] = [];
    let cursor: string | undefined;
    while (true) {
      let query = supabase.from('prospecting_events').select('*').eq('case_id', id).order('id').limit(500);
      if (cursor) query = query.gt('id', cursor);
      const { data, error } = await query;
      if (error) throw error;
      const page = data as ProspectEvent[];
      events.push(...page);
      if (page.length < 500) return events.sort((a, b) => (b.occurred_at || '').localeCompare(a.occurred_at || '') || b.created_at.localeCompare(a.created_at));
      cursor = page[page.length - 1].id;
    }
  },
  async record(input) {
    const { error } = await supabase.rpc('prospecting_record_event', { p_input: input });
    if (error) throw error;
    window.dispatchEvent(new Event('crm-tags-changed'));
  },
  async addNote(input) {
    const { error } = await supabase.rpc('prospecting_add_note', { p_input: input });
    if (error) throw error;
    window.dispatchEvent(new Event('crm-tags-changed'));
  },
  async activities() {
    // Portföy Takibi dışında girilen aktiviteler; daireyle telefon veya metin üzerinden eşleşir.
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth.session?.user.id;
    if (!uid) return [];
    const readAll = async <T,>(page: (from: number) => PromiseLike<{ data: T[] | null; error: unknown }>) => {
      const rows: T[] = [];
      while (true) {
        const { data, error } = await page(rows.length);
        if (error) throw error;
        rows.push(...(data || []));
        if ((data || []).length < 500) return rows;
      }
    };
    const [activities, customers] = await Promise.all([
      readAll<Pick<Activity, 'id' | 'type' | 'customerId' | 'customerName' | 'propertyTitle' | 'date' | 'time' | 'description' | 'status' | 'unit_case_id' | 'unit_role'>>(from => supabase.from('activities').select('id,type,customerId,customerName,propertyTitle,date,time,description,status,unit_case_id,unit_role').eq('user_id', uid).is('prospecting_event_id', null).order('id').range(from, from + 499)),
      readAll<{ id: string; phone: string | null }>(from => supabase.from('customers').select('id,phone').eq('user_id', uid).order('id').range(from, from + 499)),
    ]);
    const phones = new Map(customers.map(customer => [customer.id, customer.phone || '']));
    return activities.map(activity => ({ ...activity, phone: phones.get(activity.customerId) || '' }));
  },
  async importRows(rows) {
    const { data, error } = await supabase.rpc('prospecting_import', { p_rows: rows });
    if (error) throw error;
    return data as { added: number; skipped: number };
  },
};
