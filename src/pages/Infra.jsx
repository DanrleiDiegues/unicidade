// UNInfra: acompanhamento simples das obras e projetos da cidade.
// 4 etapas (Planejada → Contratando → Em obra → Concluída), sem trava de tarefas: basta mudar a etapa e postar atualizações.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Plus, Search, LayoutDashboard, Columns3, List, AlertTriangle, MapPin, HardHat, Send, Trash2, ClipboardList, FileSignature, CircleCheck } from 'lucide-react';
import { api } from '../lib/api';
import { INFRA_STAGES, INFRA_TYPES, INFRA_FONTES } from '../lib/catalog';
import { PointPicker } from './Mapa';
import { Modal, fmtDate } from '../ui';

const TB = 'infra_works';
const COR = ['#64748b', '#2563eb', '#ea580c', '#16a34a'];
const FIM = INFRA_STAGES.length - 1;
const ICON = [ClipboardList, FileSignature, HardHat, CircleCheck]; // um ícone de linha por etapa, na cor do texto
const Ic = ({ i, size = 16 }) => { const I = ICON[i]; return <I size={size} strokeWidth={1.75} />; };
const hoje = () => new Date().toLocaleDateString('sv-SE');
const fd = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—');
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso)) / 864e5) : null);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const rs = (v) => (!v ? '—' : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi` : `R$ ${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`);
const ups = (o) => o.medicoes || []; // atualizações da obra (texto, % pronto, data)
const pronto = (o) => (o.stage === FIM ? 100 : ups(o).length ? Number(ups(o)[ups(o).length - 1].pct || 0) : 0);
const ultimaMov = (o) => [o.created_at, ...ups(o).map((u) => u.at || u.data), ...(o.history || []).map((h) => h.at)].sort().pop();
const atrasada = (o) => o.stage < FIM && !o.cancelled && o.prazo && o.prazo < hoje();
const parada = (o) => o.stage === 2 && !o.cancelled && diasDesde(ultimaMov(o)) > 30;

export default function Infra({ tenant, user, notify }) {
  const [tab, setTab] = useState('painel');
  const [obras, setObras] = useState([]);
  const [sel, setSel] = useState(null);
  const [nova, setNova] = useState(null);
  const [q, setQ] = useState('');
  const load = async () => setObras((await api.rows(TB, tenant.id)).filter((o) => !o.cancelled).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))));
  useEffect(() => { load().catch((e) => notify('Não consegui carregar as obras: ' + e.message)); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = obras.filter((o) => !q || [o.titulo, o.local, o.tipo, o.empresa].some((x) => norm(x).includes(norm(q))));
  const update = async (o, patch, note) => {
    const history = note ? [...(o.history || []), { at: new Date().toISOString(), text: note, by: user.name }] : o.history || [];
    await api.updateRow(TB, o.id, { ...patch, history });
    setSel({ ...o, ...patch, history }); load();
  };
  const criar = async (e) => {
    e.preventDefault();
    await api.addRow(TB, { ...nova, tenant_id: tenant.id, orcado: Number(nova.orcado || 0), prazo: nova.prazo || null, stage: 0, closed: false, cancelled: false,
      medicoes: [], tasks: [], history: [{ at: new Date().toISOString(), text: 'Obra cadastrada como Planejada', by: user.name }] });
    setNova(null); notify('Obra cadastrada.'); load();
  };
  const novaVazia = () => setNova({ titulo: '', tipo: INFRA_TYPES[0], local: '', orcado: '', fonte: 'Prefeitura', prazo: '' });

  return (
    <>
      <div className="hero">
        <div><div className="eyebrow">{tenant.name} · UNInfra</div><h1>Obras da cidade <span>· {obras.filter((o) => o.stage < FIM).length} em andamento</span></h1></div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={novaVazia}><Plus size={16} />Nova obra</button>
          <div className="tabs glass" style={{ padding: 5, margin: 0 }}>
            {[['painel', 'Resumo', LayoutDashboard], ['funil', 'Etapas', Columns3], ['lista', 'Lista', List]].map(([k, l, I]) => (
              <button key={k} className={`btn sm ${tab === k ? 'primary' : 'ghost'}`} onClick={() => setTab(k)}><I size={14} /><span className="hide-xs">{l}</span></button>))}
          </div>
        </div>
      </div>
      {tab !== 'painel' && (
        <div className="filters glass"><Search size={16} className="muted" />
          <input className="input grow" placeholder="Buscar obra, bairro ou empresa" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      )}
      {tab === 'painel' && <Resumo obras={obras} tenant={tenant} onOpen={setSel} onNova={novaVazia} />}
      {tab === 'funil' && <Etapas obras={f} onOpen={setSel} />}
      {tab === 'lista' && <Lista obras={f} onOpen={setSel} />}
      {sel && <Modal title={sel.titulo} onClose={() => setSel(null)}><Ficha obra={sel} tenant={tenant} onChange={(p, n) => update(sel, p, n)} onClose={() => setSel(null)} /></Modal>}
      {nova && <NovaObra v={nova} set={setNova} onSubmit={criar} />}
    </>
  );
}

/* ---------------- Resumo ---------------- */
function Resumo({ obras, tenant, onOpen, onNova }) {
  const ano = String(new Date().getFullYear());
  const andamento = obras.filter((o) => o.stage < FIM);
  const atencao = [...andamento.filter(atrasada).map((o) => [o, `Prazo era ${fd(o.prazo)}`, 'var(--bad)']),
    ...andamento.filter(parada).map((o) => [o, `Sem atualização há ${diasDesde(ultimaMov(o))} dias`, 'var(--warn)'])];
  const entregues = obras.filter((o) => o.stage === FIM && (o.history || []).some((h) => h.text.includes('Concluída') && h.at.startsWith(ano))).length;
  return (
    <>
      <div className="if-etapas">
        {INFRA_STAGES.map((s, i) => (
          <div key={s.name} style={{ '--c': COR[i] }}><span className="if-emo"><Ic i={i} size={20} /></span><b>{obras.filter((o) => o.stage === i).length}</b><small>{s.name}</small></div>))}
      </div>
      <div className="emp-kpis sa-kpis if-kpis">
        <div className="glass"><small>Valor das obras em andamento</small><b>{rs(andamento.reduce((s, o) => s + Number(o.orcado || 0), 0))}</b></div>
        <div className="glass"><small>Entregues em {ano}</small><b>{entregues}</b></div>
        <div className={`glass ${atencao.length ? 'warn' : ''}`}><small>Atrasadas ou paradas</small><b>{atencao.length}</b></div>
      </div>
      <div className="sa-two">
        <div className="glass card">
          <h3 className="sa-h"><MapPin size={16} />Onde estão as obras</h3>
          <MapaObras obras={obras} tenant={tenant} onOpen={onOpen} />
        </div>
        <div className="glass card">
          <h3 className="sa-h"><AlertTriangle size={16} />Precisa de atenção</h3>
          {!atencao.length && <p className="muted">Tudo em dia. Nenhuma obra atrasada ou parada.</p>}
          <div className="sa-list">
            {atencao.map(([o, txt, c], i) => (
              <button key={i} className="sa-row" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => onOpen(o)}>
                <span className="if-dot" style={{ background: c }} /><div className="grow"><b>{o.titulo}</b><small>{txt}</small></div></button>))}
          </div>
          {!obras.length && <button className="btn primary" style={{ marginTop: 12 }} onClick={onNova}><Plus size={15} />Cadastrar a primeira obra</button>}
        </div>
      </div>
    </>
  );
}

function MapaObras({ obras, tenant, onOpen }) {
  const el = useRef(null); const grp = useRef(null);
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false }).setView([tenant.lat ?? -15.78, tenant.lng ?? -47.93], 14);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }).addTo(m);
    grp.current = L.layerGroup().addTo(m);
    setTimeout(() => m.invalidateSize(), 150);
    return () => m.remove();
  }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!grp.current) return; grp.current.clearLayers();
    obras.filter((o) => o.lat).forEach((o) => {
      const ic = L.divIcon({ className: '', html: `<div class="if-pin" style="--c:${COR[o.stage]}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] });
      L.marker([o.lat, o.lng], { icon: ic, title: o.titulo }).addTo(grp.current).on('click', () => onOpen(o));
    });
  }, [obras]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><div ref={el} className="if-map" /><div className="if-leg">{INFRA_STAGES.map((s, i) => <span key={s.name}><i style={{ background: COR[i] }} />{s.name}</span>)}</div></>;
}

/* ---------------- Etapas (quadro) ---------------- */
function Etapas({ obras, onOpen }) {
  return (
    <div className="kanban if-kanban">
      {INFRA_STAGES.map((s, i) => {
        const list = obras.filter((o) => o.stage === i);
        return (
          <div key={s.name} className="glass col">
            <div className="col-head"><span className="if-colh"><Ic i={i} size={15} />{s.name}</span><span className="n">{list.length}</span></div>
            <small className="muted" style={{ marginTop: -6 }}>{s.desc}</small>
            {list.map((o) => (
              <div key={o.id} className="ticket" onClick={() => onOpen(o)}>
                <div className="t-title">{o.titulo}</div>
                <div className="t-top"><span>{o.local || o.tipo}</span><span>{rs(o.orcado)}</span></div>
                {i === 2 && <><div className="bar"><i style={{ width: `${pronto(o)}%` }} /></div><div className="t-top"><span>{pronto(o)}% pronta</span>{parada(o) && <span className="prio-media">parada</span>}</div></>}
                {atrasada(o) && <div className="t-top"><span className="prio-alta">atrasada · prazo {fd(o.prazo)}</span></div>}
              </div>))}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Lista ---------------- */
function Lista({ obras, onOpen }) {
  return (
    <div className="glass card" style={{ overflowX: 'auto' }}>
      <table className="t"><thead><tr><th>Obra</th><th>Etapa</th><th>Pronta</th><th>Valor</th><th>Prazo</th></tr></thead>
        <tbody>{obras.map((o) => (
          <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => onOpen(o)}>
            <td><b>{o.titulo}</b><br /><small className="muted">{[o.tipo, o.local].filter(Boolean).join(' · ')}</small></td>
            <td><span className="badge" style={{ color: COR[o.stage] }}>{INFRA_STAGES[o.stage].name}</span></td>
            <td>{pronto(o)}%</td><td>{rs(o.orcado)}</td><td className={atrasada(o) ? 'prio-alta' : ''}>{fd(o.prazo)}</td></tr>))}
          {!obras.length && <tr><td colSpan={5} className="muted">Nenhuma obra encontrada.</td></tr>}
        </tbody></table>
    </div>
  );
}

/* ---------------- Ficha da obra ---------------- */
function Ficha({ obra: o, tenant, onChange, onClose }) {
  const [txt, setTxt] = useState(''); const [pct, setPct] = useState(pronto(o)); const [mapa, setMapa] = useState(false);
  const campo = (k, label, type = 'text', opts) => (
    <label className="f">{label}{opts
      ? <select className="input" value={o[k] || ''} onChange={(e) => onChange({ [k]: e.target.value }, `${label}: ${e.target.value}`)}>{opts.map((x) => <option key={x}>{x}</option>)}</select>
      : <input className="input" type={type} defaultValue={o[k] ?? ''} onBlur={(e) => { const v = type === 'number' ? Number(e.target.value || 0) : e.target.value || null; if (v !== (o[k] ?? (type === 'number' ? 0 : null))) onChange({ [k]: v }, `${label}: ${type === 'number' ? rs(v) : type === 'date' ? fd(v) : v || '—'}`); }} />}</label>
  );
  const postar = () => {
    if (!txt.trim() && Number(pct) === pronto(o)) return;
    const u = { id: Date.now().toString(36), at: new Date().toISOString(), data: hoje(), texto: txt.trim(), pct: Number(pct) };
    onChange({ medicoes: [...ups(o), u] }, null); setTxt('');
  };
  const linha = [...ups(o).map((u) => ({ at: u.at || u.data, t: `${u.texto || 'Atualização'} · ${u.pct}% pronta`, up: true })), ...(o.history || []).map((h) => ({ at: h.at, t: h.text, by: h.by }))]
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return (
    <>
      <div className="if-steps">
        {INFRA_STAGES.map((s, i) => (
          <button key={s.name} className={i === o.stage ? 'on' : i < o.stage ? 'feito' : ''} style={{ '--c': COR[i] }}
            onClick={() => i !== o.stage && onChange({ stage: i, closed: i === FIM }, `Etapa: ${s.name}`)}>
            <Ic i={i} size={20} /><b>{s.name}</b></button>))}
      </div>
      <small className="muted">Toque na etapa para mudar. {INFRA_STAGES[o.stage].desc}.</small>
      {atrasada(o) && <div className="if-alerta"><AlertTriangle size={15} />Prazo era {fd(o.prazo)}. Atualize o prazo ou a etapa.</div>}

      <div className="if-pronto"><div className="bar"><i style={{ width: `${pronto(o)}%` }} /></div><b>{pronto(o)}% pronta</b></div>

      <div className="if-post">
        <textarea className="input" rows={2} placeholder="O que aconteceu na obra? Ex.: terminou a base, chegou o material, choveu e parou…" value={txt} onChange={(e) => setTxt(e.target.value)} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, minWidth: 200 }}><small className="muted">Quanto está pronto</small>
            <input type="range" min="0" max="100" step="5" value={pct} onChange={(e) => setPct(e.target.value)} style={{ flex: 1 }} /><b style={{ width: 42 }}>{pct}%</b></label>
          <button className="btn primary sm" onClick={postar}><Send size={14} />Atualizar</button>
        </div>
      </div>

      <div className="if-form">
        {campo('tipo', 'Tipo', 'text', INFRA_TYPES)}
        {campo('local', 'Bairro / local')}
        {campo('orcado', 'Valor (R$)', 'number')}
        {campo('fonte', 'Quem paga', 'text', INFRA_FONTES)}
        {campo('empresa', 'Empresa')}
        {campo('prazo', 'Prazo', 'date')}
      </div>
      <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setMapa(!mapa)}><MapPin size={14} />{o.lat ? 'Ver / mudar local no mapa' : 'Marcar local no mapa'}</button>
      {mapa && <div style={{ marginTop: 8 }}><PointPicker tenant={tenant} value={o.lat ? { lat: o.lat, lng: o.lng } : null} onChange={(p) => onChange(p, 'Local marcado no mapa')} /></div>}

      <h4 style={{ margin: '16px 0 6px' }}>Linha do tempo</h4>
      <div className="list">{linha.map((h, i) => <div key={i} className={h.up ? '' : 'muted'} style={{ fontSize: 13 }}>{fmtDate(h.at)} — {h.t}{h.by ? ` · ${h.by}` : ''}</div>)}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn ghost sm" onClick={() => { if (window.confirm('Remover esta obra da lista?')) { onChange({ cancelled: true }, 'Obra removida'); onClose(); } }}><Trash2 size={14} />Remover obra</button>
      </div>
    </>
  );
}

function NovaObra({ v, set, onSubmit }) {
  const ch = (k) => (e) => set({ ...v, [k]: e.target.value });
  return (
    <Modal title="Nova obra" onClose={() => set(null)}>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <label className="f">Nome da obra<input className="input" required autoFocus placeholder="Ex.: Calçamento da Rua São José" value={v.titulo} onChange={ch('titulo')} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label className="f">Tipo<select className="input" value={v.tipo} onChange={ch('tipo')}>{INFRA_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="f">Bairro / local<input className="input" placeholder="Ex.: Centro" value={v.local} onChange={ch('local')} /></label>
          <label className="f">Valor previsto (R$)<input className="input" type="number" placeholder="opcional" value={v.orcado} onChange={ch('orcado')} /></label>
          <label className="f">Prazo<input className="input" type="date" value={v.prazo} onChange={ch('prazo')} /></label>
        </div>
        <small className="muted">O resto (empresa, quem paga, local no mapa, andamento) pode ser preenchido depois, na ficha da obra.</small>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn" onClick={() => set(null)}>Cancelar</button><button className="btn primary"><HardHat size={15} />Cadastrar</button></div>
      </form>
    </Modal>
  );
}
