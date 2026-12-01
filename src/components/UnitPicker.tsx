import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Home, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import SitePicker from './SitePicker';
import { useData } from '../context/DataContext';
import type { Customer, ProspectSpokeWith, UnitOption, UnitSelection } from '../types';
import { addUnit, listUnits, prospectingError } from '../services/prospectingService';
import { defaultUnitRole, searchUnits, SPOKE_WITH_LABELS, suggestUnits, unitLabel } from '../utils/prospecting';

interface Props {
  value: UnitSelection | null;
  onChange: (value: UnitSelection | null) => void;
  customer?: { id?: string; name?: string; phone?: string; customerType?: Customer['customerType'] | '' } | null;
  note?: string; // nottaki "G4 d.10" gibi ifadeler öneri olarak çıkar
  autoSelect?: boolean;
}

const input = 'w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 p-2.5 text-sm text-slate-800 dark:text-white';
const noSubmit = (e: React.KeyboardEvent) => { if (e.key === 'Enter') e.preventDefault(); };

const UnitPicker: React.FC<Props> = ({ value, onChange, customer, note = '', autoSelect = true }) => {
  const { session } = useData();
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ siteId: string | null; site: string; block: string; unit: string }>({ siteId: null, site: '', block: '', unit: '' });
  const [busy, setBusy] = useState(false);
  const autoFor = useRef<string | null>(null);
  const dismissedFor = useRef<string | null>(null);
  const uid = session?.user.id;
  const customerKey = customer?.id || '';

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    listUnits(uid).then(rows => { if (!cancelled) { setUnits(rows); setState('ready'); } })
      .catch(err => { console.error('Daireler yüklenemedi:', err); if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [uid]);

  const selected = value ? units.find(item => item.id === value.caseId) : undefined;
  const linked = useMemo(() => customerKey ? units.filter(item => item.contact.customer_id === customerKey) : [], [units, customerKey]);
  const results = useMemo(() => searchUnits(units, query).slice(0, 8), [units, query]);
  const suggestions = useMemo(() => value ? [] : suggestUnits(units, { customerId: customerKey, name: customer?.name || '', phone: customer?.phone || '', note }).slice(0, 4), [units, customerKey, customer?.name, customer?.phone, note, value]);

  const pick = (item: UnitOption, role?: ProspectSpokeWith) => {
    autoFor.current = null;
    onChange({ caseId: item.id, contactId: item.contact.id, role: role || defaultUnitRole(item, customer), linkOwner: !item.contact.customer_id });
    setQuery(''); setFocused(false); setAdding(false);
  };
  const clear = () => { dismissedFor.current = customerKey; autoFor.current = null; onChange(null); };

  // Maliki olduğu daire bilinen müşteri seçilince daire hazır gelir; müşteri değişince otomatik seçim geri alınır.
  useEffect(() => {
    if (!autoSelect || state !== 'ready') return;
    if (autoFor.current !== null && autoFor.current !== customerKey) { autoFor.current = null; if (value) { onChange(null); return; } }
    if (!value && customerKey && linked.length === 1 && dismissedFor.current !== customerKey) {
      pick(linked[0], 'owner');
      autoFor.current = customerKey;
    }
  }, [autoSelect, state, customerKey, linked, value]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    if (busy) return;
    if (!draft.site.trim() || !draft.unit.trim()) { toast.error('Site ve daire numarası gerekli.'); return; }
    setBusy(true);
    try {
      const owner = defaultUnitRole(null, customer) === 'owner' ? customer : null;
      const caseId = await addUnit({ site_id: draft.siteId, site_name: draft.site.trim(), block: draft.block.trim(), unit: draft.unit.trim(), owner_name: owner?.name || '', owner_phone: owner?.phone || '' });
      if (!uid) return;
      const rows = await listUnits(uid);
      setUnits(rows);
      const item = rows.find(row => row.id === caseId);
      if (item) pick(item);
      setDraft({ siteId: null, site: '', block: '', unit: '' });
    } catch (err) { toast.error(prospectingError(err)); }
    finally { setBusy(false); }
  };

  return <section className="rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/60 dark:bg-violet-950/20 p-4 space-y-3">
    <div>
      <h3 className="text-sm font-semibold text-slate-800 dark:text-white flex items-center gap-1.5"><Home className="w-4 h-4 text-violet-600" /> Hangi daire? <span className="font-normal text-slate-500">(opsiyonel)</span></h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">Portföy olması gerekmez. Görüşme dairenin geçmişine yazılır.</p>
    </div>
    {value ? <>
      <div className="flex items-center justify-between gap-2 rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-800 px-3 py-2">
        <div className="min-w-0"><p className="text-sm font-semibold text-slate-800 dark:text-white">{selected ? unitLabel(selected) : state === 'loading' ? 'Daire yükleniyor…' : 'Kayıtlı daire'}</p>{selected && <p className="text-xs text-slate-500 dark:text-slate-400">Malik: {selected.contact.name}{selected.contact.phone ? ` · ${selected.contact.phone}` : ''}</p>}</div>
        <button type="button" onClick={clear} aria-label="Daire seçimini kaldır" className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white"><X className="w-4 h-4" /></button>
      </div>
      <label className="block text-sm text-slate-700 dark:text-slate-300">Görüştüğün kişi bu daire için kim?
        <select value={value.role} onChange={e => onChange({ ...value, role: e.target.value as ProspectSpokeWith })} className={`${input} mt-1`}>{Object.entries(SPOKE_WITH_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      </label>
      {value.role === 'owner' && selected && (selected.contact.customer_id
        ? selected.contact.customer_id !== customerKey && <p className="text-xs text-amber-700 dark:text-amber-300">Bu dairenin maliki başka bir müşteri kartına bağlı; o bağ değişmez, görüşme yine bu daireye yazılır.</p>
        : <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300"><input type="checkbox" checked={value.linkOwner} onChange={e => onChange({ ...value, contactId: selected.contact.id, linkOwner: e.target.checked })} className="mt-1" />Müşteri kartını bu dairenin maliki olarak kalıcı bağla</label>)}
      {value.role !== 'owner' && <p className="text-xs text-slate-500 dark:text-slate-400">Not dairenin geçmişine düşer, malikle görüşülmüş sayılmaz.</p>}
    </> : <>
      {state === 'error' && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">Daire listesi yüklenemedi; kaydı dairesiz yapabilir, sonra düzenleyebilirsin.</p>}
      {suggestions.map(({ unit, reason }) => <button type="button" key={unit.id} onClick={() => pick(unit)} className="w-full flex items-center justify-between gap-3 text-left rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-800 px-3 py-2 hover:bg-violet-50 dark:hover:bg-slate-700">
        <span className="min-w-0 text-sm text-slate-800 dark:text-white"><b>{unitLabel(unit)}</b> · {unit.contact.name}<span className="block text-xs text-slate-500 dark:text-slate-400">{reason}</span></span>
        <span className="shrink-0 text-xs font-semibold text-violet-700 dark:text-violet-300">Evet, bu daire</span>
      </button>)}
      <div className="relative">
        <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
        <input aria-label="Daire ara" value={query} disabled={state === 'error'} onChange={e => setQuery(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => window.setTimeout(() => setFocused(false), 150)} onKeyDown={noSubmit} placeholder={state === 'loading' ? 'Daireler yükleniyor…' : 'G4 10, malik adı veya telefon yaz…'} className={`${input} pl-9`} />
        {focused && query.trim() && state === 'ready' && <div className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800">
          {results.map(item => <button type="button" key={item.id} onMouseDown={e => e.preventDefault()} onClick={() => pick(item)} className="w-full text-left px-3 py-2 text-sm text-slate-800 dark:text-white border-b last:border-0 border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"><b>{unitLabel(item)}</b><span className="block text-xs text-slate-500 dark:text-slate-400">{item.contact.name}{item.contact.phone ? ` · ${item.contact.phone}` : ''}</span></button>)}
          {!results.length && <p className="px-3 py-2 text-sm text-slate-500">Listede bulunamadı.</p>}
        </div>}
      </div>
      {!adding ? <button type="button" onClick={() => setAdding(true)} className="text-sm text-violet-700 dark:text-violet-300 hover:underline">Daire listede yok, ekle</button> : <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3">
        <SitePicker value={draft.siteId} onChange={(siteId, site) => setDraft(prev => ({ ...prev, siteId, site: site || '' }))} />
        <div className="grid grid-cols-2 gap-2"><input aria-label="Blok" placeholder="Blok (örn. G4)" maxLength={50} value={draft.block} onChange={e => { const block = e.target.value; setDraft(prev => ({ ...prev, block })); }} onKeyDown={noSubmit} className={input} /><input aria-label="Daire no" placeholder="Daire no" maxLength={50} value={draft.unit} onChange={e => { const unit = e.target.value; setDraft(prev => ({ ...prev, unit })); }} onKeyDown={noSubmit} className={input} /></div>
        <div className="flex gap-3"><button type="button" disabled={busy} onClick={() => void create()} className="rounded-lg bg-violet-600 text-white px-3 py-2 text-sm disabled:opacity-60">{busy ? 'Ekleniyor…' : 'Daireyi ekle ve seç'}</button><button type="button" onClick={() => setAdding(false)} className="text-sm text-slate-500">Vazgeç</button></div>
      </div>}
    </>}
  </section>;
};

export default UnitPicker;
