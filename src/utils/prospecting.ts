import type { Activity, Customer, ProspectSpokeWith, UnitOption, ProspectCase, ProspectEngagement, ProspectEvent, ProspectImportBatch, ProspectImportRow, ProspectStage } from '../types';

export type ProspectEngagementEvent = Pick<ProspectEvent, 'case_id' | 'outcome' | 'occurred_at'>;
export const CALL_OUTCOMES = ['reached', 'no_answer', 'do_not_contact'] as const;
export const CALL_OUTCOME_LABELS = { reached: 'Görüşüldü', no_answer: 'Ulaşılamadı', do_not_contact: 'Tekrar aranmak istemiyor' };
export const isProspectCall = (event: ProspectEngagementEvent): event is ProspectEngagementEvent & { outcome: typeof CALL_OUTCOMES[number] } =>
  CALL_OUTCOMES.some(outcome => outcome === event.outcome);

export function attachProspectHistory(records: ProspectCase[], events: ProspectEvent[]): ProspectCase[] {
  const histories = new Map<string, ProspectEvent[]>();
  for (const event of events) {
    const history = histories.get(event.case_id) || [];
    history.push(event); histories.set(event.case_id, history);
  }
  return attachEngagement(records, events).map(item => ({ ...item, history: histories.get(item.id) || [] }));
}

// Calls belong to the day they happened, independently of the next follow-up date/stage.
export function prospectCalls(records: ProspectCase[], day?: string) {
  return records.flatMap(item => (item.history || [])
    .filter(event => isProspectCall(event) && event.occurred_at && (!day || istanbulDate(event.occurred_at) === day))
    .map(event => ({ item, event })))
    .sort((a, b) => (b.event.occurred_at || '').localeCompare(a.event.occurred_at || '') || b.event.id.localeCompare(a.event.id));
}
export const emptyEngagement = (): ProspectEngagement => ({ conversations: 0, attempts: 0, plans: 0, imported: 0, crmEvents: 0, lastConversationAt: null });

// Source notes and imported history never count as a conversation recorded in this CRM.
export function attachEngagement(records: ProspectCase[], events: ProspectEngagementEvent[]): ProspectCase[] {
  const summaries = new Map(records.map(record => [record.id, emptyEngagement()]));
  for (const event of events) {
    const summary = summaries.get(event.case_id);
    if (!summary) continue;
    if (event.outcome === 'import') { summary.imported++; continue; }
    summary.crmEvents++;
    if (event.outcome === 'reached') {
      summary.conversations++;
      if (event.occurred_at && (!summary.lastConversationAt || Date.parse(event.occurred_at) > Date.parse(summary.lastConversationAt))) summary.lastConversationAt = event.occurred_at;
    } else if (event.outcome === 'no_answer') summary.attempts++;
    else if (event.outcome === 'plan') summary.plans++;
  }
  return records.map(record => ({ ...record, engagement: summaries.get(record.id)! }));
}

export function prospectEngagementStatus(item: ProspectCase): 'unknown' | 'reached' | 'unanswered' | 'imported' | 'planned' | 'untouched' {
  const history = item.engagement;
  if (!history) return 'unknown';
  if (history.conversations) return 'reached';
  if (history.attempts) return 'unanswered';
  if (history.imported) return 'imported';
  if (history.plans) return 'planned';
  return 'untouched';
}

export const ENGAGEMENT_LABELS = {
  unknown: 'Görüşme durumu doğrulanamadı', reached: 'CRM’de görüşüldü', unanswered: 'Arandı, ulaşılamadı',
  imported: 'Listede eski görüşme var', planned: 'Planlandı · Görüşme kaydı yok', untouched: 'Görüşme kaydı yok',
};

export const prospectSourceName = (item: ProspectCase) => item.source_metadata['Aktarım kaynağı'] || `${item.site_name} listesi`;

export const PROSPECT_STAGES: Record<ProspectStage, string> = {
  pool: 'Veri havuzu', new: 'Aranacak', follow_up: 'Takipte', meeting: 'Portföy görüşmesi',
  authorization: 'Yetkilendirme', other_agent: 'Başka emlakçıda', snoozed: 'İleri tarih',
  won: 'Portföye dönüştü', lost: 'Pasif',
};
export const ACTIVE_STAGES: ProspectStage[] = ['new', 'follow_up', 'meeting', 'authorization'];
export const WAITING_STAGES: ProspectStage[] = ['other_agent', 'snoozed'];
export const CLOSED_STAGES: ProspectStage[] = ['won', 'lost'];
export const normalizeSearch = (value: string) => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
export const normalizePhone = (value: string) => {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('0090')) digits = digits.slice(4);
  if (digits.length === 12 && digits.startsWith('90')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
};
export const istanbulDate = (value: string | Date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(value));
export const formatProspectDate = (value: string) => new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
}).format(new Date(value));
export const toIstanbulInput = (value: string) => {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
  return parts.replace(' ', 'T');
};
export const fromIstanbulInput = (value: string) => value ? new Date(`${value}:00+03:00`).toISOString() : null;

export function followUpState(item: ProspectCase, today = istanbulDate()): 'blocked' | 'closed' | 'pool' | 'undated' | 'overdue' | 'today' | 'planned' {
  if (item.contact.do_not_contact) return 'blocked';
  if (CLOSED_STAGES.includes(item.stage)) return 'closed';
  if (item.stage === 'pool' && !item.next_action_at) return 'pool';
  if (!item.next_action_at) return 'undated';
  const day = istanbulDate(item.next_action_at);
  return day < today ? 'overdue' : day === today ? 'today' : 'planned';
}

export function matchesProspect(item: ProspectCase, query: string): boolean {
  if (!query.trim()) return true;
  if (/^[+\d\s().-]+$/.test(query) && query.replace(/\D/g, '').length >= 7) {
    return normalizePhone(item.contact.phone).includes(normalizePhone(query));
  }
  const haystack = normalizeSearch([item.contact.name, item.contact.phone, item.site_name, item.block, item.unit,
    `${item.block}-${item.unit}`, item.last_note, item.search_notes || '', item.source_note, item.next_action,
    PROSPECT_STAGES[item.stage], ...Object.values(item.source_metadata)].join(' '));
  return normalizeSearch(query).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

const sheetStages: Record<string, ProspectStage> = {
  'Sınıflandırılmadı': 'pool', 'Aranacak': 'new', 'İletişime geçildi': 'follow_up',
  'Potansiyel portföy': 'follow_up', 'Portföy görüşmesi': 'meeting', 'Aktif portföy': 'won',
  'Başka emlakçıda': 'other_agent', 'Reddetti': 'lost', 'Kapandı / pasif': 'lost',
};

// CSV quoted commas, multiline notes and escaped quotes must survive import unchanged.
export function parseDelimited(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const header = input.split(/\r?\n/, 1)[0];
  const delimiter = header.includes('\t') ? '\t' : header.split(';').length > header.split(',').length ? ';' : ',';
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
    } else if (!quoted && char === delimiter) { row.push(cell); cell = ''; }
    else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && input[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('Dosyada kapanmamış bir metin alanı var. CSV dosyasını yeniden dışa aktarın.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}

export function parseProspectImport(text: string): ProspectImportBatch {
  if (text.trimStart().startsWith('{')) {
    try { return validateImport(JSON.parse(text)); }
    catch (error) { if (error instanceof SyntaxError) throw new Error('Aktarım dosyasının biçimi bozuk. Dosyayı yeniden seçin.'); throw error; }
  }
  const [headers, ...values] = parseDelimited(text);
  if (!headers || !['Kayıt ID', 'Daire', 'Malik', 'Telefon'].every(h => headers.includes(h))) {
    throw new Error('CRM_Kayitlar sayfasının CSV dosyasını veya hazırlanmış aktarım dosyasını seçin.');
  }
  const rows: ProspectImportRow[] = values.map((cells, i) => {
    const at = (label: string) => cells[headers.indexOf(label)]?.trim() || '';
    const unit = at('Daire'); const split = unit.indexOf('-');
    const sourceUrl = at('Kaynak kayıt');
    const sourceId = sourceUrl.match(/\/spreadsheets\/d\/([^/]+)/)?.[1];
    if (!sourceId) throw new Error(`${i + 2}. satırda kaynak tablo bağlantısı eksik.`);
    const rawStage = at('Güncel aşama • otomatik') || at('Başlangıç aşaması');
    const rawDate = at('Sonraki takip • otomatik');
    const warning = [at('Veri kontrolü'), rawDate ? 'Kaynak takip tarihi kontrol edilerek yeniden planlanmalı: ' + rawDate : '', rawStage && !sheetStages[rawStage] ? 'Bilinmeyen kaynak aşaması: ' + rawStage : ''].filter(Boolean).join(' · ');
    return {
      source_key: `${sourceId}:${at('Kayıt ID')}`, source_url: sourceUrl, name: at('Malik'), phone: at('Telefon'),
      site_name: 'Nef Çamlıtepe', block: split < 0 ? '' : unit.slice(0, split), unit: split < 0 ? unit : unit.slice(split + 1),
      stage: sheetStages[rawStage] || 'pool', do_not_contact: at('İletişim tercihi') === 'Aranmasın',
      transaction_type: at('İşlem türü') || 'Belirsiz', priority: at('Öncelik') || 'Normal',
      source_note: at('Kaynak notu'), source_metadata: { 'Kaynak aşaması': rawStage, 'Kullanım bilgisi': at('Kullanım bilgisi'), 'Diğer emlakçı': at('Diğer emlakçı'), 'Yetki bitişi': at('Diğer emlakçı yetki bitişi'), 'Son not': at('Son not • otomatik'), 'Kaynak takip tarihi': rawDate },
      data_warning: warning, next_action: at('Sonraki adım • otomatik'), next_action_at: null, events: [],
    };
  });
  return validateImport({ format: 'emlakcrm-prospecting-v1', source_name: 'Google E-Tablo', rows });
}

export function validateImport(value: unknown): ProspectImportBatch {
  if (!value || typeof value !== 'object') throw new Error('Aktarım dosyası geçersiz.');
  const batch = value as ProspectImportBatch;
  if (batch.format !== 'emlakcrm-prospecting-v1' || !Array.isArray(batch.rows) || !batch.rows.length || batch.rows.length > 1000) throw new Error('Aktarım dosyası 1–1000 kayıt içermeli.');
  const keys = new Set<string>();
  batch.rows.forEach((r, i) => {
    if (!r || typeof r !== 'object') throw new Error(`${i + 1}. kayıt geçersiz.`);
    for (const key of ['source_key', 'source_url', 'name', 'phone', 'site_name', 'block', 'unit', 'transaction_type', 'priority', 'source_note', 'data_warning', 'next_action'] as const) {
      if (typeof r[key] !== 'string' || r[key].length > 20000) throw new Error(`${i + 1}. kayıtta ${key} alanı geçersiz.`);
    }
    if (!r.name.trim() || !r.source_key.trim() || !r.site_name.trim() || !r.unit.trim() || keys.has(r.source_key)) throw new Error(`${i + 1}. kayıtta zorunlu alan eksik veya kayıt ID’si tekrarlanmış.`);
    keys.add(r.source_key);
    if (!Object.hasOwn(PROSPECT_STAGES, r.stage) || typeof r.do_not_contact !== 'boolean') throw new Error(`${i + 1}. kayıtta aşama veya iletişim tercihi geçersiz.`);
    if (r.next_action_at !== null && (typeof r.next_action_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(r.next_action_at) || !Number.isFinite(Date.parse(r.next_action_at)))) throw new Error(`${i + 1}. kayıtta takip tarihi geçersiz.`);
    if (!r.source_metadata || typeof r.source_metadata !== 'object' || Array.isArray(r.source_metadata) || Object.values(r.source_metadata).some(v => typeof v !== 'string')) throw new Error(`${i + 1}. kayıtta kaynak bilgisi geçersiz.`);
    if (!Array.isArray(r.events) || r.events.length > 1000) throw new Error(`${i + 1}. kayıtta görüşme geçmişi geçersiz.`);
    for (const event of r.events) {
      if (!event || typeof event.note !== 'string' || !event.note.trim() || !Object.hasOwn(PROSPECT_STAGES, event.stage) || typeof event.next_action !== 'string') throw new Error(`${i + 1}. kayıtta görüşme bilgisi eksik.`);
      if (event.date_precision && !['day', 'minute', 'unknown'].includes(event.date_precision)) throw new Error(`${i + 1}. kayıtta tarih hassasiyeti geçersiz.`);
      for (const date of [event.occurred_at, event.next_action_at]) if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(date) || !Number.isFinite(Date.parse(date)))) throw new Error(`${i + 1}. kayıtta görüşme tarihi geçersiz.`);
    }
    if (r.phone && normalizePhone(r.phone).length !== 10 && !r.data_warning.includes('Telefon biçimini kontrol edin')) r.data_warning = [r.data_warning, 'Telefon biçimini kontrol edin'].filter(Boolean).join(' · ');
    if (!r.phone && !r.data_warning.includes('Telefon eksik')) r.data_warning = [r.data_warning, 'Telefon eksik'].filter(Boolean).join(' · ');
  });
  const units = new Map<string, number>();
  for (const r of batch.rows) { const key = normalizeSearch(`${r.site_name}|${r.block}|${r.unit}`); units.set(key, (units.get(key) || 0) + 1); }
  for (const r of batch.rows) if ((units.get(normalizeSearch(`${r.site_name}|${r.block}|${r.unit}`)) || 0) > 1 && !r.data_warning.includes('daire')) r.data_warning = [r.data_warning, 'Aynı daire birden fazla kayıtta; birleştirmeden teyit edin'].filter(Boolean).join(' · ');
  return batch;
}

export const prospectSourceKind = (item: ProspectCase) => item.source_kind || 'list';
export const prospectOriginLabel = (item: ProspectCase) => prospectSourceKind(item) === 'fsbo' ? 'FSBO' : prospectSourceKind(item) === 'manual' ? 'Manuel kayıt' : 'Liste aktarımı';
export function safeProspectUrl(value: string): boolean {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}

export const prospectLocation = (item: ProspectCase) => [item.site_name, [item.block && `${item.block} blok`, item.unit && `Daire ${item.unit}`].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');

// --- Daire Defteri ---
export const SPOKE_WITH_LABELS: Record<ProspectSpokeWith, string> = { owner: 'Malik', management: 'Yönetim', tenant: 'Kiracı', agent: 'Başka emlakçı', other: 'Diğer' };
export const spokeWithLabel = (entry: { spoke_with?: ProspectSpokeWith | null; spoke_with_name?: string | null }) => {
  const role = entry.spoke_with ? SPOKE_WITH_LABELS[entry.spoke_with] : '';
  const name = (entry.spoke_with_name || '').trim();
  return name && role ? `${name} (${role})` : name || role;
};

export type LedgerActivity = Pick<Activity, 'id' | 'type' | 'customerId' | 'customerName' | 'propertyTitle' | 'date' | 'time' | 'description' | 'status' | 'unit_case_id' | 'unit_role'> & { phone: string };
export interface LedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD; bilinmiyorsa boş
  sort: string;
  who: string;
  kind: string;
  note: string;
  next?: string;
  contact: boolean; // gerçek temas/bilgi (plan değil)
  planned?: boolean; // randevu
  activityId?: string;
}

// "I2 d.41", "H3 blok daire 05", "G4-D:19" gibi yazımlar
export function unitMentions(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/(?<![\p{L}\d])([\p{L}]\d{0,2})[ ,./-]*(?:blok)?[ ,./-]*(?:daire|no|d)[ .:]*0*(\d{1,3})(?!\d)/giu)) {
    found.add(unitKey(match[1], match[2]));
  }
  return [...found];
}
export const unitKey = (block: string, unit: string) => `${normalizeSearch(block.trim())}|${unit.trim().replace(/^0+(?=\d)/, '')}`;

export function ledgerEntries(records: ProspectCase[], activities: LedgerActivity[]): Map<string, LedgerEntry[]> {
  const result = new Map<string, LedgerEntry[]>();
  const byPhone = new Map<string, ProspectCase[]>();
  const byUnit = new Map<string, ProspectCase[]>();
  const byCustomer = new Map<string, ProspectCase[]>();
  const byId = new Map(records.map(item => [item.id, item]));
  const push = <K,>(map: Map<K, ProspectCase[]>, key: K, item: ProspectCase) => map.set(key, [...(map.get(key) || []), item]);
  for (const item of records) {
    const phone = normalizePhone(item.contact.phone);
    if (phone.length === 10) push(byPhone, phone, item);
    if (item.contact.customer_id) push(byCustomer, item.contact.customer_id, item);
    if (item.block.trim() && item.unit.trim()) push(byUnit, unitKey(item.block, item.unit), item);
    result.set(item.id, (item.history || []).map(event => ({
      id: event.id,
      date: event.occurred_at ? istanbulDate(event.occurred_at) : '',
      sort: `${event.occurred_at ? istanbulDate(event.occurred_at) : ''}|${event.created_at}`,
      who: event.spoke_with ? spokeWithLabel({ spoke_with: event.spoke_with, spoke_with_name: event.spoke_with_name || (event.spoke_with === 'owner' ? item.contact.name : '') }) : event.outcome === 'plan' ? '' : `${item.contact.name} (Malik)`,
      kind: event.outcome === 'plan' ? 'Takip planı' : event.outcome === 'import' ? 'Eski liste kaydı' : event.outcome === 'no_answer' ? 'Ulaşılamadı' : event.outcome === 'do_not_contact' ? 'İletişim tercihi' : event.outcome === 'info' ? 'Bilgi' : 'Görüşme',
      note: event.note,
      next: event.next_action_at ? `${formatProspectDate(event.next_action_at)} — ${event.next_action}` : undefined,
      contact: event.outcome !== 'plan',
    })));
  }
  for (const activity of activities) {
    const matched = new Map<string, ProspectCase>();
    const explicit = activity.unit_case_id ? byId.get(activity.unit_case_id) : undefined;
    const planned = activity.status === 'Planlandı';
    // Formda seçilen daire kesindir; tahmine yalnız seçim yoksa bakılır. Seçimsiz randevu defterde gösterilmez.
    if (explicit) matched.set(explicit.id, explicit);
    else if (planned) continue;
    else {
    for (const item of byCustomer.get(activity.customerId) || []) matched.set(item.id, item);
    for (const item of byPhone.get(normalizePhone(activity.phone)) || []) matched.set(item.id, item);
    const mentions = unitMentions(`${activity.customerName || ''}\n${activity.description || ''}`);
    // Metinde açık daire varsa, aynı kişinin diğer dairelerine yazma.
    if (mentions.length) {
      const named = mentions.flatMap(key => byUnit.get(key) || []);
      const text = normalizeSearch(`${activity.customerName || ''} ${activity.description || ''} ${activity.propertyTitle || ''}`);
      const sites = new Set(named.map(item => item.site_name));
      // Aynı blok/daire birden çok sitede varsa yalnız metinde adı geçen siteye yaz.
      const safe = sites.size <= 1 ? named : named.filter(item => text.includes(normalizeSearch(item.site_name)));
      if (safe.length) { matched.clear(); for (const item of safe) matched.set(item.id, item); }
    }
    }
    for (const item of matched.values()) result.get(item.id)!.push({
      id: `activity-${activity.id}`, activityId: activity.id, date: activity.date || '', sort: `${activity.date || ''}|${activity.time || ''}`,
      who: activity.unit_role ? spokeWithLabel({ spoke_with: activity.unit_role, spoke_with_name: activity.customerName }) : activity.customerName || '',
      kind: planned ? `Randevu · ${activity.type}${activity.time ? ` · ${activity.time.slice(0, 5)}` : ''}` : activity.type,
      note: activity.description || '', contact: !planned, planned,
    });
  }
  for (const item of records) {
    const entries = result.get(item.id)!;
    // Kartta duran ama geçmişte karşılığı olmayan not kaybolmasın.
    const day = item.last_contact_at ? istanbulDate(item.last_contact_at) : '';
    if (item.last_note.trim() && !entries.some(entry => entry.note.trim() === item.last_note.trim()) && !entries.some(entry => day && entry.date === day)) {
      entries.push({ id: `note-${item.id}`, date: day, sort: `${day}|`, who: `${item.contact.name} (Malik)`, kind: 'Kart notu', note: item.last_note, contact: true });
    }
    entries.sort((a, b) => b.sort.localeCompare(a.sort));
  }
  return result;
}

export const compareUnits = (a: ProspectCase, b: ProspectCase) =>
  a.block.localeCompare(b.block, 'tr', { numeric: true }) || a.unit.localeCompare(b.unit, 'tr', { numeric: true }) || a.contact.name.localeCompare(b.contact.name, 'tr');

// Excel'in Türkçe kurulumu noktalı virgül bekler; formül gibi başlayan hücreler etkisizleştirilir.
export const toCsv = (rows: string[][]) => '\uFEFF' + rows.map(row => row.map(cell => {
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return `"${safe.replace(/"/g, '""')}"`;
}).join(';')).join('\r\n');

// --- Daire seçici ---
export const unitLabel = (item: { site_name: string; block: string; unit: string }) =>
  [item.site_name, [item.block.trim(), item.unit.trim() && `D.${item.unit.trim()}`].filter(Boolean).join(' ')].filter(Boolean).join(' · ');

const unitNumber = (value: string) => normalizeSearch(value.trim()).replace(/^0+(?=\d)/, '');
export function searchUnits(units: UnitOption[], query: string): UnitOption[] {
  const text = normalizeSearch(query).replace(/([a-z]\d{1,2})d(\d)/g, '$1 $2').replace(/\bd\.?(?=\d)/g, '');
  const tokens = text.split(/[\s,./-]+/).filter(token => token && !['blok', 'daire', 'd', 'no'].includes(token));
  if (!tokens.length) return [];
  const digits = normalizePhone(query);
  if (/^[+\d\s().-]+$/.test(query) && digits.length >= 7) return units.filter(item => normalizePhone(item.contact.phone).includes(digits));
  return units.filter(item => {
    const block = normalizeSearch(item.block.trim()); const unit = unitNumber(item.unit);
    const words = normalizeSearch(`${item.site_name} ${item.contact.name}`).split(/\s+/);
    return tokens.every(token => token === block || unitNumber(token) === unit || (/[^\d]/.test(token) && words.some(word => word.startsWith(token))));
  }).sort((a, b) => a.site_name.localeCompare(b.site_name, 'tr') || a.block.localeCompare(b.block, 'tr', { numeric: true }) || a.unit.localeCompare(b.unit, 'tr', { numeric: true }));
}

const TITLES = new Set(['bey', 'hanim', 'nef', 'mal', 'sahibi', 'malik', 'kiracisi', 'camlitepe', 'kiralik', 'satilik', 'fsbo', 'emlak']);
const nameWords = (value: string) => [...new Set(normalizeSearch(value).split(/[^\p{L}]+/u).filter(word => word.length > 1 && !TITLES.has(word)))];
export function suggestUnits(units: UnitOption[], person: { customerId: string; name: string; phone: string; note: string }): Array<{ unit: UnitOption; reason: string }> {
  const phone = normalizePhone(person.phone); const words = nameWords(person.name);
  const mentions = new Set(unitMentions(`${person.name}\n${person.note}`));
  const found: Array<{ unit: UnitOption; reason: string; rank: number }> = [];
  for (const unit of units) {
    if (person.customerId && unit.contact.customer_id === person.customerId) found.push({ unit, reason: 'Bu müşteri dairenin maliki', rank: 0 });
    else if (unit.block.trim() && mentions.has(unitKey(unit.block, unit.unit))) found.push({ unit, reason: 'Yazdığın metinde bu daire geçiyor', rank: 1 });
    else if (phone.length === 10 && normalizePhone(unit.contact.phone) === phone) found.push({ unit, reason: 'Telefonu malikle aynı', rank: 2 });
    else {
      const owner = nameWords(unit.contact.name);
      const [small, large] = words.length <= owner.length ? [words, owner] : [owner, words];
      if (small.length >= 2 && small.every(word => large.includes(word))) found.push({ unit, reason: 'Adı malike benziyor; bu daire olabilir mi?', rank: 3 });
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map(({ unit, reason }) => ({ unit, reason }));
}

export function defaultUnitRole(unit: UnitOption | null, customer?: { id?: string; name?: string; phone?: string; customerType?: Customer['customerType'] | '' } | null): ProspectSpokeWith {
  if (unit && customer) {
    if (customer.id && unit.contact.customer_id === customer.id) return 'owner';
    if (normalizePhone(customer.phone || '').length === 10 && normalizePhone(customer.phone || '') === normalizePhone(unit.contact.phone)) return 'owner';
  }
  switch (customer?.customerType) {
    case 'Mal Sahibi': case 'Satıcı': return unit?.contact.customer_id && unit.contact.customer_id !== customer.id ? 'other' : 'owner';
    case 'Emlakçı': return 'agent';
    case 'Kiracı': return 'tenant';
    default: return 'other';
  }
}
