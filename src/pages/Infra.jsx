// UNInfra: funil de obras e projetos de desenvolvimento, no mesmo formato do funil de manutenção do UNIfrotas.
// Cada obra passa por 6 etapas (demanda → entrega), com tarefas, medições, recursos e histórico.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Plus, Search, LayoutDashboard, Columns3, List, CheckCircle2, Circle, ChevronLeft, ChevronRight, Check, Ban,
  AlertTriangle, Ruler, Landmark, MapPin, HardHat,
} from 'lucide-react';
import { api } from '../lib/api';
import { INFRA_STAGES, INFRA_TYPES, INFRA_FONTES, infraTasks } from '../lib/catalog';
import { PointPicker } from './Mapa';
import { Modal, fmtDate, brl } from '../ui';

const TB = 'infra_works';
const STAGE_COR = ['#64748b', '#7c3aed', '#0891b2', '#d97706', '#ea580c', '#16a34a'];
const hoje = () => new Date().toLocaleDateString('sv-SE');
const fd = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—');
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso)) / 864e5) : null);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mi = (v) => (Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi` : brl(v || 0));
const medido = (o) => (o.medicoes || []).reduce((s, m) => s + Number(m.valor || 0), 0);
const fisico = (o) => Math.max(0, ...(o.medicoes || []).map((m) => Number(m.pct || 0)), o.closed && !o.cancelled ? 100 : 0);
const ultimaMov = (o) => o.history?.length ? o.history[o.history.length - 1].at : o.created_at;
export const atrasada = (o) => !o.closed && o.prazo && o.prazo < hoje();
export const parada = (o) => !o.closed && o.stage === 4 && diasDesde(ultimaMov(o)) > 30;
const statusTxt = (o) => (o.cancelled ? 'Cancelada' : o.closed ? 'Entregue' : `Etapa ${o.stage + 1} de 6 · ${INFRA_STAGES[o.stage].name}`);

export default function Infra({ tenant, user, notify }) {
  const [tab, setTab] = useState('painel');
  const [obras, setObras] = useState([]);
  const [sel, setSel] = useState(null);
  const [nova, setNova] = useState(null);
  const [q, setQ] = useState({ text: '', tipo: '', fonte: '', done: true });
  const load = async () => setObras((await api.rows(TB, tenant.id)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))));
  useEffect(() => { load().catch((e) => notify('Não consegui carregar o UNInfra: ' + e.message)); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = obras.filter((o) => !o.cancelled || q.done).filter((o) => (!q.tipo || o.tipo === q.tipo) && (!q.fonte || o.fonte === q.fonte) && (q.done || !o.closed)
    && (!q.text || [o.titulo, o.local, o.empresa, o.secretaria, o.numero].some((x) => norm(x).includes(norm(q.text)))));

  const update = async (o, patch, note) => {
    const history = note ? [...(o.history || []), { at: new Date().toISOString(), text: note, by: user.name }] : o.history;
    const r = await api.updateRow(TB, o.id, { ...patch, history });
    setSel({ ...o, ...patch, history, ...(r || {}) }); load();
  };
  const criar = async (e) => {
    e.preventDefault();
    const n = obras.length + 1;
    await api.addRow(TB, {
      ...nova, tenant_id: tenant.id, numero: `${new Date().getFullYear()}/${String(n).padStart(3, '0')}`, orcado: Number(nova.orcado || 0), contratado: 0,
      stage: 0, closed: false, cancelled: false, tasks: infraTasks(), medicoes: [], history: [{ at: new Date().toISOString(), text: 'Obra cadastrada na etapa 1 · Demanda', by: user.name }],
    });
    setNova(null); notify('Obra cadastrada. Ela está na coluna 1 · Demanda.'); load();
  };

  const tabs = [['painel', 'Painel', LayoutDashboard], ['funil', 'Funil de obras', Columns3], ['lista', 'Lista', List]];
  return (
    <>
      <div className="hero">
        <div><div className="eyebrow">{tenant.name} · UNInfra</div><h1>Obras e desenvolvimento <span>· {obras.filter((o) => !o.closed).length} em andamento</span></h1></div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => setNova({ titulo: '', tipo: 'Pavimentação', secretaria: 'Obras e Serviços Urbanos', local: '', fonte: 'Recurso próprio', orcado: '', prioridade: 'media', descricao: '', prazo: '', solicitante: '' })}><Plus size={16} />Nova obra</button>
          <div className="tabs glass" style={{ padding: 5, margin: 0 }}>
            {tabs.map(([k, l, I]) => <button key={k} className={`btn sm ${tab === k ? 'primary' : 'ghost'}`} onClick={() => setTab(k)}><I size={14} /><span className="hide-xs">{l}</span></button>)}
          </div>
        </div>
      </div>
      {tab !== 'painel' && (
        <div className="filters glass">
          <Search size={16} className="muted" />
          <input className="input grow" placeholder="Buscar obra, local, empresa ou nº" value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} />
          <select className="input" value={q.tipo} onChange={(e) => setQ({ ...q, tipo: e.target.value })}><option value="">Todos os tipos</option>{INFRA_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          <select className="input" value={q.fonte} onChange={(e) => setQ({ ...q, fonte: e.target.value })}><option value="">Todas as fontes</option>{INFRA_FONTES.map((x) => <option key={x}>{x}</option>)}</select>
          <label><input type="checkbox" checked={q.done} onChange={(e) => setQ({ ...q, done: e.target.checked })} />Mostrar entregues</label>
        </div>
      )}
      {tab === 'painel' && <Painel obras={obras} tenant={tenant} onOpen={setSel} />}
      {tab === 'funil' && <Funil obras={f} onOpen={setSel} />}
      {tab === 'lista' && <Lista obras={f} onOpen={setSel} />}
      {sel && <Modal title={`${sel.numero ? `Obra ${sel.numero} · ` : ''}${sel.titulo}`} onClose={() => setSel(null)}><ObraView obra={sel} tenant={tenant} onChange={(p, n) => update(sel, p, n)} /></Modal>}
      {nova && <NovaObra tenant={tenant} v={nova} set={setNova} onSubmit={criar} />}
    </>
  );
}

/* ---------------- Painel ---------------- */
function Painel({ obras, tenant, onOpen }) {
  const ativas = obras.filter((o) => !o.closed);
  const vivas = obras.filter((o) => !o.cancelled);
  const orcado = ativas.reduce((s, o) => s + Number(o.orcado || 0), 0);
  const contratado = vivas.reduce((s, o) => s + Number(o.contratado || 0), 0);
  const med = vivas.reduce((s, o) => s + medido(o), 0);
  const atr = ativas.filter(atrasada); const par = ativas.filter(parada);
  const semPc = obras.filter((o) => !o.cancelled && o.stage === 5 && ['Emenda parlamentar', 'Convênio estadual', 'Convênio federal'].includes(o.fonte) && !o.tasks?.find((t) => t.label.startsWith('Prestação'))?.done);
  const porFonte = INFRA_FONTES.map((fz) => [fz, ativas.filter((o) => o.fonte === fz).reduce((s, o) => s + Number(o.orcado || 0), 0)]).filter(([, v]) => v > 0);
  const maxF = Math.max(1, ...porFonte.map(([, v]) => v));
  const atencao = [
    ...atr.map((o) => [o, `Prazo venceu em ${fd(o.prazo)}`, 'var(--bad)']),
    ...par.map((o) => [o, `Em execução sem movimentação há ${diasDesde(ultimaMov(o))} dias`, 'var(--warn)']),
    ...semPc.map((o) => [o, `Recurso de ${o.fonte.toLowerCase()}: falta a prestação de contas`, 'var(--warn)']),
  ];
  return (
    <>
      <div className="emp-kpis sa-kpis">
        <div className="glass"><small>Obras em andamento</small><b>{ativas.length}</b></div>
        <div className="glass"><small>Orçado (em andamento)</small><b>{mi(orcado)}</b></div>
        <div className="glass"><small>Contratado</small><b>{mi(contratado)}</b></div>
        <div className="glass"><small>Medido / executado</small><b>{mi(med)}</b></div>
        <div className={`glass ${atr.length + par.length ? 'warn' : ''}`}><small>Atrasadas ou paradas</small><b>{atr.length + par.length}</b></div>
      </div>
      <div className="sa-two">
        <div className="glass card">
          <h3 className="sa-h"><Columns3 size={16} />Obras por etapa</h3>
          <div className="if-etapas">
            {INFRA_STAGES.map((s, i) => { const n = ativas.filter((o) => o.stage === i).length; return <div key={s.name} style={{ '--c': STAGE_COR[i] }}><b>{n}</b><small>{i + 1}. {s.name}</small></div>; })}
          </div>
          <h3 className="sa-h" style={{ marginTop: 16 }}><Landmark size={16} />De onde vem o dinheiro</h3>
          {!porFonte.length && <p className="muted">Nenhuma obra em andamento.</p>}
          {porFonte.map(([fz, v]) => <div key={fz} className="if-bar"><span>{fz}</span><div className="bar"><i style={{ width: `${(v / maxF) * 100}%` }} /></div><b>{mi(v)}</b></div>)}
        </div>
        <div className="glass card">
          <h3 className="sa-h"><AlertTriangle size={16} />Pede atenção</h3>
          {!atencao.length && <p className="muted">Nenhuma obra atrasada, parada ou com prestação de contas pendente.</p>}
          <div className="sa-list">
            {atencao.map(([o, txt, c], i) => (
              <button key={i} className="sa-row" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => onOpen(o)}>
                <span className="if-dot" style={{ background: c }} /><div className="grow"><b>{o.titulo}</b><small>{txt}</small></div></button>))}
          </div>
        </div>
      </div>
      <div className="glass card" style={{ marginTop: 14 }}>
        <h3 className="sa-h"><MapPin size={16} />Onde estão as obras</h3>
        <MapaObras obras={vivas} tenant={tenant} onOpen={onOpen} />
        <div className="if-leg">{INFRA_STAGES.map((s, i) => <span key={s.name}><i style={{ background: STAGE_COR[i] }} />{s.name}</span>)}</div>
      </div>
    </>
  );
}

function MapaObras({ obras, tenant, onOpen }) {
  const el = useRef(null); const map = useRef(null); const grp = useRef(null);
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false }).setView([tenant.lat ?? -15.78, tenant.lng ?? -47.93], 14);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }).addTo(m);
    map.current = m; grp.current = L.layerGroup().addTo(m);
    setTimeout(() => m.invalidateSize(), 150);
    return () => m.remove();
  }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!grp.current) return; grp.current.clearLayers();
    obras.filter((o) => o.lat).forEach((o) => {
      const c = o.closed ? STAGE_COR[5] : STAGE_COR[o.stage];
      const ic = L.divIcon({ className: '', html: `<div class="if-pin" style="--c:${c}">🚧</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([o.lat, o.lng], { icon: ic, title: o.titulo }).addTo(grp.current).on('click', () => onOpen(o));
    });
  }, [obras]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="if-map" />;
}

/* ---------------- Funil ---------------- */
function Funil({ obras, onOpen }) {
  return (
    <div className="kanban">
      {INFRA_STAGES.map((s, i) => {
        const list = obras.filter((o) => o.stage === i && !o.cancelled);
        return (
          <div key={s.name} className="glass col">
            <div className="col-head"><span>{i + 1}. {s.name}</span><span className="n">{list.length}</span></div>
            {list.map((o) => {
              const tk = (o.tasks || []).filter((t) => t.stage === i); const done = tk.filter((t) => t.done).length;
              return (
                <div key={o.id} className="ticket" onClick={() => onOpen(o)}>
                  <div className="t-top"><span>{o.tipo}</span>{o.closed ? <span className="badge on">entregue</span> : <span className={`prio-${o.prioridade}`}>● {o.prioridade}</span>}</div>
                  <div className="t-title">{o.titulo}</div>
                  <div className="t-top"><span>{o.local || '—'}</span><span>{mi(Number(o.contratado || o.orcado || 0))}</span></div>
                  <div className="bar"><i style={{ width: `${tk.length ? (done / tk.length) * 100 : 100}%` }} /></div>
                  <div className="t-top"><span>{done}/{tk.length} tarefas</span>
                    {atrasada(o) ? <span className="prio-alta">atrasada</span> : parada(o) ? <span className="prio-media">parada</span> : <span>{o.prazo ? `prazo ${fd(o.prazo)}` : ''}</span>}</div>
                </div>
              );
            })}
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
      <table className="t"><thead><tr><th>Nº</th><th>Obra</th><th>Tipo</th><th>Etapa</th><th>Fonte</th><th>Orçado</th><th>Contratado</th><th>Físico</th><th>Prazo</th></tr></thead>
        <tbody>{obras.map((o) => (
          <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => onOpen(o)}>
            <td>{o.numero}</td><td><b>{o.titulo}</b><br /><small className="muted">{o.local}</small></td><td>{o.tipo}</td>
            <td><span className="badge" style={{ color: o.closed ? STAGE_COR[5] : STAGE_COR[o.stage] }}>{o.cancelled ? 'Cancelada' : o.closed ? 'Entregue' : INFRA_STAGES[o.stage].name}</span></td>
            <td>{o.fonte}</td><td>{mi(Number(o.orcado || 0))}</td><td>{o.contratado ? mi(Number(o.contratado)) : '—'}</td><td>{fisico(o)}%</td>
            <td className={atrasada(o) ? 'prio-alta' : ''}>{fd(o.prazo)}</td></tr>))}
          {!obras.length && <tr><td colSpan={9} className="muted">Nenhuma obra encontrada.</td></tr>}
        </tbody></table>
    </div>
  );
}

/* ---------------- Ficha da obra ---------------- */
function ObraView({ obra: o, tenant, onChange }) {
  const [med, setMed] = useState(null);
  const tasks = o.tasks || [];
  const stageTasks = tasks.filter((t) => t.stage === o.stage);
  const allDone = stageTasks.every((t) => t.done);
  const ro = o.closed;
  const setTask = (id, patch, note) => onChange({ tasks: tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, note);
  const toggle = (t) => setTask(t.id, { done: !t.done }, `${t.done ? 'Reaberta' : 'Concluída'}: ${t.label}${t.note ? ` — ${t.note}` : ''}`);
  const move = (dir) => onChange({ stage: o.stage + dir }, dir > 0 ? `Etapa: ${INFRA_STAGES[o.stage + 1].name}` : `Devolvida para ajustes: ${INFRA_STAGES[o.stage - 1].name}`);
  const campo = (k, label, type = 'text', fmt) => (
    <label className="f">{label}<input className="input" type={type} disabled={ro} defaultValue={o[k] ?? ''}
      onBlur={(e) => { const v = type === 'number' ? Number(e.target.value || 0) : e.target.value; if (v !== (o[k] ?? (type === 'number' ? 0 : ''))) onChange({ [k]: v }, `${label}: ${fmt ? fmt(v) : v || '—'}`); }} /></label>
  );
  const totMed = medido(o); const fis = fisico(o);
  const addMed = (e) => {
    e.preventDefault();
    const m = { id: Date.now().toString(36), data: med.data, valor: Number(med.valor || 0), pct: Number(med.pct || 0), obs: med.obs };
    onChange({ medicoes: [...(o.medicoes || []), m] }, `Medição ${(o.medicoes || []).length + 1}: ${brl(m.valor)} · ${m.pct}% físico acumulado`);
    setMed(null);
  };
  return (
    <>
      <div className="muted" style={{ fontSize: 13 }}>{o.tipo} · {o.secretaria} · {o.local || 'local não informado'} · cadastrada em {fmtDate(o.created_at)}{o.solicitante ? ` · pedido de ${o.solicitante}` : ''}</div>
      <div className="stepper">{INFRA_STAGES.map((s, i) => <div key={i} title={s.name} className={i < o.stage || (i === o.stage && (allDone || o.closed)) ? 'done' : ''} />)}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b>{statusTxt(o)}</b>
        <span style={{ display: 'flex', gap: 6 }}>
          {atrasada(o) && <span className="badge prio-alta">atrasada</span>}
          {parada(o) && <span className="badge prio-media">sem movimentação</span>}
          <span className={`badge prio-${o.prioridade}`}>prioridade {o.prioridade}</span></span>
      </div>
      {o.descricao && <p className="muted">{o.descricao}</p>}

      <div className="if-nums">
        <div><small>Orçado</small><b>{mi(Number(o.orcado || 0))}</b></div>
        <div><small>Contratado</small><b>{o.contratado ? mi(Number(o.contratado)) : '—'}</b></div>
        <div><small>Medido</small><b>{mi(totMed)}</b>{o.contratado ? <small>{Math.round((100 * totMed) / o.contratado)}% do contrato</small> : null}</div>
        <div><small>Físico</small><b>{fis}%</b><div className="bar"><i style={{ width: `${fis}%` }} /></div></div>
      </div>

      <div className="if-form">
        {campo('fonte_detalhe', 'Origem do recurso (nº da emenda, convênio…)')}
        <label className="f">Fonte<select className="input" disabled={ro} value={o.fonte || ''} onChange={(e) => onChange({ fonte: e.target.value }, `Fonte: ${e.target.value}`)}>{INFRA_FONTES.map((x) => <option key={x}>{x}</option>)}</select></label>
        {campo('orcado', 'Orçado (R$)', 'number', brl)}
        {campo('contratado', 'Valor do contrato (R$)', 'number', brl)}
        {campo('empresa', 'Empresa contratada')}
        {campo('fiscal', 'Fiscal da obra')}
        {campo('inicio', 'Início', 'date', fd)}
        {campo('prazo', 'Prazo de entrega', 'date', fd)}
      </div>

      <h4 style={{ margin: '14px 0 4px' }}>Tarefas da etapa {o.stage + 1} · {INFRA_STAGES[o.stage].name}</h4>
      <div style={{ marginBottom: 12 }}>
        {stageTasks.map((t) => (
          <div key={t.id} className={`task ${t.done ? 'done' : ''}`}>
            <span onClick={() => !ro && toggle(t)} style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, textDecoration: 'none' }}>
              {t.done ? <CheckCircle2 size={18} color="var(--ok)" /> : <Circle size={18} />}<span>{t.label}</span></span>
            {!ro && <input className="input" style={{ width: 170, padding: '6px 10px', fontSize: 13 }} placeholder="Nº / observação" defaultValue={t.note || ''} onBlur={(e) => e.target.value !== (t.note || '') && setTask(t.id, { note: e.target.value })} />}
            {ro && t.note && <small className="muted">{t.note}</small>}
          </div>
        ))}
      </div>
      {!o.closed && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" disabled={o.stage === 0} onClick={() => move(-1)}><ChevronLeft size={14} />Devolver para ajustes</button>
            <button className="btn sm" onClick={() => onChange({ closed: true, cancelled: true }, 'Obra cancelada')}><Ban size={14} />Cancelar</button>
          </div>
          {o.stage < 5
            ? <button className="btn primary sm" disabled={!allDone} title={allDone ? '' : 'Conclua as tarefas da etapa'} onClick={() => move(1)}>Avançar etapa<ChevronRight size={14} /></button>
            : <button className="btn primary sm" disabled={!allDone} onClick={() => onChange({ closed: true }, 'Obra entregue e paga')}><Check size={14} />Concluir obra</button>}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0 6px' }}>
        <h4 style={{ margin: 0 }}><Ruler size={14} style={{ verticalAlign: -2 }} /> Medições</h4>
        {!ro && o.stage >= 4 && <button className="btn sm" onClick={() => setMed({ data: hoje(), valor: '', pct: fis || '', obs: '' })}><Plus size={14} />Registrar medição</button>}
      </div>
      {!(o.medicoes || []).length && <p className="muted" style={{ fontSize: 13 }}>{o.stage >= 4 ? 'Nenhuma medição ainda.' : 'As medições começam na etapa Execução.'}</p>}
      <div className="list">{(o.medicoes || []).map((m, i) => (
        <div key={m.id} className="row"><span className="badge">{i + 1}ª</span><div className="grow"><b>{brl(m.valor)}</b><small>{fd(m.data)} · {m.pct}% físico acumulado{m.obs ? ` · ${m.obs}` : ''}</small></div></div>))}</div>
      {med && (
        <form className="glass card" style={{ marginTop: 10, display: 'grid', gap: 10 }} onSubmit={addMed}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <label className="f">Data<input className="input" type="date" required value={med.data} onChange={(e) => setMed({ ...med, data: e.target.value })} /></label>
            <label className="f">Valor medido (R$)<input className="input" type="number" step="0.01" required value={med.valor} onChange={(e) => setMed({ ...med, valor: e.target.value })} /></label>
            <label className="f">% físico acumulado<input className="input" type="number" min="0" max="100" required value={med.pct} onChange={(e) => setMed({ ...med, pct: e.target.value })} /></label>
          </div>
          <label className="f">Observação<input className="input" placeholder="Ex.: boletim de medição nº 2, base e sub-base concluídas" value={med.obs} onChange={(e) => setMed({ ...med, obs: e.target.value })} /></label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button type="button" className="btn sm" onClick={() => setMed(null)}>Cancelar</button><button className="btn primary sm">Salvar medição</button></div>
        </form>
      )}

      <h4 style={{ margin: '16px 0 6px' }}><MapPin size={14} style={{ verticalAlign: -2 }} /> Local</h4>
      {ro ? <p className="muted" style={{ fontSize: 13 }}>{o.lat ? `${Number(o.lat).toFixed(5)}, ${Number(o.lng).toFixed(5)}` : 'Sem ponto no mapa.'}</p>
        : <PointPicker tenant={tenant} value={o.lat ? { lat: o.lat, lng: o.lng } : null} onChange={(p) => onChange(p, 'Local marcado no mapa')} />}

      <h4 style={{ margin: '16px 0 6px' }}>Histórico</h4>
      <div className="list">{[...(o.history || [])].reverse().map((h, i) => <div key={i} className="muted" style={{ fontSize: 13 }}>{fmtDate(h.at)} — {h.text}{h.by ? ` · ${h.by}` : ''}</div>)}</div>
    </>
  );
}

function NovaObra({ tenant, v, set, onSubmit }) {
  const ch = (k) => (e) => set({ ...v, [k]: e.target.value });
  return (
    <Modal title="Nova obra ou projeto" onClose={() => set(null)}>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <label className="f">O que é<input className="input" required autoFocus placeholder="Ex.: Calçamento da Rua São José" value={v.titulo} onChange={ch('titulo')} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label className="f">Tipo<select className="input" value={v.tipo} onChange={ch('tipo')}>{INFRA_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="f">Secretaria<input className="input" value={v.secretaria} onChange={ch('secretaria')} /></label>
          <label className="f">Bairro / local<input className="input" placeholder="Ex.: Centro, zona rural (Barreiro)" value={v.local} onChange={ch('local')} /></label>
          <label className="f">Quem pediu<input className="input" placeholder="Ex.: Associação de moradores, vereador, ouvidoria" value={v.solicitante} onChange={ch('solicitante')} /></label>
          <label className="f">Fonte do recurso<select className="input" value={v.fonte} onChange={ch('fonte')}>{INFRA_FONTES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="f">Valor estimado (R$)<input className="input" type="number" step="0.01" value={v.orcado} onChange={ch('orcado')} /></label>
          <label className="f">Prioridade<select className="input" value={v.prioridade} onChange={ch('prioridade')}><option value="alta">Alta</option><option value="media">Média</option><option value="baixa">Baixa</option></select></label>
          <label className="f">Prazo desejado<input className="input" type="date" value={v.prazo} onChange={ch('prazo')} /></label>
        </div>
        <label className="f">Descrição<textarea className="input" rows={3} placeholder="O problema, o que precisa ser feito e quem é beneficiado" value={v.descricao} onChange={ch('descricao')} /></label>
        <PointPicker tenant={tenant} value={v.lat ? { lat: v.lat, lng: v.lng } : null} onChange={(p) => set({ ...v, ...p })} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn" onClick={() => set(null)}>Cancelar</button><button className="btn primary"><HardHat size={15} />Cadastrar obra</button></div>
      </form>
    </Modal>
  );
}

// Para o painel macro (Visão geral / Inteligência)
export const resumoInfra = (obras) => {
  const a = obras.filter((o) => !o.closed);
  return { ativas: a.length, orcado: a.reduce((s, o) => s + Number(o.orcado || 0), 0), atrasadas: a.filter((o) => atrasada(o) || parada(o)).length };
};
