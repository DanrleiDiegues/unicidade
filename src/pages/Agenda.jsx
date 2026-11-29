// Agenda da cidade: calendário (feriados, datas do município e da região, eventos, campanhas da saúde e prazos de obras)
// e horários de ônibus. Serve para qualquer cidade: cada prefeitura cadastra suas datas e linhas.
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Bus, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Phone, Clock, Info } from 'lucide-react';
import { api } from '../lib/api';
import { Modal } from '../ui';
import { TIPOS_EVENTO, feriadosNacionais, expandir, proximos, faltam, tipoDia, parseHoras } from '../lib/agenda';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const iso = (d) => d.toLocaleDateString('sv-SE');
const fd = (s) => { const t = new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }); return t.charAt(0).toUpperCase() + t.slice(1); };

// Junta tudo o que tem data na cidade num só lugar
export function useAgenda(tenant) {
  const [base, setBase] = useState({ ev: [], linhas: [], notices: [], obras: [] });
  const load = async () => {
    const [ev, linhas, notices, obras] = await Promise.all([
      api.rows('city_events', tenant.id).catch(() => []), api.rows('bus_lines', tenant.id).catch(() => []),
      tenant.modules?.includes('saude') ? api.rows('health_notices', tenant.id).catch(() => []) : [],
      tenant.modules?.includes('infra') ? api.rows('infra_works', tenant.id).catch(() => []) : [],
    ]);
    setBase({ ev, linhas, notices, obras });
  };
  useEffect(() => { load(); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const eventosDoAno = (ano) => [
    ...[ano - 1, ano, ano + 1].flatMap(feriadosNacionais),
    ...expandir(base.ev, ano),
    ...base.notices.filter((n) => n.inicio).map((n) => ({ data: n.inicio, fim: n.fim, titulo: n.titulo, tipo: 'saude', descricao: n.texto, local: n.local, auto: true })),
    ...base.obras.filter((o) => o.prazo && !o.cancelled && o.stage < 3).map((o) => ({ data: o.prazo, titulo: `Prazo da obra: ${o.titulo}`, tipo: 'obra', auto: true })),
  ];
  return { ...base, load, eventosDoAno };
}

export default function Agenda({ tenant, role, notify }) {
  const [tab, setTab] = useState('cal');
  const ag = useAgenda(tenant);
  const pode = role === 'geral';
  return (
    <>
      <div className="hero">
        <div><div className="eyebrow">{tenant.name} · Agenda da cidade</div><h1>Agenda da cidade</h1></div>
        <div className="tabs glass" style={{ padding: 5, margin: 0 }}>
          {[['cal', 'Calendário', CalendarDays], ['bus', 'Ônibus', Bus]].map(([k, l, I]) => (
            <button key={k} className={`btn sm ${tab === k ? 'primary' : 'ghost'}`} onClick={() => setTab(k)}><I size={14} />{l}</button>))}
        </div>
      </div>
      {tab === 'cal' && <Calendario tenant={tenant} ag={ag} pode={pode} notify={notify} />}
      {tab === 'bus' && <Onibus tenant={tenant} ag={ag} pode={pode} notify={notify} />}
    </>
  );
}

/* ---------------- Calendário ---------------- */
function Calendario({ tenant, ag, pode, notify }) {
  const hoje = iso(new Date());
  const [mes, setMes] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1, 12); });
  const [dia, setDia] = useState(hoje);
  const [ed, setEd] = useState(null);
  const ano = mes.getFullYear();
  const todos = useMemo(() => ag.eventosDoAno(ano), [ag, ano]);
  const doDia = (d) => todos.filter((e) => e.data === d || (e.fim && e.data <= d && e.fim >= d));
  const celulas = useMemo(() => {
    const ini = new Date(mes); ini.setDate(1 - ini.getDay());
    return [...Array(42)].map((_, i) => { const d = new Date(ini); d.setDate(ini.getDate() + i); return d; });
  }, [mes]);
  const prox = todos.filter((e) => e.data >= hoje && e.data <= iso(new Date(Date.now() + 45 * 864e5))).sort((a, b) => a.data.localeCompare(b.data));
  const mudaMes = (n) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1, 12));
  const salvar = async (e) => {
    e.preventDefault();
    const x = { titulo: ed.titulo, data: ed.data, fim: ed.fim || null, tipo: ed.tipo, local: ed.local, descricao: ed.descricao, recorrente: !!ed.recorrente, contar_anos: !!ed.contar_anos, fonte: ed.fonte || '' };
    if (ed.id) await api.updateRow('city_events', ed.id, x); else await api.addRow('city_events', { ...x, tenant_id: tenant.id });
    setEd(null); notify('Data salva na agenda.'); ag.load();
  };
  const apagar = async () => { if (!window.confirm('Apagar esta data da agenda?')) return; await api.delRow('city_events', ed.id); setEd(null); ag.load(); };
  const Item = ({ e }) => (
    <div className={`ag-item t-${e.tipo}`}>
      <div className="grow"><b>{e.titulo}{e.anos > 0 ? ` · ${e.anos} anos` : ''}</b>
        <small>{TIPOS_EVENTO[e.tipo] || e.tipo}{e.fim && e.fim !== e.data ? ` · até ${fd(e.fim)}` : ''}{e.local ? ` · ${e.local}` : ''}</small>
        {e.descricao && <small className="ag-desc">{e.descricao}</small>}</div>
      {pode && e.id && !e.auto && <button className="btn ghost sm" title="Editar" onClick={() => { const orig = ag.ev.find((x) => x.id === e.id); setEd({ ...orig }); }}><Pencil size={14} /></button>}
    </div>
  );
  return (
    <div className="ag-wrap">
      <div className="glass card">
        <div className="ag-head">
          <button className="btn ghost sm" onClick={() => mudaMes(-1)} aria-label="Mês anterior"><ChevronLeft size={16} /></button>
          <h3>{MESES[mes.getMonth()]} {ano}</h3>
          <button className="btn ghost sm" onClick={() => mudaMes(1)} aria-label="Próximo mês"><ChevronRight size={16} /></button>
          <button className="btn sm" onClick={() => { const d = new Date(); setMes(new Date(d.getFullYear(), d.getMonth(), 1, 12)); setDia(hoje); }}>Hoje</button>
          <span className="grow" />
          {pode && <button className="btn primary sm" onClick={() => setEd({ titulo: '', data: dia, tipo: 'festa', recorrente: false })}><Plus size={14} />Nova data</button>}
        </div>
        <div className="ag-grid">
          {SEM.map((s) => <div key={s} className="ag-sem">{s}</div>)}
          {celulas.map((d) => {
            const k = iso(d); const es = todos.filter((e) => e.data === k); const todosDia = doDia(k); const fer = todosDia.some((e) => e.tipo === 'feriado');
            return (
              <button key={k} className={`ag-dia ${d.getMonth() !== mes.getMonth() ? 'fora' : ''} ${k === hoje ? 'hoje' : ''} ${k === dia ? 'sel' : ''} ${fer || d.getDay() === 0 ? 'fer' : ''}`} onClick={() => setDia(k)}>
                <span className="n">{d.getDate()}</span>
                {es.slice(0, 2).map((e, i) => <span key={i} className={`ag-tag t-${e.tipo}`}>{e.titulo}</span>)}
                {es.length > 2 && <span className="ag-mais">+{es.length - 2}</span>}
              </button>
            );
          })}
        </div>
        <div className="ag-leg">{['feriado', 'facultativo', 'municipal', 'regiao', 'festa', 'saude', 'obra'].map((t) => <span key={t} className={`t-${t}`}><i />{TIPOS_EVENTO[t]}</span>)}</div>
      </div>
      <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
        <div className="glass card">
          <h3 className="sa-h"><CalendarDays size={16} />{fd(dia)}</h3>
          {!doDia(dia).length && <p className="muted">Nada marcado neste dia.</p>}
          <div className="sa-list">{doDia(dia).map((e, i) => <Item key={i} e={e} />)}</div>
        </div>
        <div className="glass card">
          <h3 className="sa-h"><Clock size={16} />Próximos 45 dias</h3>
          <div className="sa-list">{prox.map((e, i) => <div key={i} className="ag-prox" onClick={() => { setDia(e.data); const d = new Date(e.data + 'T12:00'); setMes(new Date(d.getFullYear(), d.getMonth(), 1, 12)); }}><span>{fd(e.data)}</span><Item e={e} /></div>)}</div>
          {!prox.length && <p className="muted">Nenhuma data nos próximos dias.</p>}
        </div>
      </div>
      {ed && (
        <Modal title={ed.id ? 'Editar data' : 'Nova data na agenda'} onClose={() => setEd(null)}>
          <form onSubmit={salvar} style={{ display: 'grid', gap: 12 }}>
            <label className="f">O quê<input className="input" required autoFocus value={ed.titulo} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} placeholder="Ex.: Festa de São Sebastião, reunião do conselho, vacinação…" /></label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <label className="f">Data<input className="input" type="date" required value={ed.data} onChange={(e) => setEd({ ...ed, data: e.target.value })} /></label>
              <label className="f">Até (opcional)<input className="input" type="date" value={ed.fim || ''} onChange={(e) => setEd({ ...ed, fim: e.target.value })} /></label>
              <label className="f">Tipo<select className="input" value={ed.tipo} onChange={(e) => setEd({ ...ed, tipo: e.target.value })}>{['feriado', 'facultativo', 'municipal', 'regiao', 'festa', 'prefeitura'].map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}</select></label>
            </div>
            <label className="f">Local<input className="input" value={ed.local || ''} onChange={(e) => setEd({ ...ed, local: e.target.value })} /></label>
            <label className="f">Detalhes<textarea className="input" rows={2} value={ed.descricao || ''} onChange={(e) => setEd({ ...ed, descricao: e.target.value })} /></label>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label><input type="checkbox" checked={!!ed.recorrente} onChange={(e) => setEd({ ...ed, recorrente: e.target.checked })} /> Repete todo ano</label>
              {ed.recorrente && <label><input type="checkbox" checked={!!ed.contar_anos} onChange={(e) => setEd({ ...ed, contar_anos: e.target.checked })} /> Mostrar quantos anos (use o ano original na data)</label>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              {ed.id ? <button type="button" className="btn ghost sm" onClick={apagar}><Trash2 size={14} />Apagar</button> : <span />}
              <div style={{ display: 'flex', gap: 8 }}><button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button><button className="btn primary">Salvar</button></div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Ônibus ---------------- */
function Onibus({ tenant, ag, pode, notify }) {
  const [ed, setEd] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  const eventos = ag.eventosDoAno(new Date().getFullYear());
  const hojeTipo = tipoDia(new Date(), eventos);
  const salvar = async (e) => {
    e.preventDefault();
    const x = { nome: ed.nome, empresa: ed.empresa, origem: ed.origem, destino: ed.destino, telefone: ed.telefone, obs: ed.obs, fonte: ed.fonte,
      horarios: { util: { ida: parseHoras(ed.ui), volta: parseHoras(ed.uv) }, fds: { ida: parseHoras(ed.fi), volta: parseHoras(ed.fv) } } };
    if (ed.id) await api.updateRow('bus_lines', ed.id, x); else await api.addRow('bus_lines', { ...x, tenant_id: tenant.id });
    setEd(null); notify('Linha salva.'); ag.load();
  };
  const abrir = (l) => setEd(l ? { ...l, ui: (l.horarios?.util?.ida || []).join(' '), uv: (l.horarios?.util?.volta || []).join(' '), fi: (l.horarios?.fds?.ida || []).join(' '), fv: (l.horarios?.fds?.volta || []).join(' ') }
    : { nome: '', empresa: '', origem: tenant.name, destino: '', telefone: '', obs: '', fonte: '', ui: '', uv: '', fi: '', fv: '' });
  const apagar = async () => { if (!window.confirm('Apagar esta linha?')) return; await api.delRow('bus_lines', ed.id); setEd(null); ag.load(); };
  return (
    <>
      {pode && <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}><button className="btn primary sm" onClick={() => abrir(null)}><Plus size={14} />Nova linha</button></div>}
      {!ag.linhas.length && <div className="glass card muted">Nenhuma linha de ônibus cadastrada para {tenant.name}.</div>}
      {ag.linhas.map((l) => (
        <div key={l.id} className="glass card bus-card">
          <div className="bus-top">
            <div><h3 style={{ margin: 0 }}><Bus size={17} style={{ verticalAlign: -3 }} /> {l.nome}</h3><small className="muted">{l.empresa}{l.telefone ? ' · ' : ''}{l.telefone && <a href={`tel:${l.telefone.replace(/\D/g, '')}`}><Phone size={12} style={{ verticalAlign: -1 }} /> {l.telefone}</a>}</small></div>
            {pode && <button className="btn ghost sm" onClick={() => abrir(l)}><Pencil size={14} />Editar horários</button>}
          </div>
          <div className="bus-prox">
            {[['ida', l.origem, l.destino], ['volta', l.destino, l.origem]].map(([s, de, para]) => {
              const p = proximos(l, s, eventos);
              return (
                <div key={s}>
                  <small className="muted">Próximo saindo de {de} → {para}</small>
                  {p[0] ? <><b className="bus-h">{p[0].hora}</b><span className="bus-f">{p[0].dia ? (p[0].dia === 1 ? 'amanhã' : 'depois de amanhã') : faltam(p[0].quando)}</span>
                    <small className="muted">depois: {p.slice(1).map((x) => x.hora + (x.dia ? ' (amanhã)' : '')).join(' · ') || '—'}</small></> : <b className="bus-h">—</b>}
                </div>
              );
            })}
          </div>
          <div className="bus-tabs">
            {[['util', 'Segunda a sexta'], ['fds', 'Sábados, domingos e feriados']].map(([k, t]) => (
              <div key={k} className={hojeTipo === k ? 'hoje' : ''}>
                <h4>{t}{hojeTipo === k && <span className="badge on">hoje</span>}</h4>
                <div className="bus-cols">
                  {[['ida', `Saída de ${l.origem}`], ['volta', `Saída de ${l.destino}`]].map(([s, tt]) => (
                    <div key={s}><small className="muted">{tt}</small><div className="bus-hs">{(l.horarios?.[k]?.[s] || []).map((h) => <span key={h}>{h}</span>)}</div></div>))}
                </div>
              </div>))}
          </div>
          {(l.obs || l.fonte) && <p className="bus-obs"><Info size={13} />{l.obs}{l.fonte ? ` Fonte: ${l.fonte}.` : ''}</p>}
        </div>
      ))}
      {ed && (
        <Modal title={ed.id ? 'Editar linha' : 'Nova linha de ônibus'} onClose={() => setEd(null)}>
          <form onSubmit={salvar} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label className="f">Nome da linha<input className="input" required value={ed.nome} onChange={(e) => setEd({ ...ed, nome: e.target.value })} placeholder="Ex.: Chácara ⇄ Juiz de Fora" /></label>
              <label className="f">Empresa<input className="input" value={ed.empresa} onChange={(e) => setEd({ ...ed, empresa: e.target.value })} /></label>
              <label className="f">Sai de<input className="input" required value={ed.origem} onChange={(e) => setEd({ ...ed, origem: e.target.value })} /></label>
              <label className="f">Vai para<input className="input" required value={ed.destino} onChange={(e) => setEd({ ...ed, destino: e.target.value })} /></label>
              <label className="f">Telefone<input className="input" value={ed.telefone} onChange={(e) => setEd({ ...ed, telefone: e.target.value })} /></label>
              <label className="f">Fonte dos horários<input className="input" value={ed.fonte} onChange={(e) => setEd({ ...ed, fonte: e.target.value })} /></label>
            </div>
            <small className="muted">Digite os horários separados por espaço. Ex.: 06:30 07:30 09:00</small>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label className="f">Seg a sex · saída de {ed.origem || 'origem'}<textarea className="input" rows={2} value={ed.ui} onChange={(e) => setEd({ ...ed, ui: e.target.value })} /></label>
              <label className="f">Seg a sex · saída de {ed.destino || 'destino'}<textarea className="input" rows={2} value={ed.uv} onChange={(e) => setEd({ ...ed, uv: e.target.value })} /></label>
              <label className="f">Fim de semana e feriado · saída de {ed.origem || 'origem'}<textarea className="input" rows={2} value={ed.fi} onChange={(e) => setEd({ ...ed, fi: e.target.value })} /></label>
              <label className="f">Fim de semana e feriado · saída de {ed.destino || 'destino'}<textarea className="input" rows={2} value={ed.fv} onChange={(e) => setEd({ ...ed, fv: e.target.value })} /></label>
            </div>
            <label className="f">Observação<input className="input" value={ed.obs} onChange={(e) => setEd({ ...ed, obs: e.target.value })} /></label>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              {ed.id ? <button type="button" className="btn ghost sm" onClick={apagar}><Trash2 size={14} />Apagar linha</button> : <span />}
              <div style={{ display: 'flex', gap: 8 }}><button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button><button className="btn primary">Salvar</button></div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// Faixa "Hoje na cidade" para a Visão geral: próximo ônibus e próximas datas
export function AgendaHoje({ tenant, onOpen }) {
  const ag = useAgenda(tenant);
  const hoje = iso(new Date());
  const ev = ag.eventosDoAno(new Date().getFullYear()).filter((e) => e.data >= hoje && ['feriado', 'facultativo', 'municipal', 'regiao', 'festa', 'prefeitura', 'saude'].includes(e.tipo))
    .sort((a, b) => a.data.localeCompare(b.data)).slice(0, 3);
  const l = ag.linhas[0];
  const p = l ? proximos(l, 'ida', ag.eventosDoAno(new Date().getFullYear()), new Date(), 1)[0] : null;
  if (!l && !ev.length) return null;
  return (
    <button className="glass ag-hoje" onClick={() => onOpen('agenda')}>
      {l && p && <div className="ag-hoje-bus"><Bus size={18} /><div><small>Próximo ônibus para {l.destino}</small><b>{p.hora} <span>{p.dia ? 'amanhã' : faltam(p.quando)}</span></b></div></div>}
      <div className="ag-hoje-ev">{ev.map((e, i) => <div key={i}><small>{fd(e.data)}</small><b>{e.titulo}{e.anos > 0 ? ` · ${e.anos} anos` : ''}</b></div>)}</div>
      <span className="cn-go"><CalendarDays size={16} />Agenda da cidade →</span>
    </button>
  );
}
