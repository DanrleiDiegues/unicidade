// UNIsaúde: agenda de consultas, farmácia (estoque e dispensação), informativos à população e painel.
// Dados de saúde são sensíveis (LGPD): só os perfis "saude" e "geral" acessam (RLS no banco).
import { useEffect, useMemo, useState } from 'react';
import {
  HeartPulse, CalendarDays, Pill, Megaphone, LayoutDashboard, Plus, ChevronLeft, ChevronRight, Stethoscope, Search,
  MessageCircle, Copy, ShieldCheck, AlertTriangle, PackagePlus, HandHelping, Users, Pencil, Clock, UserPlus, Building2, MapPin, Phone,
} from 'lucide-react';
import { api } from '../lib/api';
import { Modal } from '../ui';

const T = { units: 'health_units', pros: 'health_pros', appts: 'health_appts', notices: 'health_notices', meds: 'health_meds', moves: 'health_moves' };
export const STATUS = {
  agendado: ['Agendado', '#2563eb'], confirmado: ['Confirmado', '#0891b2'], atendido: ['Atendido', '#16a34a'],
  faltou: ['Faltou', '#dc2626'], cancelado: ['Cancelado', '#64748b'],
};
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const TIPOS = ['Campanha', 'Vacinação', 'Aviso', 'Mutirão', 'Horário'];
const PUBLICOS = ['Todos', 'Idoso', 'Gestante', 'Criança', 'Pessoa com deficiência', 'Acamado', 'Zona rural'];
export const UNIT_TYPES = ['UBS', 'ESF / PSF', 'Fisioterapia', 'Odontologia', 'Farmácia', 'Saúde mental (CAPS)', 'Vigilância em saúde', 'Laboratório', 'Secretaria de Saúde', 'Outro'];
const GRUPOS = ['Idoso', 'Gestante', 'Criança', 'Pessoa com deficiência', 'Acamado', 'Zona rural'];

const hoje = () => new Date().toLocaleDateString('sv-SE');
const addDias = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const fd = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—');
const diasAte = (d) => (d ? Math.round((new Date(d + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5) : null);
const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fone = (t) => { const d = (t || '').replace(/\D/g, ''); return d.length >= 10 ? (d.startsWith('55') ? d : '55' + d) : null; };
const wa = (tel, txt) => `https://wa.me/${tel || ''}?text=${encodeURIComponent(txt)}`;
const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const slots = (p) => { const out = []; for (let m = min(p.inicio); m + Number(p.duracao) <= min(p.fim); m += Number(p.duracao)) out.push(hhmm(m)); return out; };
const unidadeDe = (d, p) => d.units.find((u) => u.id === p?.unidade_id);
const nomeUnidade = (d, p) => unidadeDe(d, p)?.nome || p?.unidade || '';
const ativo = (n, d = hoje()) => (!n.inicio || n.inicio <= d) && (!n.fim || n.fim >= d);

export default function Saude({ tenant, user, notify }) {
  const [tab, setTab] = useState('painel');
  const [d, setD] = useState({ units: [], pros: [], appts: [], notices: [], meds: [], moves: [], citizens: [] });
  const load = async () => {
    const [units, pros, appts, notices, meds, moves, citizens] = await Promise.all([
      api.rows(T.units, tenant.id).catch(() => []), api.rows(T.pros, tenant.id), api.rows(T.appts, tenant.id), api.rows(T.notices, tenant.id),
      api.rows(T.meds, tenant.id), api.rows(T.moves, tenant.id), api.citizens(tenant.id).catch(() => []),
    ]);
    setD({ units: units.sort((a, b) => UNIT_TYPES.indexOf(a.tipo) - UNIT_TYPES.indexOf(b.tipo) || a.nome.localeCompare(b.nome)), pros, appts, notices, meds, moves, citizens });
  };
  useEffect(() => { load().catch((e) => notify('Não consegui carregar o UNIsaúde: ' + e.message)); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Registra na linha do tempo do Cidadão 360º (área Saúde)
  const timeline = (citizen_id, titulo) => citizen_id && api.addCitizenEvent({ tenant_id: tenant.id, citizen_id, area: 'saude', titulo, data: hoje(), detalhe: '', por: user.name }).catch(() => {});
  const ctx = { tenant, user, notify, d, load, timeline, setTab };

  const tabs = [['painel', 'Painel', LayoutDashboard], ['agenda', 'Agenda de consultas', CalendarDays], ['farmacia', 'Farmácia', Pill], ['info', 'Informativos', Megaphone], ['unidades', 'Unidades', Building2]];
  return (
    <>
      <div className="section-title" style={{ marginTop: 0 }}>
        <h2><HeartPulse size={18} style={{ verticalAlign: -3, color: '#e11d48' }} /> UNIsaúde</h2>
        <div className="tabs glass" style={{ padding: 5, margin: 0 }}>
          {tabs.map(([k, l, I]) => <button key={k} className={`btn sm ${tab === k ? 'primary' : 'ghost'}`} onClick={() => setTab(k)}><I size={14} /><span className="hide-xs">{l}</span></button>)}
        </div>
      </div>
      <div className="glass lgpd"><ShieldCheck size={16} />Dados de saúde são sensíveis (LGPD): só a equipe da Saúde e o gabinete acessam. Cada consulta e cada remédio entregue entram na ficha do Cidadão 360º.</div>
      {tab === 'painel' && <Painel {...ctx} />}
      {tab === 'agenda' && <Agenda {...ctx} />}
      {tab === 'farmacia' && <Farmacia {...ctx} />}
      {tab === 'info' && <Informativos {...ctx} />}
      {tab === 'unidades' && <Unidades {...ctx} />}
    </>
  );
}

/* ---------------- Painel ---------------- */
function Painel({ d, setTab }) {
  const h = hoje();
  const doDia = d.appts.filter((a) => a.data === h && a.status !== 'cancelado').sort((a, b) => a.hora.localeCompare(b.hora));
  const ult30 = d.appts.filter((a) => a.data < h && a.data >= addDias(h, -30) && ['atendido', 'faltou'].includes(a.status));
  const faltas = ult30.length ? Math.round((100 * ult30.filter((a) => a.status === 'faltou').length) / ult30.length) : 0;
  const baixo = d.meds.filter((m) => Number(m.estoque) <= Number(m.minimo));
  const vencendo = d.meds.filter((m) => { const x = diasAte(m.validade); return x != null && x <= 60; });
  const entregues = d.moves.filter((m) => m.tipo === 'saida' && m.created_at.slice(0, 7) === h.slice(0, 7)).reduce((s, m) => s + Number(m.qtd), 0);
  const pro = (id) => d.pros.find((p) => p.id === id);
  return (
    <>
      <div className="emp-kpis sa-kpis">
        <button className="glass" onClick={() => setTab('agenda')}><small>Consultas hoje</small><b>{doDia.length}</b></button>
        <div className={`glass ${faltas >= 20 ? 'warn' : ''}`}><small>Faltas nos últimos 30 dias</small><b>{faltas}%</b></div>
        <button className={`glass ${baixo.length ? 'warn' : ''}`} onClick={() => setTab('farmacia')}><small>Remédios abaixo do mínimo</small><b>{baixo.length}</b></button>
        <button className={`glass ${vencendo.length ? 'warn' : ''}`} onClick={() => setTab('farmacia')}><small>Vencem em até 60 dias</small><b>{vencendo.length}</b></button>
        <div className="glass"><small>Unidades entregues no mês</small><b>{entregues.toLocaleString('pt-BR')}</b></div>
      </div>
      <div className="sa-two">
        <div className="glass card">
          <h3 className="sa-h"><Clock size={16} />Consultas de hoje</h3>
          {!doDia.length && <p className="muted">Nenhuma consulta marcada para hoje.</p>}
          <div className="sa-list">
            {doDia.map((a) => (
              <div key={a.id} className="sa-row"><b className="sa-hora">{a.hora}</b>
                <div className="grow"><b>{a.paciente}</b><small>{pro(a.pro_id)?.nome} · {pro(a.pro_id)?.especialidade} · {nomeUnidade(d, pro(a.pro_id))}</small></div>
                <span className="sa-st" style={{ '--c': STATUS[a.status][1] }}>{STATUS[a.status][0]}</span></div>))}
          </div>
        </div>
        <div className="glass card">
          <h3 className="sa-h"><Users size={16} />Moradores que pedem atenção</h3>
          <p className="muted" style={{ marginTop: -4, fontSize: 12.5 }}>Pelos perfis marcados no Cidadão 360º. Use nos informativos para avisar o público certo.</p>
          <div className="sa-grupos">
            {GRUPOS.map((g) => { const n = d.citizens.filter((c) => (c.tags || []).includes(g)).length; return <div key={g}><b>{n}</b><small>{g}</small></div>; })}
          </div>
          <h3 className="sa-h" style={{ marginTop: 16 }}><Megaphone size={16} />Informativos no ar</h3>
          {d.notices.filter((n) => ativo(n)).slice(0, 3).map((n) => <div key={n.id} className="sa-row"><span className="badge">{n.tipo}</span><div className="grow"><b>{n.titulo}</b><small>até {fd(n.fim)}</small></div></div>)}
          {!d.notices.some((n) => ativo(n)) && <p className="muted">Nenhum informativo ativo.</p>}
        </div>
      </div>
      <div className="glass card" style={{ marginTop: 14 }}>
        <h3 className="sa-h"><Building2 size={16} />Rede de saúde do município</h3>
        <div className="sa-rede">
          {d.units.filter((u) => u.ativo !== false).map((u) => {
            const ps = d.pros.filter((p) => p.unidade_id === u.id && p.ativo !== false);
            const n = doDia.filter((a) => ps.some((p) => p.id === a.pro_id)).length;
            return <button key={u.id} onClick={() => setTab('unidades')}><span className="badge">{u.tipo}</span><b>{u.nome}</b><small>{ps.length} profissionais · {n} consultas hoje</small></button>;
          })}
          {!d.units.length && <p className="muted">Cadastre as unidades de saúde da cidade na aba Unidades.</p>}
        </div>
      </div>
    </>
  );
}

/* ---------------- Agenda ---------------- */
function Agenda({ tenant, user, notify, d, load, timeline }) {
  const [dia, setDia] = useState(hoje());
  const [novo, setNovo] = useState(null); const [abrir, setAbrir] = useState(null); const [pros, setPros] = useState(false);
  const [uni, setUni] = useState('');
  const wd = new Date(dia + 'T12:00').getDay();
  const doDia = d.pros.filter((p) => p.ativo !== false && (!uni || p.unidade_id === uni) && (p.dias || []).map(Number).includes(wd));
  const marcadas = d.appts.filter((a) => a.data === dia && a.status !== 'cancelado');
  const diaLongo = new Date(dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
  return (
    <>
      <div className="sa-bar glass">
        <button className="btn ghost sm" onClick={() => setDia(addDias(dia, -1))} aria-label="Dia anterior"><ChevronLeft size={16} /></button>
        <input type="date" className="input sm" style={{ width: 'auto' }} value={dia} onChange={(e) => setDia(e.target.value || hoje())} />
        <button className="btn ghost sm" onClick={() => setDia(addDias(dia, 1))} aria-label="Próximo dia"><ChevronRight size={16} /></button>
        <b className="sa-dia">{diaLongo}</b>
        {dia !== hoje() && <button className="btn ghost sm" onClick={() => setDia(hoje())}>Hoje</button>}
        <span className="grow" />
        {d.units.length > 1 && <select className="input sm" style={{ width: 'auto', maxWidth: 260 }} value={uni} onChange={(e) => setUni(e.target.value)}><option value="">Todas as unidades</option>{d.units.filter((u) => u.ativo !== false).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>}
        <button className="btn sm" onClick={() => setPros(true)}><Stethoscope size={14} />Profissionais</button>
        <button className="btn primary sm" onClick={() => setNovo({ data: dia })}><Plus size={14} />Agendar</button>
      </div>
      {!d.pros.length && <div className="glass card cid-empty"><Stethoscope size={30} /><b>Cadastre os profissionais primeiro</b><span className="muted">Informe os dias e horários de atendimento de cada um. A agenda monta os horários sozinha.</span><button className="btn primary sm" onClick={() => setPros(true)}>Cadastrar profissional</button></div>}
      {!!d.pros.length && !doDia.length && <div className="glass card cid-empty"><CalendarDays size={30} /><b>Ninguém atende neste dia{uni ? ' nesta unidade' : ''}</b><span className="muted">Escolha outro dia{uni ? ', outra unidade' : ''} ou ajuste os dias de atendimento em Profissionais.</span></div>}
      <div className="sa-cols">
        {doDia.map((p) => {
          const minhas = marcadas.filter((a) => a.pro_id === p.id);
          const livres = slots(p).filter((s) => !minhas.some((a) => a.hora === s)).length;
          return (
            <div key={p.id} className="glass card sa-col">
              <div className="sa-col-h"><b>{p.nome}</b><small>{p.especialidade} · {nomeUnidade(d, p)}</small><span className="badge">{minhas.length} marcadas · {livres} livres</span></div>
              {slots(p).map((s) => {
                const a = minhas.find((x) => x.hora === s);
                return a
                  ? <button key={s} className="sa-slot cheio" style={{ '--c': STATUS[a.status][1] }} onClick={() => setAbrir(a)}><b>{s}</b><span className="grow">{a.paciente}</span><small>{STATUS[a.status][0]}</small></button>
                  : <button key={s} className="sa-slot" onClick={() => setNovo({ data: dia, pro_id: p.id, hora: s })}><b>{s}</b><span className="grow muted">Livre</span><Plus size={13} /></button>;
              })}
              {minhas.filter((a) => !slots(p).includes(a.hora)).map((a) => <button key={a.id} className="sa-slot cheio" style={{ '--c': STATUS[a.status][1] }} onClick={() => setAbrir(a)}><b>{a.hora}</b><span className="grow">{a.paciente} (encaixe)</span><small>{STATUS[a.status][0]}</small></button>)}
            </div>);
        })}
      </div>
      {novo && <NovaConsulta {...{ tenant, user, notify, d, load, timeline }} ini={novo} onClose={() => setNovo(null)} />}
      {abrir && <Consulta {...{ tenant, notify, d, load, timeline }} a={abrir} onClose={() => setAbrir(null)} />}
      {pros && <Profissionais {...{ tenant, d, load }} onClose={() => setPros(false)} />}
    </>
  );
}

// Escolhe o paciente no cadastro do Cidadão 360º; se não existir, cadastra ali mesmo.
function Paciente({ tenant, d, load, value, onChange }) {
  const [q, setQ] = useState(value?.nome || ''); const [novo, setNovo] = useState(false);
  const [f, setF] = useState({ nome: '', nascimento: '', telefone: '', bairro: '' });
  const achados = q.length >= 2 && !value ? d.citizens.filter((c) => norm(`${c.nome} ${c.cpf} ${c.telefone}`).includes(norm(q))).slice(0, 6) : [];
  if (value) return <div className="sa-pac"><b>{value.nome}</b><small>{[value.telefone, value.bairro].filter(Boolean).join(' · ')}</small><button type="button" className="btn ghost sm" onClick={() => { onChange(null); setQ(''); }}>Trocar</button></div>;
  if (novo) return (
    <div className="sa-novo glass">
      <b style={{ fontSize: 13 }}>Cadastro rápido do paciente</b>
      <input className="input" placeholder="Nome completo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <input className="input" type="date" title="Nascimento" value={f.nascimento} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
        <input className="input" placeholder="Telefone" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} />
        <input className="input" placeholder="Bairro" value={f.bairro} onChange={(e) => setF({ ...f, bairro: e.target.value })} />
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn primary sm" disabled={f.nome.trim().length < 3} onClick={async () => {
          const c = await api.addCitizen({ ...f, nascimento: f.nascimento || null, tags: [], cpf: '', email: '', endereco: '', notas: '', tenant_id: tenant.id });
          await load(); onChange(c); setNovo(false);
        }}>Salvar paciente</button>
        <button type="button" className="btn ghost sm" onClick={() => setNovo(false)}>Cancelar</button>
      </div>
    </div>);
  return (
    <div className="sa-busca">
      <div className="cid-search"><Search size={14} /><input autoFocus placeholder="Buscar paciente por nome, CPF ou telefone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {achados.map((c) => <button type="button" key={c.id} className="cid-item" onClick={() => { onChange(c); setQ(c.nome); }}><div className="grow"><b>{c.nome}</b><small>{[c.telefone, c.bairro].filter(Boolean).join(' · ')}</small></div></button>)}
      {q.length >= 2 && !achados.length && <small className="muted">Ninguém encontrado com “{q}”.</small>}
      <button type="button" className="btn ghost sm" style={{ justifySelf: 'start' }} onClick={() => { setNovo(true); setF({ ...f, nome: q }); }}><UserPlus size={14} />Cadastrar novo paciente</button>
    </div>);
}

function NovaConsulta({ tenant, user, notify, d, load, timeline, ini, onClose }) {
  const [f, setF] = useState({ data: ini.data, pro_id: ini.pro_id || d.pros[0]?.id || '', hora: ini.hora || '', motivo: '' });
  const [pac, setPac] = useState(null); const [err, setErr] = useState('');
  const p = d.pros.find((x) => x.id === f.pro_id);
  const ocupados = d.appts.filter((a) => a.data === f.data && a.pro_id === f.pro_id && a.status !== 'cancelado').map((a) => a.hora);
  const livres = p ? slots(p).filter((s) => !ocupados.includes(s)) : [];
  const atende = p && (p.dias || []).map(Number).includes(new Date(f.data + 'T12:00').getDay());
  const jaTem = pac && d.appts.some((a) => a.citizen_id === pac.id && a.data >= hoje() && ['agendado', 'confirmado'].includes(a.status) && a.pro_id === f.pro_id);
  async function save(e) {
    e.preventDefault(); setErr('');
    if (!pac) return setErr('Escolha o paciente.');
    if (!f.hora) return setErr('Escolha o horário.');
    if (ocupados.includes(f.hora)) return setErr('Esse horário acabou de ser ocupado. Escolha outro.');
    await api.addRow(T.appts, { tenant_id: tenant.id, ...f, citizen_id: pac.id, paciente: pac.nome, telefone: pac.telefone || '', status: 'agendado', por: user.name });
    timeline(pac.id, `Consulta agendada: ${p.especialidade} com ${p.nome} em ${fd(f.data)} às ${f.hora}`);
    await load(); notify(`Consulta de ${pac.nome} agendada para ${fd(f.data)} às ${f.hora}.`); onClose();
  }
  return (
    <Modal title="Agendar consulta" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <div className="f" style={{ fontSize: 13, color: 'var(--muted)', display: 'grid', gap: 6 }}>Paciente<Paciente {...{ tenant, d, load }} value={pac} onChange={setPac} /></div>
        {jaTem && <small className="sa-alerta"><AlertTriangle size={13} />Este paciente já tem consulta marcada com este profissional.</small>}
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 10 }}>
          <label className="f">Profissional<select className="input" value={f.pro_id} onChange={(e) => setF({ ...f, pro_id: e.target.value, hora: '' })}>{d.pros.filter((x) => x.ativo !== false).map((x) => <option key={x.id} value={x.id}>{x.nome} · {x.especialidade} · {nomeUnidade(d, x)}</option>)}</select></label>
          <label className="f">Data<input className="input" type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value, hora: '' })} /></label>
        </div>
        <div className="f" style={{ fontSize: 13, color: 'var(--muted)', display: 'grid', gap: 6 }}>Horário
          {!atende && p && <small className="sa-alerta"><AlertTriangle size={13} />{p.nome} não atende {DIAS[new Date(f.data + 'T12:00').getDay()].toLowerCase()}. Atende: {(p.dias || []).map((x) => DIAS[x]).join(', ')}.</small>}
          {atende && <div className="sa-horas">{livres.map((s) => <button type="button" key={s} className={`tagchk ${f.hora === s ? 'on' : ''}`} onClick={() => setF({ ...f, hora: s })}>{s}</button>)}{!livres.length && <small>Agenda cheia neste dia.</small>}</div>}
          <label className="sa-encaixe">ou encaixe às <input className="input sm" type="time" value={livres.includes(f.hora) ? '' : f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></label>
        </div>
        <label className="f">Motivo (opcional)<input className="input" placeholder="Retorno, renovação de receita, pré-natal…" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} /></label>
        {err && <small style={{ color: 'var(--bad)' }}>{err}</small>}
        <button className="btn primary">Agendar</button>
      </form>
    </Modal>
  );
}

function Consulta({ tenant, notify, d, load, timeline, a, onClose }) {
  const p = d.pros.find((x) => x.id === a.pro_id);
  const tel = fone(a.telefone);
  const msg = `Olá, ${a.paciente.split(' ')[0]}! Lembrete da Secretaria de Saúde de ${tenant.name}: sua consulta (${p?.especialidade}) com ${p?.nome} é em ${fd(a.data)} às ${a.hora}, na ${nomeUnidade(d, p)}${unidadeDe(d, p)?.endereco ? ` (${unidadeDe(d, p).endereco})` : ''}. Leve documento com foto e o cartão do SUS. Se não puder ir, avise para liberarmos a vaga.`;
  async function status(s) {
    await api.updateRow(T.appts, a.id, { status: s });
    if (s === 'atendido') timeline(a.citizen_id, `Consulta realizada: ${p?.especialidade} com ${p?.nome}`);
    if (s === 'faltou') timeline(a.citizen_id, `Faltou à consulta de ${p?.especialidade} (${fd(a.data)})`);
    await load(); notify(`${a.paciente}: ${STATUS[s][0].toLowerCase()}.`); onClose();
  }
  return (
    <Modal title={`${a.hora} · ${a.paciente}`} onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="cid-meta"><span><Stethoscope size={13} />{p?.nome} · {p?.especialidade}</span><span><Building2 size={13} />{nomeUnidade(d, p)}</span><span><CalendarDays size={13} />{fd(a.data)}</span>{a.motivo && <span>Motivo: {a.motivo}</span>}</div>
        <div><span className="sa-st" style={{ '--c': STATUS[a.status][1] }}>{STATUS[a.status][0]}</span></div>
        <div className="f" style={{ fontSize: 13, color: 'var(--muted)' }}>Mudar situação</div>
        <div className="chips">{Object.entries(STATUS).filter(([k]) => k !== a.status).map(([k, [l, c]]) => <button key={k} className="btn sm" style={{ color: c }} onClick={() => status(k)}>{l}</button>)}</div>
        {tel
          ? <a className="btn" href={wa(tel, msg)} target="_blank" rel="noreferrer"><MessageCircle size={15} />Mandar lembrete no WhatsApp</a>
          : <small className="muted">Sem telefone no cadastro: não dá para mandar lembrete.</small>}
      </div>
    </Modal>
  );
}

function Profissionais({ tenant, d, load, onClose }) {
  const vazio = { nome: '', especialidade: '', unidade_id: d.units[0]?.id || '', dias: [1, 2, 3, 4, 5], inicio: '07:30', fim: '11:30', duracao: 20, ativo: true };
  const [f, setF] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    const row = { nome: f.nome, especialidade: f.especialidade, unidade_id: f.unidade_id || null, unidade: d.units.find((u) => u.id === f.unidade_id)?.nome || f.unidade || '', dias: f.dias.map(Number), inicio: f.inicio, fim: f.fim, duracao: Number(f.duracao), ativo: f.ativo };
    if (f.id) await api.updateRow(T.pros, f.id, row); else await api.addRow(T.pros, { ...row, tenant_id: tenant.id });
    await load(); setF(null);
  }
  return (
    <Modal title="Profissionais e horários" onClose={onClose}>
      {!f && <div style={{ display: 'grid', gap: 8 }}>
        {d.pros.map((p) => (
          <div key={p.id} className="sa-row"><div className="grow"><b>{p.nome}{p.ativo === false && ' (inativo)'}</b><small>{p.especialidade} · {nomeUnidade(d, p)} · {(p.dias || []).map((x) => DIAS[x]).join(', ')} · {p.inicio}–{p.fim} · {p.duracao} min ({slots(p).length} vagas)</small></div>
            <button className="btn ghost sm" onClick={() => setF({ ...p, dias: (p.dias || []).map(Number) })}><Pencil size={14} /></button></div>))}
        <button className="btn primary sm" style={{ justifySelf: 'start' }} onClick={() => setF(vazio)}><Plus size={14} />Novo profissional</button>
      </div>}
      {f && <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <label className="f">Nome<input className="input" required autoFocus value={f.nome} onChange={set('nome')} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="f">Especialidade<input className="input" required list="sa-esp" value={f.especialidade} onChange={set('especialidade')} /></label>
          <label className="f">Unidade<select className="input" required value={f.unidade_id || ''} onChange={set('unidade_id')}><option value="" disabled>Escolha…</option>{d.units.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
        </div>
        <datalist id="sa-esp">{['Clínico geral', 'Pediatria', 'Ginecologia', 'Enfermagem / pré-natal', 'Odontologia', 'Psicologia', 'Fisioterapia', 'Nutrição'].map((x) => <option key={x} value={x} />)}</datalist>
        {!d.units.length && <small className="sa-alerta"><AlertTriangle size={13} />Cadastre antes as unidades de saúde (aba Unidades).</small>}
        <div className="f" style={{ fontSize: 13, color: 'var(--muted)', display: 'grid', gap: 6 }}>Dias de atendimento
          <div className="sa-horas">{DIAS.map((l, i) => <button type="button" key={l} className={`tagchk ${f.dias.includes(i) ? 'on' : ''}`} onClick={() => setF({ ...f, dias: f.dias.includes(i) ? f.dias.filter((x) => x !== i) : [...f.dias, i].sort() })}>{l}</button>)}</div></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <label className="f">Início<input className="input" type="time" value={f.inicio} onChange={set('inicio')} /></label>
          <label className="f">Fim<input className="input" type="time" value={f.fim} onChange={set('fim')} /></label>
          <label className="f">Minutos por consulta<input className="input" type="number" min="5" step="5" value={f.duracao} onChange={set('duracao')} /></label>
        </div>
        <small className="muted">Isso dá {slots({ ...f, duracao: Number(f.duracao) || 20 }).length} vagas por dia.</small>
        {f.id && <label className="chk"><input type="checkbox" checked={f.ativo !== false} onChange={() => setF({ ...f, ativo: f.ativo === false })} />Atendendo (desmarque se saiu ou está de férias)</label>}
        <div style={{ display: 'flex', gap: 8 }}><button className="btn primary">Salvar</button><button type="button" className="btn ghost" onClick={() => setF(null)}>Voltar</button></div>
      </form>}
    </Modal>
  );
}

/* ---------------- Farmácia ---------------- */
function Farmacia({ tenant, user, notify, d, load, timeline }) {
  const [q, setQ] = useState(''); const [entrada, setEntrada] = useState(null); const [dispensar, setDispensar] = useState(null);
  const meds = d.meds.filter((m) => !q || norm(m.nome).includes(norm(q))).sort((a, b) => a.nome.localeCompare(b.nome));
  const recentes = d.moves.filter((m) => m.tipo === 'saida').sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12);
  const med = (id) => d.meds.find((m) => m.id === id);
  return (
    <>
      <div className="sa-bar glass">
        <div className="cid-search" style={{ flex: 1, maxWidth: 360 }}><Search size={14} /><input placeholder="Buscar remédio" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <span className="grow" />
        <button className="btn sm" onClick={() => setEntrada({})}><PackagePlus size={14} />Entrada no estoque</button>
        <button className="btn primary sm" onClick={() => setDispensar({})}><HandHelping size={14} />Entregar remédio</button>
      </div>
      <div className="sa-two">
        <div className="glass card" style={{ overflowX: 'auto' }}>
          <h3 className="sa-h"><Pill size={16} />Estoque</h3>
          <table className="sa-tab">
            <thead><tr><th>Remédio</th><th>Estoque</th><th>Mínimo</th><th>Validade</th><th /></tr></thead>
            <tbody>{meds.map((m) => {
              const dv = diasAte(m.validade); const baixo = Number(m.estoque) <= Number(m.minimo);
              return (
                <tr key={m.id}>
                  <td><b>{m.nome}</b><small>{m.apresentacao}{m.lote ? ` · lote ${m.lote}` : ''}</small></td>
                  <td className={baixo ? 'sa-bad' : ''}>{Number(m.estoque).toLocaleString('pt-BR')}</td>
                  <td className="muted">{m.minimo}</td>
                  <td className={dv != null && dv <= 60 ? (dv < 0 ? 'sa-bad' : 'sa-warn') : ''}>{fd(m.validade)}{dv != null && dv <= 60 && <small>{dv < 0 ? 'vencido' : `em ${dv} dias`}</small>}</td>
                  <td>{baixo && <span className="sa-st" style={{ '--c': '#dc2626' }}>Repor</span>}</td>
                </tr>);
            })}</tbody>
          </table>
          {!meds.length && <p className="muted">Nenhum remédio cadastrado. Use “Entrada no estoque”.</p>}
        </div>
        <div className="glass card">
          <h3 className="sa-h"><HandHelping size={16} />Últimas entregas</h3>
          <div className="sa-list">
            {recentes.map((m) => <div key={m.id} className="sa-row"><div className="grow"><b>{m.paciente}</b><small>{m.qtd} × {med(m.med_id)?.nome || 'remédio'} · {fd(m.created_at)}{m.receita ? ` · ${m.receita}` : ''}</small></div></div>)}
            {!recentes.length && <p className="muted">Nenhuma entrega registrada ainda.</p>}
          </div>
        </div>
      </div>
      {entrada && <Entrada {...{ tenant, user, notify, d, load }} onClose={() => setEntrada(null)} />}
      {dispensar && <Dispensar {...{ tenant, user, notify, d, load, timeline }} onClose={() => setDispensar(null)} />}
    </>
  );
}

function Entrada({ tenant, user, notify, d, load, onClose }) {
  const [f, setF] = useState({ med_id: '', nome: '', apresentacao: 'comprimido', minimo: 100, qtd: '', lote: '', validade: '', origem: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const novo = f.med_id === '__novo' || !d.meds.length;
  async function save(e) {
    e.preventDefault();
    const qtd = Number(f.qtd);
    let m = d.meds.find((x) => x.id === f.med_id);
    if (novo) m = await api.addRow(T.meds, { tenant_id: tenant.id, nome: f.nome, apresentacao: f.apresentacao, minimo: Number(f.minimo), estoque: qtd, lote: f.lote, validade: f.validade || null });
    else await api.updateRow(T.meds, m.id, { estoque: Number(m.estoque) + qtd, ...(f.lote ? { lote: f.lote } : {}), ...(f.validade && (!m.validade || f.validade < m.validade || Number(m.estoque) === 0) ? { validade: f.validade } : {}) });
    await api.addRow(T.moves, { tenant_id: tenant.id, med_id: m.id, tipo: 'entrada', qtd, receita: f.origem, por: user.name });
    await load(); notify(`Entrada de ${qtd} × ${m.nome} registrada.`); onClose();
  }
  return (
    <Modal title="Entrada no estoque" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <label className="f">Remédio<select className="input" required value={novo ? '__novo' : f.med_id} onChange={set('med_id')}><option value="" disabled>Escolha…</option>{d.meds.map((m) => <option key={m.id} value={m.id}>{m.nome} ({m.estoque} em estoque)</option>)}<option value="__novo">+ Remédio novo</option></select></label>
        {novo && <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 10 }}>
          <label className="f">Nome e dosagem<input className="input" required placeholder="Losartana 50 mg" value={f.nome} onChange={set('nome')} /></label>
          <label className="f">Forma<select className="input" value={f.apresentacao} onChange={set('apresentacao')}>{['comprimido', 'cápsula', 'frasco', 'ampola', 'bisnaga', 'unidade'].map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="f">Estoque mínimo<input className="input" type="number" min="0" value={f.minimo} onChange={set('minimo')} /></label>
        </div>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <label className="f">Quantidade<input className="input" type="number" min="1" required value={f.qtd} onChange={set('qtd')} /></label>
          <label className="f">Lote<input className="input" value={f.lote} onChange={set('lote')} /></label>
          <label className="f">Validade<input className="input" type="date" required value={f.validade} onChange={set('validade')} /></label>
        </div>
        <label className="f">Origem (opcional)<input className="input" placeholder="Farmácia de Minas, compra própria, nota fiscal…" value={f.origem} onChange={set('origem')} /></label>
        <button className="btn primary">Registrar entrada</button>
      </form>
    </Modal>
  );
}

function Dispensar({ tenant, user, notify, d, load, timeline, onClose }) {
  const [pac, setPac] = useState(null); const [f, setF] = useState({ med_id: '', qtd: '', receita: '' }); const [err, setErr] = useState('');
  const m = d.meds.find((x) => x.id === f.med_id);
  // Evita entregar o mesmo remédio duas vezes para a mesma pessoa em pouco tempo
  const anterior = pac && m && d.moves.filter((x) => x.tipo === 'saida' && x.citizen_id === pac.id && x.med_id === m.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const recente = anterior && diasAte(anterior.created_at.slice(0, 10)) > -25;
  async function save(e) {
    e.preventDefault(); setErr('');
    if (!pac) return setErr('Escolha o paciente.');
    const qtd = Number(f.qtd);
    if (qtd > Number(m.estoque)) return setErr(`Só há ${m.estoque} em estoque.`);
    await api.updateRow(T.meds, m.id, { estoque: Number(m.estoque) - qtd });
    await api.addRow(T.moves, { tenant_id: tenant.id, med_id: m.id, tipo: 'saida', qtd, citizen_id: pac.id, paciente: pac.nome, receita: f.receita, por: user.name });
    timeline(pac.id, `Retirou ${qtd} × ${m.nome} na farmácia municipal`);
    await load(); notify(`Entregue: ${qtd} × ${m.nome} para ${pac.nome}.`); onClose();
  }
  return (
    <Modal title="Entregar remédio" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <div className="f" style={{ fontSize: 13, color: 'var(--muted)', display: 'grid', gap: 6 }}>Paciente<Paciente {...{ tenant, d, load }} value={pac} onChange={setPac} /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
          <label className="f">Remédio<select className="input" required value={f.med_id} onChange={(e) => setF({ ...f, med_id: e.target.value })}><option value="" disabled>Escolha…</option>{d.meds.map((x) => <option key={x.id} value={x.id} disabled={Number(x.estoque) <= 0}>{x.nome} ({x.estoque})</option>)}</select></label>
          <label className="f">Quantidade<input className="input" type="number" min="1" required value={f.qtd} onChange={(e) => setF({ ...f, qtd: e.target.value })} /></label>
        </div>
        {recente && <small className="sa-alerta"><AlertTriangle size={13} />{pac.nome} já retirou {anterior.qtd} × {m.nome} em {fd(anterior.created_at)}. Confira a receita antes de entregar de novo.</small>}
        <label className="f">Receita (número e quem prescreveu)<input className="input" placeholder="Receita 0231 · Dra. Ana Lúcia" value={f.receita} onChange={(e) => setF({ ...f, receita: e.target.value })} /></label>
        {err && <small style={{ color: 'var(--bad)' }}>{err}</small>}
        <button className="btn primary">Registrar entrega</button>
      </form>
    </Modal>
  );
}

/* ---------------- Informativos ---------------- */
function Informativos({ tenant, notify, d, load }) {
  const [f, setF] = useState(null);
  const lista = useMemo(() => [...d.notices].sort((a, b) => (ativo(b) - ativo(a)) || String(b.inicio).localeCompare(String(a.inicio))), [d.notices]);
  const publico = (p) => (p === 'Todos' ? d.citizens : d.citizens.filter((c) => (c.tags || []).includes(p)));
  const texto = (n) => `*${n.titulo}* (Secretaria de Saúde de ${tenant.name})\n\n${n.texto}${n.local ? `\n\n📍 ${n.local}` : ''}${n.fim ? `\n🗓️ Até ${fd(n.fim)}` : ''}`;
  async function save(e) {
    e.preventDefault();
    const row = { tipo: f.tipo, titulo: f.titulo, texto: f.texto, publico: f.publico, local: f.local, inicio: f.inicio || null, fim: f.fim || null };
    if (f.id) await api.updateRow(T.notices, f.id, row); else await api.addRow(T.notices, { ...row, tenant_id: tenant.id });
    await load(); setF(null); notify('Informativo salvo.');
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="sa-bar glass">
        <span className="muted" style={{ fontSize: 13 }}>Avisos de saúde para a população: campanhas, vacinação, mutirões e horários. Copie o texto ou mande direto no WhatsApp.</span>
        <span className="grow" />
        <button className="btn primary sm" onClick={() => setF({ tipo: 'Campanha', titulo: '', texto: '', publico: 'Todos', local: d.units[0]?.nome || '', inicio: hoje(), fim: addDias(hoje(), 15) })}><Plus size={14} />Novo informativo</button>
      </div>
      <div className="sa-cards">
        {lista.map((n) => {
          const pub = publico(n.publico); const comTel = pub.filter((c) => fone(c.telefone));
          return (
            <div key={n.id} className={`glass card sa-info ${ativo(n) ? '' : 'off'}`}>
              <div className="sa-info-h"><span className="badge">{n.tipo}</span><span className="badge">{ativo(n) ? 'No ar' : (n.inicio > hoje() ? 'Agendado' : 'Encerrado')}</span><span className="grow" /><button className="btn ghost sm" onClick={() => setF(n)}><Pencil size={13} /></button></div>
              <b className="sa-info-t">{n.titulo}</b>
              <p>{n.texto}</p>
              <small className="muted">{n.local && `📍 ${n.local} · `}{fd(n.inicio)} a {fd(n.fim)}</small>
              <div className="sa-pub"><Users size={13} />Público: <b>{n.publico === 'Todos' ? 'toda a população' : n.publico}</b> · {pub.length} no cadastro, {comTel.length} com telefone</div>
              <div className="chips">
                <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(texto(n)); notify('Texto copiado. É só colar no grupo ou na rede social.'); }}><Copy size={14} />Copiar texto</button>
                <a className="btn sm" href={wa('', texto(n))} target="_blank" rel="noreferrer"><MessageCircle size={14} />WhatsApp</a>
              </div>
            </div>);
        })}
        {!lista.length && <div className="glass card cid-empty"><Megaphone size={30} /><b>Nenhum informativo ainda</b><span className="muted">Crie o primeiro aviso de saúde para a população.</span></div>}
      </div>
      {f && <Modal title={f.id ? 'Editar informativo' : 'Novo informativo'} onClose={() => setF(null)}>
        <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="f">Tipo<select className="input" value={f.tipo} onChange={set('tipo')}>{TIPOS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="f">Público<select className="input" value={f.publico} onChange={set('publico')}>{PUBLICOS.map((x) => <option key={x} value={x}>{x === 'Todos' ? 'Toda a população' : x}</option>)}</select></label>
          </div>
          <label className="f">Título<input className="input" required autoFocus value={f.titulo} onChange={set('titulo')} placeholder="Vacinação contra a gripe" /></label>
          <label className="f">Texto<textarea className="input" required rows={4} value={f.texto} onChange={set('texto')} placeholder="Quem pode, onde, quando e o que levar." /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: 10 }}>
            <label className="f">Local<input className="input" list="sa-locais" value={f.local} onChange={set('local')} /></label>
            <datalist id="sa-locais">{d.units.map((u) => <option key={u.id} value={u.nome} />)}</datalist>
            <label className="f">De<input className="input" type="date" value={f.inicio || ''} onChange={set('inicio')} /></label>
            <label className="f">Até<input className="input" type="date" value={f.fim || ''} onChange={set('fim')} /></label>
          </div>
          <button className="btn primary">Salvar informativo</button>
        </form>
      </Modal>}
    </>
  );
}

/* ---------------- Unidades ---------------- */
function Unidades({ tenant, notify, d, load }) {
  const [f, setF] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const h = hoje(); const wd = new Date(h + 'T12:00').getDay();
  async function save(e) {
    e.preventDefault();
    const row = { nome: f.nome, tipo: f.tipo, cnes: f.cnes, endereco: f.endereco, telefone: f.telefone, horario: f.horario, ativo: f.ativo !== false };
    if (f.id) {
      await api.updateRow(T.units, f.id, row);
      // mantém o nome da unidade dos profissionais em dia
      await Promise.all(d.pros.filter((p) => p.unidade_id === f.id && p.unidade !== f.nome).map((p) => api.updateRow(T.pros, p.id, { unidade: f.nome })));
    } else await api.addRow(T.units, { ...row, tenant_id: tenant.id });
    await load(); setF(null); notify('Unidade salva.');
  }
  return (
    <>
      <div className="sa-bar glass">
        <span className="muted" style={{ fontSize: 13 }}>Postos, UBS, centros de fisioterapia, consultórios e farmácia: cada profissional fica ligado a uma unidade.</span>
        <span className="grow" />
        <button className="btn primary sm" onClick={() => setF({ nome: '', tipo: 'UBS', cnes: '', endereco: '', telefone: '', horario: 'Seg a sex, 7h às 16h' })}><Plus size={14} />Nova unidade</button>
      </div>
      <div className="sa-cards">
        {d.units.map((u) => {
          const ps = d.pros.filter((p) => p.unidade_id === u.id);
          const hojeN = d.appts.filter((a) => a.data === h && a.status !== 'cancelado' && ps.some((p) => p.id === a.pro_id)).length;
          return (
            <div key={u.id} className={`glass card sa-info ${u.ativo === false ? 'off' : ''}`}>
              <div className="sa-info-h"><span className="badge">{u.tipo}</span>{u.cnes && <span className="badge">CNES {u.cnes}</span>}{u.ativo === false && <span className="badge">Desativada</span>}<span className="grow" /><button className="btn ghost sm" onClick={() => setF(u)} aria-label="Editar"><Pencil size={13} /></button></div>
              <b className="sa-info-t">{u.nome}</b>
              <div className="cid-meta">
                {u.endereco && <span><MapPin size={13} />{u.endereco}</span>}
                {u.telefone && <span><Phone size={13} />{u.telefone}</span>}
                {u.horario && <span><Clock size={13} />{u.horario}</span>}
              </div>
              <div className="sa-pub"><Stethoscope size={13} /><span>{ps.filter((p) => p.ativo !== false).length} profissionais · {ps.filter((p) => p.ativo !== false && (p.dias || []).map(Number).includes(wd)).length} atendem hoje · {hojeN} consultas hoje</span></div>
              {!!ps.length && <div className="cid-tags">{ps.filter((p) => p.ativo !== false).map((p) => <span key={p.id} className="tagchk">{p.especialidade}</span>)}</div>}
            </div>);
        })}
        {!d.units.length && <div className="glass card cid-empty"><Building2 size={30} /><b>Nenhuma unidade cadastrada</b><span className="muted">Comece pelos postos e UBS da cidade.</span></div>}
      </div>
      {f && <Modal title={f.id ? 'Editar unidade' : 'Nova unidade de saúde'} onClose={() => setF(null)}>
        <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
          <label className="f">Nome<input className="input" required autoFocus value={f.nome} onChange={set('nome')} placeholder="Centro Municipal de Fisioterapia" /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 10 }}>
            <label className="f">Tipo<select className="input" value={f.tipo} onChange={set('tipo')}>{UNIT_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="f">CNES (opcional)<input className="input" inputMode="numeric" value={f.cnes || ''} onChange={set('cnes')} /></label>
          </div>
          <label className="f">Endereço<input className="input" value={f.endereco || ''} onChange={set('endereco')} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 10 }}>
            <label className="f">Telefone<input className="input" value={f.telefone || ''} onChange={set('telefone')} /></label>
            <label className="f">Horário de funcionamento<input className="input" value={f.horario || ''} onChange={set('horario')} /></label>
          </div>
          {f.id && <label className="chk"><input type="checkbox" checked={f.ativo !== false} onChange={() => setF({ ...f, ativo: f.ativo === false })} />Unidade em funcionamento</label>}
          <button className="btn primary">Salvar unidade</button>
        </form>
      </Modal>}
    </>
  );
}
