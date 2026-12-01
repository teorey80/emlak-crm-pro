import test from 'node:test';
import assert from 'node:assert/strict';
import { searchUnits, suggestUnits, defaultUnitRole, ledgerEntries, toCsv, unitMentions, attachProspectHistory, prospectCalls, attachEngagement, prospectEngagementStatus, prospectSourceName, followUpState, fromIstanbulInput, matchesProspect, normalizePhone, normalizeSearch, parseDelimited, parseProspectImport, toIstanbulInput, validateImport } from './prospecting.ts';
import type { UnitOption, ProspectCase, ProspectImportRow, ProspectEvent } from '../types.ts';

const row = (source_key = 'sheet:1'): ProspectImportRow => ({ source_key, source_url: '', name: 'Örnek Malik', phone: '0532 000 00 00', site_name: 'Örnek Site', block: 'A', unit: '03', stage: 'new', do_not_contact: false, transaction_type: 'Belirsiz', priority: 'Normal', source_note: '', source_metadata: {}, data_warning: '', next_action: '', next_action_at: null, events: [] });
const item = (stage: ProspectCase['stage'], due: string | null, blocked = false): ProspectCase => ({ ...row(), id: '1', contact_id: 'c', contact: { id: 'c', name: 'Örnek', phone: '5320000000', do_not_contact: blocked }, stage, next_action_at: due, last_note: '', last_contact_at: null, closed_reason: '', version: 1, created_at: '' });

test('CSV keeps multiline notes, delimiters, leading zeroes and escaped quotes', () => {
  assert.deepEqual(parseDelimited('\uFEFFMalik,Daire,Not\r\n"A, B",03,"Birinci satır\nİkinci ""alıntı"""'), [['Malik','Daire','Not'],['A, B','03','Birinci satır\nİkinci "alıntı"']]);
  assert.deepEqual(parseDelimited('Malik;Daire\nAli;03'), [['Malik','Daire'],['Ali','03']]);
  assert.throws(() => parseDelimited('a,b\n"eksik,b'), /kapanmamış/);
});
test('Turkish search and telephone normalization', () => {
  assert.equal(normalizeSearch('ÇEKMEKÖY Işık İREM'), normalizeSearch('cekmekoy isik irem'));
  assert.equal(normalizePhone('+90 (532) 000 00 00'), '5320000000');
  assert.equal(normalizePhone('0090 5320000000'), '5320000000');
});
test('Search finds region metadata, historical notes and formatted phone numbers', () => {
  const candidate = { ...item('follow_up', null), site_name: 'Nef Çamlıtepe', source_metadata: { 'Bölge': 'Çekmeköy' }, search_notes: 'Önceki not: Temmuzda satış düşünüyor.' };
  assert.equal(matchesProspect(candidate, 'nef çekmeköy'), true);
  assert.equal(matchesProspect(candidate, 'temmuz'), true);
  assert.equal(matchesProspect(candidate, '0532 000 00 00'), true);
  assert.equal(matchesProspect(candidate, '+90 (532) 000 00 00'), true);
  assert.equal(matchesProspect(candidate, 'başka site'), false);
});
test('Istanbul dates round trip regardless of machine timezone', () => {
  assert.equal(fromIstanbulInput('2026-09-17T09:30'), '2026-09-17T06:30:00.000Z');
  assert.equal(toIstanbulInput('2026-09-17T06:30:00Z'), '2026-09-17T09:30');
});
test('Overdue work remains visible; blocked and completed records leave the queue', () => {
  assert.equal(followUpState(item('follow_up', '2026-09-15T12:00:00Z'), '2026-09-17'), 'overdue');
  assert.equal(followUpState(item('new', null), '2026-09-17'), 'undated');
  assert.equal(followUpState(item('new', null, true), '2026-09-17'), 'blocked');
  assert.equal(followUpState(item('won', null), '2026-09-17'), 'closed');
  assert.equal(followUpState(item('pool', null), '2026-09-17'), 'pool');
  assert.equal(followUpState(item('pool', '2026-09-17T06:00:00Z'), '2026-09-17'), 'today');
  assert.equal(followUpState(item('snoozed', '2026-10-17T06:00:00Z'), '2026-09-17'), 'planned');
});
test('Source IDs prevent duplicates, unit conflicts are retained for review', () => {
  assert.throws(() => validateImport({ format: 'emlakcrm-prospecting-v1', rows: [row(), row()] }), /tekrarlanmış/);
  const result = validateImport({ format: 'emlakcrm-prospecting-v1', rows: [row(), { ...row('sheet:2'), name: 'Diğer malik' }] });
  assert.equal(result.rows.length, 2);
  assert.ok(result.rows.every(r => r.data_warning.includes('daire')));
  assert.equal(result.rows[0].unit, '03');
});
test('Unknown stages and invalid dates cannot be silently imported', () => {
  assert.throws(() => validateImport({ format: 'emlakcrm-prospecting-v1', rows: [{ ...row(), stage: 'unexpected' }] }), /aşama/);
  assert.throws(() => validateImport({ format: 'emlakcrm-prospecting-v1', rows: [{ ...row(), next_action_at: 'yesterday' }] }), /tarihi/);
});
test('Repeated preview does not duplicate data warnings', () => {
  const batch = validateImport({ format: 'emlakcrm-prospecting-v1', rows: [{ ...row(), phone: '' }] });
  assert.equal(validateImport(batch).rows[0].data_warning, 'Telefon eksik');
});
test('CSV imports retain source notes and opt-outs, without guessing follow-up dates', () => {
  const source = 'https://docs.google.com/spreadsheets/d/sheet-id/edit#range=A3:N3';
  const csv = 'Kayıt ID,Daire,Malik,Telefon,Güncel aşama • otomatik,İletişim tercihi,Kaynak kayıt,Kaynak notu,Sonraki takip • otomatik\nNEF-1,H1-03,Örnek,05320000000,Kapandı / pasif,Aranmasın,' + source + ',Eski not,17.09.2026';
  const imported = parseProspectImport(csv).rows[0];
  assert.equal(imported.source_key, 'sheet-id:NEF-1');
  assert.equal(imported.do_not_contact, true);
  assert.equal(imported.source_note, 'Eski not');
  assert.equal(imported.unit, '03');
  assert.equal(imported.next_action_at, null);
  assert.match(imported.data_warning, /17.09.2026/);
});

test('Imported notes and imported conversations cannot become CRM conversations', () => {
  const record = { ...item('meeting', null), source_note: 'Daha önce konuşulmuş', last_contact_at: '2026-09-16T10:00:00Z' };
  assert.equal(prospectEngagementStatus(record), 'unknown');
  assert.equal(prospectEngagementStatus(attachEngagement([record], [])[0]), 'untouched');
  const imported = attachEngagement([record], [{ case_id: record.id, outcome: 'import', occurred_at: record.last_contact_at }])[0];
  assert.equal(prospectEngagementStatus(imported), 'imported');
  assert.equal(imported.engagement?.conversations, 0);
});

test('Plans and unsuccessful calls stay separate from reached conversations', () => {
  const record = item('follow_up', null);
  const plan = { case_id: record.id, outcome: 'plan' as const, occurred_at: '2026-09-16T10:00:00Z' };
  const attempt = { ...plan, outcome: 'no_answer' as const };
  assert.equal(prospectEngagementStatus(attachEngagement([record], [plan])[0]), 'planned');
  assert.equal(prospectEngagementStatus(attachEngagement([record], [plan, attempt])[0]), 'unanswered');
  const contacted = attachEngagement([record], [plan, attempt, { ...plan, outcome: 'reached' }])[0];
  assert.equal(prospectEngagementStatus(contacted), 'reached');
  assert.equal(contacted.engagement?.conversations, 1);
});

test('Source survives progress and later failed calls cannot erase a real conversation', () => {
  const record = { ...item('authorization', null), source_metadata: { 'Aktarım kaynağı': 'Örnek malik listesi' } };
  const result = attachEngagement([record], [
    { case_id: record.id, outcome: 'reached', occurred_at: '2026-09-17T10:00:00+03:00' },
    { case_id: record.id, outcome: 'reached', occurred_at: '2026-09-17T06:00:00Z' },
    { case_id: record.id, outcome: 'no_answer', occurred_at: '2026-09-18T10:00:00Z' },
  ])[0];
  assert.equal(prospectEngagementStatus(result), 'reached');
  assert.equal(result.engagement?.lastConversationAt, '2026-09-17T10:00:00+03:00');
  assert.equal(prospectSourceName(result), 'Örnek malik listesi');
  assert.equal(result.stage, 'authorization');
});

test('Conversation summaries are scoped to a case, even for the same contact', () => {
  const one = item('new', null);
  const two = { ...one, id: '2', unit: '04' };
  const results = attachEngagement([one, two], [{ case_id: one.id, outcome: 'reached', occurred_at: '2026-09-17T10:00:00Z' }]);
  assert.equal(prospectEngagementStatus(results[0]), 'reached');
  assert.equal(prospectEngagementStatus(results[1]), 'untouched');
});


test('FSBO links accept web URLs but reject scripts and embedded credentials', async () => {
  const { safeProspectUrl } = await import('./prospecting.ts');
  assert.equal(safeProspectUrl('https://example.com/ilan/123'), true);
  assert.equal(safeProspectUrl('javascript:alert(1)'), false);
  assert.equal(safeProspectUrl('https://user:secret@example.com'), false);
  assert.equal(safeProspectUrl(''), false);
});


test('Completed call history survives tomorrow follow-ups, closed stages and Istanbul midnight', () => {
  const record = { ...item('new', '2026-09-19T06:55:00Z'), source_kind: 'fsbo' as const };
  const call: ProspectEvent = { id: 'call-1', case_id: record.id, outcome: 'no_answer', occurred_at: '2026-09-17T21:05:00Z', created_at: '2026-09-17T21:05:00Z', date_precision: 'minute', note: 'Ulaşılamadı', stage: 'new', next_action: 'Tekrar ara', next_action_at: record.next_action_at };
  const second = { ...call, id: 'call-2', outcome: 'reached' as const, occurred_at: '2026-09-18T10:00:00Z' };
  const records = attachProspectHistory([record], [call, second, { ...call, id: 'plan', outcome: 'plan' }, { ...call, id: 'old', outcome: 'import' }]);
  assert.equal(followUpState(records[0], '2026-09-18'), 'planned');
  assert.deepEqual(prospectCalls(records, '2026-09-18').map(row => row.event.id), ['call-2', 'call-1']);
  assert.equal(prospectCalls(records, '2026-09-17').length, 0);
  assert.equal(prospectCalls(records.map(row => ({ ...row, stage: 'lost', contact: { ...row.contact, do_not_contact: true } })), '2026-09-18').length, 2);
  assert.equal(prospectCalls(records, '2026-09-19').length, 0);
  assert.equal(prospectCalls(records).length, 2);
});

test('Unit mentions are read from free text, without false positives', () => {
  assert.deepEqual(unitMentions('Nef Çamlıtepe I2 D.41 ve H3 blok daire 05; G4 d.19'), ['i2|41', 'h3|5', 'g4|19']);
  assert.deepEqual(unitMentions('3+1 daire 85 m2, G3 de oturuyor, 05.01.2026'), []);
});
test('Ledger joins notes and activities to the right unit', () => {
  const flat = (id: string, block: string, unit: string, phone: string): ProspectCase => ({ ...item('pool', null), id, block, unit, contact: { id, name: `Malik ${id}`, phone, do_not_contact: false } });
  const note: ProspectEvent = { id: 'e', case_id: 'a', occurred_at: '2026-11-30T09:00:00Z', date_precision: 'day', created_at: '2026-12-01T09:00:00Z', outcome: 'info', spoke_with: 'management', spoke_with_name: 'Kader Hanım', note: 'Kiracı çıkıyor', stage: 'other_agent', next_action: '', next_action_at: null };
  const records = attachProspectHistory([flat('a', 'I2', '41', '5320000001'), flat('b', 'I2', '05', '5320000002'), flat('c', 'T1', '02', '5320000002')], [note]);
  const base = { type: 'Gelen Arama' as const, customerId: 'x', status: 'Olumlu' as const };
  const ledger = ledgerEntries(records, [
    { ...base, id: '1', customerName: 'Ali', date: '2026-05-01', description: 'Genel görüşme', phone: '0532 000 00 02' },
    { ...base, id: '2', customerName: 'Ali', date: '2026-06-01', description: 'I2 d.5 için aradı', phone: '0532 000 00 02' },
  ]);
  assert.equal(ledger.get('a')![0].who, 'Kader Hanım (Yönetim)');
  assert.equal(prospectEngagementStatus(records[0]), 'untouched');
  assert.equal(prospectCalls(records).length, 0);
  assert.deepEqual(ledger.get('b')!.map(entry => entry.activityId), ['2', '1']);
  assert.deepEqual(ledger.get('c')!.map(entry => entry.activityId), ['1']);
});
test('CSV export is Excel friendly and neutralizes formulas', () => {
  assert.equal(toCsv([['Not', '=1+1'], ['a"b', '05']]), '\uFEFF"Not";"\'=1+1"\r\n"a""b";"05"');
});

const option = (id: string, block: string, unit: string, name: string, phone = '', customer_id: string | null = null): UnitOption => ({ id, site_name: 'Nef Çamlıtepe', block, unit, stage: 'pool', contact: { id, name, phone, customer_id } });
const g4 = option('a', 'G4', '10', 'Emine Gülbin Bozkurt', '5324143505');
const others = [option('b', 'G4', '01', 'Ali Veli'), option('c', 'G1', '10', 'Gülbin Kaya'), option('d', 'I2', '41', 'Hakan Dülger')];
test('Unit search understands how units are typed', () => {
  for (const query of ['g4 10', 'G4 D.10', 'g4 blok daire 10', 'G4-10', 'gülbin boz', '0532 414 35 05', 'nef g4 10']) assert.deepEqual(searchUnits([g4, ...others], query).map(item => item.id), ['a'], query);
  assert.deepEqual(searchUnits([g4, ...others], 'ı2 41').map(item => item.id), ['d']);
  assert.deepEqual(searchUnits([g4, ...others], 'g4 1').map(item => item.id), ['b']);
});
test('Owner with a different phone is suggested, never silently linked', () => {
  const person = { customerId: 'x', name: 'Gülbin Bozkurt', phone: '05323638952', note: '' };
  assert.deepEqual(suggestUnits([g4, ...others], person).map(item => item.unit.id), ['a']);
  assert.deepEqual(suggestUnits([g4, ...others], { ...person, name: 'Gülbin Hanım' }), []);
  assert.deepEqual(suggestUnits([g4, ...others], { ...person, name: 'Kader Hanım', note: 'I2 d.41 kiracısı' }).map(item => item.unit.id), ['d']);
  assert.equal(defaultUnitRole(g4, { id: 'x', customerType: 'Mal Sahibi' }), 'owner');
  assert.equal(defaultUnitRole({ ...g4, contact: { ...g4.contact, customer_id: 'other' } }, { id: 'x', customerType: 'Mal Sahibi' }), 'other');
});
test('A chosen unit wins over guesses; appointments show but are not conversations', () => {
  const flat = (id: string, unit: string, phone: string): ProspectCase => ({ ...item('pool', null), id, block: 'G4', unit, contact: { id, name: `Malik ${id}`, phone, do_not_contact: false, customer_id: id === 'a' ? 'cust' : null } });
  const base = { type: 'Gelen Arama' as const, customerId: 'cust', customerName: 'Gülbin', date: '2026-11-30', phone: '' };
  const ledger = ledgerEntries([flat('a', '10', ''), flat('b', '11', '5320000002')], [
    { ...base, id: '1', description: 'G4 d.10', status: 'Olumlu', phone: '5320000002', unit_case_id: 'b', unit_role: 'management' },
    { ...base, id: '2', description: 'sonraki', status: 'Olumlu' },
    { ...base, id: '3', description: 'randevu', status: 'Planlandı', date: '2026-12-05', unit_case_id: 'a', unit_role: 'owner' },
    { ...base, id: '4', description: 'bağsız randevu', status: 'Planlandı', phone: '5320000002' },
  ]);
  assert.deepEqual(ledger.get('b')!.map(entry => [entry.activityId, entry.who]), [['1', 'Gülbin (Yönetim)']]);
  assert.deepEqual(ledger.get('a')!.map(entry => [entry.activityId, entry.contact]), [['3', false], ['2', true]]);
});
