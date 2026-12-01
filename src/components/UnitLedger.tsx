import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Download, Home, Phone, Search } from 'lucide-react';
import type { ProspectCase, ProspectSpokeWith, ProspectStage } from '../types';
import { prospectingError, type ProspectingRepository } from '../services/prospectingService';
import { CLOSED_STAGES, compareUnits, followUpState, fromIstanbulInput, istanbulDate, formatProspectDate, ledgerEntries, matchesProspect, normalizePhone, normalizeSearch, PROSPECT_STAGES, SPOKE_WITH_LABELS, toCsv, type LedgerActivity, type LedgerEntry } from '../utils/prospecting';

type Filter = 'all' | 'contacted' | 'other_agent' | 'due';
const FILTERS: Array<[Filter, string]> = [['all', 'Tüm daireler'], ['contacted', 'Görüşme / bilgi olanlar'], ['other_agent', 'Başka emlakçıdakiler'], ['due', 'Takibi gelenler']];
const NO_BLOCK = 'Bloksuz';
const field = 'mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-2.5 text-sm text-slate-900 dark:text-white';
const dayLabel = (day: string) => day ? new Date(`${day}T12:00:00`).toLocaleDateString('tr-TR') : 'Tarihsiz';
const blockOf = (item: ProspectCase) => item.block.trim() || NO_BLOCK;

const UnitNoteForm: React.FC<{ item: ProspectCase; repository: ProspectingRepository; onSaved: () => Promise<void>; onDirty: (dirty: boolean) => void }> = ({ item, repository, onSaved, onDirty }) => {
  const requestId = useRef(crypto.randomUUID());
  const [who, setWho] = useState<ProspectSpokeWith>('owner');
  const [name, setName] = useState('');
  const [date, setDate] = useState(istanbulDate());
  const [note, setNote] = useState('');
  const [stage, setStage] = useState<ProspectStage>(item.stage);
  const [due, setDue] = useState('');
  const [action, setAction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closed = CLOSED_STAGES.includes(stage);
  const blocked = item.contact.do_not_contact;
  const dirty = !!(note.trim() || name.trim() || due || action.trim());
  useEffect(() => { onDirty(dirty); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setStage(item.stage); }, [item.stage]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !repository.addNote) return;
    if (!note.trim()) { setError('Notu yazın.'); return; }
    const nextAt = due && !closed && !blocked ? fromIstanbulInput(`${due}T10:00`) : null;
    if (nextAt && Date.parse(nextAt) <= Date.now()) { setError('Takip tarihi bugünden sonra olmalı.'); return; }
    setBusy(true); setError('');
    try {
      await repository.addNote({
        request_id: requestId.current, case_id: item.id, date, spoke_with: who, spoke_with_name: name.trim(), note: note.trim(), stage,
        next_action: nextAt ? action.trim() || 'Tekrar ara' : '', next_action_at: nextAt,
      });
      requestId.current = crypto.randomUUID();
      setNote(''); setName(''); setDue(''); setAction(''); setWho('owner'); setDate(istanbulDate());
      await onSaved();
    } catch (err) { setError(prospectingError(err)); }
    finally { setBusy(false); }
  };

  return <form onSubmit={submit} onChange={() => { if (!busy) requestId.current = crypto.randomUUID(); }} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
    <h4 className="font-semibold text-sm">Yeni not ekle</h4>
    <fieldset disabled={busy} className="space-y-3 disabled:opacity-60">
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Kiminle görüşüldü<select value={who} onChange={e => setWho(e.target.value as ProspectSpokeWith)} className={field}>{Object.entries(SPOKE_WITH_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="block text-sm">Adı<input value={name} maxLength={200} onChange={e => setName(e.target.value)} placeholder={who === 'owner' ? item.contact.name : who === 'management' ? 'Örn. Kader Hanım' : 'İsim'} className={field} /></label>
      </div>
      <label className="block text-sm">Not<textarea required rows={3} maxLength={20000} value={note} onChange={e => setNote(e.target.value)} placeholder="Ne konuşuldu, ne öğrendin?" className={`${field} resize-y`} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Görüşme tarihi<input type="date" required max={istanbulDate()} value={date} onChange={e => setDate(e.target.value)} className={field} /></label>
        <label className="block text-sm">Dairenin durumu<select value={stage} onChange={e => setStage(e.target.value as ProspectStage)} className={field}>{Object.entries(PROSPECT_STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      </div>
      {blocked ? <p className="text-xs text-amber-700 dark:text-amber-300">Malik aranmak istemiyor; not eklenebilir, takip tarihi verilemez.</p> : !closed && <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Takip tarihi <span className="text-slate-500">(isteğe bağlı)</span><input type="date" value={due} onChange={e => setDue(e.target.value)} className={field} /></label>
        <label className="block text-sm">Ne yapılacak<input value={action} disabled={!due} maxLength={2000} onChange={e => setAction(e.target.value)} placeholder="Tekrar ara" className={`${field} disabled:opacity-50`} /></label>
      </div>}
      {who !== 'owner' && <p className="text-xs text-slate-500">Bu not malikle görüşme sayılmaz; daire geçmişine bilgi olarak yazılır.</p>}
      {closed && item.next_action_at && <p className="text-xs text-amber-700 dark:text-amber-300">Bu durum seçilince mevcut takip tarihi kaldırılır.</p>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
      <button type="submit" className="rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-4 py-2.5 text-sm font-medium">{busy ? 'Kaydediliyor…' : 'Notu kaydet'}</button>
    </fieldset>
  </form>;
};

interface Props {
  records: ProspectCase[];
  repository: ProspectingRepository;
  today: string;
  initialCaseId?: string;
  onOpenCard: (item: ProspectCase) => void;
  onConvert?: (item: ProspectCase) => void;
  onSaved: () => Promise<void>;
}

const UnitLedger: React.FC<Props> = ({ records, repository, today, initialCaseId, onOpenCard, onConvert, onSaved }) => {
  const initial = records.find(item => item.id === initialCaseId);
  const sites = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of records) counts.set(item.site_name, (counts.get(item.site_name) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [records]);
  const [site, setSite] = useState(initial?.site_name || '');
  const [block, setBlock] = useState(initial ? blockOf(initial) : '');
  const [filter, setFilter] = useState<Filter>(initial ? 'all' : 'contacted');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(initial?.id || null);
  const [activities, setActivities] = useState<LedgerActivity[]>([]);
  const [activityError, setActivityError] = useState('');
  const dirty = useRef(false);
  const currentSite = sites.includes(site) ? site : sites[0] || '';

  useEffect(() => {
    let cancelled = false;
    repository.activities?.().then(rows => { if (!cancelled) { setActivities(rows); setActivityError(''); } })
      .catch(err => { if (!cancelled) setActivityError(prospectingError(err)); });
    return () => { cancelled = true; };
  }, [repository]);

  const entries = useMemo(() => ledgerEntries(records, activities), [records, activities]);
  const contactsOf = (item: ProspectCase): LedgerEntry[] => (entries.get(item.id) || []).filter(entry => entry.contact);
  const isDue = (item: ProspectCase) => ['overdue', 'today'].includes(followUpState(item, today));
  const siteRecords = useMemo(() => records.filter(item => item.site_name === currentSite).sort(compareUnits), [records, currentSite]);
  const blocks = useMemo(() => {
    const map = new Map<string, { total: number; contacted: number }>();
    for (const item of siteRecords) {
      const row = map.get(blockOf(item)) || { total: 0, contacted: 0 };
      row.total++; if ((entries.get(item.id) || []).some(entry => entry.contact)) row.contacted++;
      map.set(blockOf(item), row);
    }
    return [...map].sort((a, b) => a[0].localeCompare(b[0], 'tr', { numeric: true }));
  }, [siteRecords, entries]);
  const inBlock = siteRecords.filter(item => !block || blockOf(item) === block);
  const passes = (item: ProspectCase, key: Filter) => key === 'all' || (key === 'contacted' ? contactsOf(item).length > 0 : key === 'other_agent' ? item.stage === 'other_agent' : isDue(item));
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const matchesQuery = (item: ProspectCase) => {
    if (matchesProspect(item, query)) return true;
    const text = normalizeSearch([item.contact.name, item.site_name, item.block, item.unit, ...(entries.get(item.id) || []).flatMap(entry => [entry.who, entry.note])].join(' '));
    return words.every(word => text.includes(word));
  };
  const rows = query.trim() ? siteRecords.filter(matchesQuery) : inBlock.filter(item => passes(item, filter));

  const leave = () => !dirty.current || window.confirm('Kaydedilmemiş notun var. Vazgeçilsin mi?');
  const toggle = (id: string) => { if (!leave()) return; dirty.current = false; setOpenId(openId === id ? null : id); };
  const change = (apply: () => void) => { if (!leave()) return; dirty.current = false; setOpenId(null); apply(); };

  const download = () => {
    const table = [['Site', 'Blok', 'Daire', 'Malik', 'Telefon', 'Durum', 'Tarih', 'Kiminle', 'Tür', 'Not', 'Takip tarihi', 'Sonraki adım', 'Liste bilgisi']];
    for (const item of rows) {
      const own = entries.get(item.id) || [];
      const base = [item.site_name, item.block, item.unit, item.contact.name, item.contact.phone, PROSPECT_STAGES[item.stage]];
      const tail = [item.next_action_at ? formatProspectDate(item.next_action_at) : '', item.next_action, item.source_note.trim()];
      if (!own.length) table.push([...base, '', '', '', '', ...tail]);
      for (const entry of own) table.push([...base, entry.date ? dayLabel(entry.date) : '', entry.who, entry.kind, entry.note, ...tail]);
    }
    const url = URL.createObjectURL(new Blob([toCsv(table)], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `daire-defteri-${[currentSite, block].filter(Boolean).join('-').replace(/\s+/g, '-')}-${today}.csv`;
    anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const chip = (active: boolean) => `px-3 py-1.5 rounded-full text-sm border ${active ? 'border-sky-500 bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-200' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800'}`;
  const cols = 'md:grid-cols-[84px_170px_130px_96px_150px_minmax(0,1fr)_20px]';

  return <section aria-label="Daire Defteri" className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Site" value={currentSite} onChange={e => { const value = e.target.value; change(() => { setSite(value); setBlock(''); }); }} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-medium">{sites.map(name => <option key={name}>{name}</option>)}</select>
      <div className="relative flex-1 min-w-[200px]"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Defterde ara" value={query} onChange={e => { const value = e.target.value; if (openId) change(() => setQuery(value)); else setQuery(value); }} placeholder="Daire (I2 41), malik, Kader Hanım, not…" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-3 py-2.5 text-sm" /></div>
      <button type="button" onClick={download} disabled={!rows.length} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm disabled:opacity-50"><Download size={16} /> Excel’e indir</button>
    </div>
    {!query.trim() && <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Blok">
        <button type="button" aria-pressed={!block} onClick={() => change(() => { setBlock(''); setFilter('contacted'); })} className={chip(!block)}>Tüm bloklar</button>
        {blocks.map(([name, count]) => <button type="button" key={name} aria-pressed={block === name} title={`${count.total} daire, ${count.contacted} dairede kayıt var`} onClick={() => change(() => { setBlock(name); setFilter('all'); })} className={chip(block === name)}>{name} <span className="text-xs text-slate-500 dark:text-slate-400">{count.contacted}/{count.total}</span></button>)}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtre">{FILTERS.map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => change(() => setFilter(key))} className={chip(filter === key)}>{label} <b className="ml-1">{inBlock.filter(item => passes(item, key)).length}</b></button>)}</div>
    </>}
    {query.trim() && <p role="status" className="text-sm text-slate-500">{currentSite} içinde {rows.length} daire bulundu</p>}
    {activityError && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">Aktivitelerdeki görüşmeler yüklenemedi: {activityError}</p>}
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
      <div className={`hidden md:grid ${cols} gap-3 px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700`}><span>Daire</span><span>Malik</span><span>Durum</span><span>Son kayıt</span><span>Kiminle</span><span>Son not</span><span /></div>
      {rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">Bu seçimde daire yok.{filter !== 'all' && !query.trim() && <button type="button" onClick={() => setFilter('all')} className="ml-2 text-sky-700 dark:text-sky-300 underline">Tüm daireleri göster</button>}</p>}
      {rows.map(item => {
        const own = entries.get(item.id) || [];
        const last = own.find(entry => entry.contact);
        const meeting = own.filter(entry => entry.planned && entry.date >= today).pop();
        const open = openId === item.id;
        const phone = normalizePhone(item.contact.phone);
        // Müşteri kartındaki numara listedekinden farklıysa o da görünsün
        const cardPhone = item.contact.customer_id ? activities.find(entry => entry.customerId === item.contact.customer_id)?.phone || '' : '';
        const secondPhone = !item.contact.do_not_contact && normalizePhone(cardPhone).length === 10 && normalizePhone(cardPhone) !== phone ? cardPhone : '';
        return <div key={item.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-700">
          <button type="button" aria-expanded={open} onClick={() => toggle(item.id)} className={`w-full text-left grid grid-cols-[72px_minmax(0,1fr)_20px] ${cols} gap-x-3 gap-y-1 px-4 py-3 text-sm items-start hover:bg-sky-50/60 dark:hover:bg-slate-700/50 ${open ? 'bg-sky-50 dark:bg-slate-700/60' : ''}`}>
            <span className="font-bold text-slate-900 dark:text-white">{[item.block, item.unit && `D.${item.unit}`].filter(Boolean).join(' ') || '—'}</span>
            <span className="font-medium break-words">{item.contact.name}</span>
            <span className="md:hidden row-start-1 col-start-3 text-slate-400">{open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</span>
            <span className="col-start-2 md:col-start-auto text-xs md:text-sm text-slate-600 dark:text-slate-300">{PROSPECT_STAGES[item.stage]}{isDue(item) && <b className="block text-xs text-amber-700 dark:text-amber-300">Takip zamanı geldi</b>}{meeting && <b className="block text-xs text-violet-700 dark:text-violet-300">Randevu {dayLabel(meeting.date)}</b>}</span>
            <span className="col-start-2 md:col-start-auto text-xs md:text-sm text-slate-500 dark:text-slate-400">{last ? dayLabel(last.date) : <span className="hidden md:inline">—</span>}</span>
            <span className="col-start-2 md:col-start-auto text-xs md:text-sm text-slate-600 dark:text-slate-300 break-words">{last?.who || <span className="hidden md:inline">—</span>}</span>
            <span className="col-start-2 md:col-start-auto line-clamp-2 break-words">{last ? last.note : item.source_note.trim() ? <span className="text-slate-500 dark:text-slate-400">Liste bilgisi: {item.source_note.trim()}</span> : <span className="text-slate-400 hidden md:inline">Henüz kayıt yok</span>}</span>
            <span className="hidden md:block text-slate-400">{open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</span>
          </button>
          {open && <div className="grid lg:grid-cols-2 gap-5 p-4 bg-slate-50 dark:bg-slate-900/50">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <span>{item.contact.phone || 'Telefon yok'}</span>
                {phone.length === 10 && !item.contact.do_not_contact && <a href={`tel:+90${phone}`} className="flex items-center gap-1 text-sky-700 dark:text-sky-300 font-medium"><Phone size={14} /> Ara</a>}
                {secondPhone && <a href={`tel:+90${normalizePhone(secondPhone)}`} className="flex items-center gap-1 text-sky-700 dark:text-sky-300 font-medium"><Phone size={14} /> {secondPhone} (müşteri kartı)</a>}
                {item.contact.customer_id && <Link to={`/customers/${item.contact.customer_id}`} className="text-sky-700 dark:text-sky-300 underline">Müşteri kartı</Link>}
                <button type="button" onClick={() => { if (leave()) onOpenCard(item); }} className="text-sky-700 dark:text-sky-300 underline">Takip kartını aç</button>
              </div>
              {item.property_id
                ? <Link to={`/properties/${item.property_id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 underline"><Home size={15} /> Portföyde · ilanı aç</Link>
                : onConvert && <button type="button" onClick={() => { if (leave()) onConvert(item); }} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950"><Home size={15} /> Portföye dönüştür</button>}
              {item.next_action_at && <p className="text-sm text-sky-800 dark:text-sky-200">Sıradaki takip: {formatProspectDate(item.next_action_at)} — {item.next_action}</p>}
              {item.source_note.trim() && <p className="text-sm text-slate-600 dark:text-slate-300"><b>Liste bilgisi:</b> {item.source_note.trim()}</p>}
              {item.data_warning && <p className="text-xs text-amber-700 dark:text-amber-300">{item.data_warning}</p>}
              <h4 className="font-semibold text-sm">Geçmiş · {own.length}</h4>
              {own.length === 0 ? <p className="text-sm text-slate-500">Bu daire için henüz kayıt yok.</p> : <ol className="space-y-3 max-h-[460px] overflow-y-auto pr-2">{own.map(entry => <li key={entry.id} className="border-l-2 border-sky-300 dark:border-sky-700 pl-3">
                <p className="text-xs text-slate-500 dark:text-slate-400"><b className="text-slate-700 dark:text-slate-200">{dayLabel(entry.date)}</b>{entry.who ? ` · ${entry.who}` : ''} · {entry.kind}</p>
                <p className="text-sm whitespace-pre-wrap break-words mt-0.5">{entry.note}</p>
                {entry.next && <p className="text-xs text-sky-700 dark:text-sky-300 mt-0.5">Takip: {entry.next}</p>}
                {entry.activityId && <Link to={`/activities/edit/${entry.activityId}`} className="text-xs text-sky-700 dark:text-sky-300 underline">Aktivitelerden geldi · aç</Link>}
              </li>)}</ol>}
            </div>
            {repository.addNote && <UnitNoteForm key={item.id} item={item} repository={repository} onSaved={onSaved} onDirty={value => { dirty.current = value; }} />}
          </div>}
        </div>;
      })}
    </div>
    <p className="text-xs text-slate-500">Aktivitelerde girilen görüşmeler, malikin telefonu ya da metinde yazan blok/daire (örn. “I2 d.41”) ile daireye otomatik bağlanır.</p>
  </section>;
};

export default UnitLedger;
