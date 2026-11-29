// Inteligência da cidade.
// 1) KpisMacro: indicadores macro da Visão geral (o usuário escolhe quais, até 12).
// 2) Inteligencia: página da Central de inteligência, com séries históricas, comparação regional,
//    riscos do clima e sinais que cruzam dados abertos (IBGE, Open-Meteo) com os da prefeitura.
import { useEffect, useMemo, useState } from 'react';
import {
  Users, TrendingUp, TrendingDown, Landmark, IdCard, BadgeCheck, CalendarDays, UserX, Pill, Wind, ScanEye, AlertTriangle,
  CloudRain, Wrench, Sun, Truck, Fuel, GraduationCap, Droplets, Wallet, Ruler, SlidersHorizontal, Check, ChevronRight,
  Trophy, Activity, Thermometer, Building2,
} from 'lucide-react';
import { api } from '../lib/api';
import { Financas, Contratos, Fornecedores, Empresas } from './IntelFontes';
import { Modal, brl } from '../ui';
import {
  fmtNum, varPct, cagr, qualidadeAr, aqiTxt, uvTxt, clima, ibgeIndicadores, ibgeRegiao, ultimo, tempo,
} from '../lib/cityData';

const hoje = () => new Date().toLocaleDateString('sv-SE');
const addDias = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const pct = (v, casas = 1) => (v == null || isNaN(v) ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, casas)}%`);
const MAX_KPIS = 12;
const PADRAO = ['pop', 'pib', 'cadastro', 'servidores', 'consultas', 'frota'];

/* ---------- dados ---------- */
// Carrega tudo o que a inteligência cruza. Cada fonte falha sozinha sem derrubar as outras.
export function useCidade(tenant) {
  const [x, setX] = useState({ carregando: true });
  useEffect(() => {
    const saude = tenant.modules?.includes('saude'); const frotas = tenant.modules?.includes('frotas');
    const ok = (p, v = []) => p.catch(() => v);
    Promise.all([
      ok(api.citizens(tenant.id)), ok(api.employees(tenant.id)),
      saude ? ok(api.rows('health_appts', tenant.id)) : [], saude ? ok(api.rows('health_meds', tenant.id)) : [],
      saude ? ok(api.rows('health_units', tenant.id)) : [], saude ? ok(api.rows('health_pros', tenant.id)) : [],
      frotas ? ok(api.vehicles(tenant.id)) : [], frotas ? ok(api.orders(tenant.id)) : [], frotas ? ok(api.fuel(tenant.id)) : [],
      tenant.ibge ? ok(ibgeIndicadores(tenant.ibge), null) : null,
      tenant.lat ? ok(clima(tenant.lat, tenant.lng), null) : null,
      tenant.lat ? ok(qualidadeAr(tenant.lat, tenant.lng).then((r) => r.current), null) : null,
    ]).then(([citizens, employees, appts, meds, units, pros, vehicles, orders, fuel, ind, wx, ar]) =>
      setX({ citizens, employees, appts, meds, units, pros, vehicles, orders, fuel, ind, wx, ar, saude, frotas }));
  }, [tenant.id, tenant.ibge, tenant.lat, tenant.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return x;
}

// Números derivados, usados pelos KPIs, pela página e pelos sinais
function derivar(x) {
  const h = hoje();
  const I = (id) => x.ind?.find((i) => i.id === id);
  const pop = I(29171); const censo = I(96385); const pib = I(47001);
  const popAnos = Object.keys(pop?.serie || {}).sort();
  const pibAnos = Object.keys(pib?.serie || {}).sort();
  const ativos = (x.employees || []).filter((e) => e.ativo !== false).length;
  const appts = x.appts || [];
  const ult = appts.filter((a) => a.data < h && a.data >= addDias(h, -30) && ['atendido', 'faltou'].includes(a.status));
  const mes = new Date(); const gastoMes = (x.fuel || []).filter((f) => { const t = new Date(f.date); return t.getMonth() === mes.getMonth() && t.getFullYear() === mes.getFullYear(); }).reduce((s, f) => s + Number(f.value || 0), 0);
  return {
    h, I, pop, censo, pib, ativos,
    popAnt: popAnos.length > 1 ? pop.serie[popAnos[popAnos.length - 2]] : null,
    pibAnt: pibAnos.length > 1 ? pib.serie[pibAnos[pibAnos.length - 2]] : null,
    c10: censo?.serie?.['2010'], c22: censo?.serie?.['2022'],
    semana: appts.filter((a) => a.data >= h && a.data <= addDias(h, 6) && a.status !== 'cancelado').length,
    hojeN: appts.filter((a) => a.data === h && a.status !== 'cancelado').length,
    ult, faltas: ult.length ? (100 * ult.filter((a) => a.status === 'faltou').length) / ult.length : null,
    repor: (x.meds || []).filter((m) => Number(m.estoque) <= Number(m.minimo)).length,
    vencendo: (x.meds || []).filter((m) => m.validade && m.validade <= addDias(h, 60)).length,
    abertas: (x.orders || []).filter((o) => !o.closed), gastoMes,
    uv: x.wx?.daily?.uv_index_max?.[0],
  };
}

export function sinaisDe(x, k = derivar(x)) {
  const s = [];
  const chuva1 = x.wx?.daily?.precipitation_probability_max?.[1]; const mm1 = x.wx?.daily?.precipitation_sum?.[1];
  if (chuva1 >= 70) s.push([CloudRain, `Chuva provável amanhã (${chuva1}%${mm1 ? `, ~${fmtNum(mm1)} mm` : ''}): avisar Obras e conferir estradas rurais.`, 'warn']);
  const mm5 = (x.wx?.daily?.precipitation_sum || []).reduce((a, b) => a + (b || 0), 0);
  if (mm5 >= 60) s.push([CloudRain, `~${fmtNum(mm5)} mm de chuva previstos em 5 dias: risco de alagamento e de estradas de terra intransitáveis.`, 'bad']);
  if (k.uv >= 8) s.push([Sun, `UV ${uvTxt(k.uv).toLowerCase()} hoje (${fmtNum(k.uv)}): reforçar proteção em atividades ao ar livre.`, 'warn']);
  if (x.ar?.us_aqi > 100) s.push([Wind, `Qualidade do ar ${aqiTxt(x.ar.us_aqi).toLowerCase()} (AQI ${x.ar.us_aqi}).`, 'warn']);
  if (k.repor) s.push([Pill, `${k.repor} remédio(s) abaixo do estoque mínimo na farmácia municipal.`, 'bad', 'saude']);
  if (k.vencendo) s.push([Pill, `${k.vencendo} remédio(s) vencem em até 60 dias: priorizar a entrega.`, 'warn', 'saude']);
  if (k.faltas != null && k.faltas >= 20) s.push([UserX, `${fmtNum(k.faltas, 0)}% de faltas nas consultas do último mês: vale mandar lembretes.`, 'warn', 'saude']);
  const cnh = (x.employees || []).filter((e) => e.cnh_validade && e.cnh_validade <= addDias(k.h, 30)).length;
  if (cnh) s.push([IdCard, `${cnh} servidor(es) com CNH vencida ou vencendo em 30 dias.`, 'warn', 'func']);
  const altas = k.abertas.filter((o) => o.priority === 'alta').length;
  if (altas) s.push([Wrench, `${altas} ocorrência(s) de frota com prioridade alta em aberto.`, 'bad', 'frotas']);
  return s;
}

/* ---------- componentes visuais ---------- */
function Linha({ serie, cor = '#2563eb', marcas = {}, alto = 46, eixos = false }) {
  const anos = Object.keys(serie || {}).sort();
  if (anos.length < 2) return null;
  const vs = anos.map((a) => serie[a]); const lo = Math.min(...vs); const hi = Math.max(...vs); const W = 600; const H = alto;
  const pad = eixos ? 18 : 6;
  const x = (i) => 6 + (i * (W - 12)) / (anos.length - 1); const y = (v) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad - 8);
  const d = anos.map((a, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(serie[a]).toFixed(1)}`).join(' ');
  return (
    <div className="in-linewrap">
      <svg className="in-line" style={{ height: H }} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Série de ${anos[0]} a ${anos[anos.length - 1]}`}>
        <path d={`${d} L${x(anos.length - 1)},${H - pad + 6} L${x(0)},${H - pad + 6} Z`} fill={cor} opacity=".08" />
        <path d={d} fill="none" stroke={cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {anos.map((a, i) => (marcas[a] || i === anos.length - 1) && (
        <span key={a} className={`in-dot ${marcas[a] ? 'mk' : ''}`} style={{ left: `${(x(i) / W) * 100}%`, top: y(serie[a]), '--c': cor }} title={`${marcas[a] || a}: ${fmtNum(serie[a])}`} />))}
      {eixos && <div className="in-axis"><span>{anos[0]}</span><span>{anos[anos.length - 1]}</span></div>}
    </div>
  );
}

const Delta = ({ v, inverso = false, sufixo = '' }) => {
  if (v == null || isNaN(v)) return null;
  const bom = inverso ? v < 0 : v > 0; const Ic = v >= 0 ? TrendingUp : TrendingDown;
  return <span className={`in-delta ${Math.abs(v) < 0.05 ? '' : bom ? 'up' : 'down'}`}><Ic size={12} />{pct(v)}{sufixo}</span>;
};

function Card({ icon, label, value, delta, sub, children, tone, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`glass in-card ${tone || ''}`} onClick={onClick}>
      <div className="in-l">{icon}{label}</div>
      <div className="in-v">{value}{delta}</div>
      {sub && <div className="in-s">{sub}</div>}
      {children}
    </Tag>
  );
}

/* ---------- catálogo de KPIs macro ---------- */
function catalogo(x, k, onOpen) {
  const cad = (x.citizens || []).length;
  const ind = (id) => k.I(id);
  const v = (id) => ind(id)?.valor;
  const area = v(29167);
  const L = [
    ['pop', 'População', 'Cidade', () => k.pop?.valor && <Card icon={<Users size={14} />} label={`População · IBGE ${k.pop.ano}`} value={fmtNum(k.pop.valor)} delta={<Delta v={varPct(k.popAnt, k.pop.valor)} sufixo=" no ano" />} sub={k.c10 && `${pct(varPct(k.c10, k.pop.valor), 0)} desde o Censo 2010`}><Linha serie={{ ...k.pop.serie, ...(k.censo?.serie || {}) }} /></Card>],
    ['pib', 'PIB per capita', 'Cidade', () => k.pib?.valor && <Card icon={<Landmark size={14} />} label={`PIB per capita · ${k.pib.ano}`} value={`R$ ${fmtNum(k.pib.valor)}`} delta={<Delta v={varPct(k.pibAnt, k.pib.valor)} sufixo=" no ano" />} sub={k.pib.serie['2010'] && `${pct(varPct(k.pib.serie['2010'], k.pib.valor), 0)} desde 2010`}><Linha serie={k.pib.serie} cor="#0d9488" /></Card>],
    ['salario', 'Salário médio formal', 'Cidade', () => v(29765) && <Card icon={<Wallet size={14} />} label={`Salário médio formal · ${ind(29765).ano}`} value={<>{fmtNum(v(29765), 1)}<small className="in-unit"> salários mínimos</small></>} />],
    ['escola', 'Escolarização 6–14 anos', 'Cidade', () => v(60045) && <Card icon={<GraduationCap size={14} />} label={`Escolarização 6–14 anos · ${ind(60045).ano}`} value={`${fmtNum(v(60045), 1)}%`} />],
    ['esgoto', 'Esgoto adequado', 'Cidade', () => v(60030) && <Card icon={<Droplets size={14} />} label={`Esgoto adequado · ${ind(60030).ano}`} value={`${fmtNum(v(60030), 1)}%`} />],
    ['densidade', 'Densidade demográfica', 'Cidade', () => area && k.pop?.valor && <Card icon={<Ruler size={14} />} label="Densidade demográfica" value={<>{fmtNum(k.pop.valor / area, 1)}<small className="in-unit"> hab/km²</small></>} sub={`${fmtNum(area, 1)} km² de área`} />],
    ['cadastro', 'Moradores no Cidadão 360º', 'Prefeitura', () => <Card icon={<IdCard size={14} />} label="Moradores cadastrados" value={fmtNum(cad)} sub={k.pop?.valor ? `${fmtNum((100 * cad) / k.pop.valor, 1)}% da população` : 'Cidadão 360º'} onClick={() => onOpen('cidadaos')}>{k.pop?.valor && <div className="in-bar"><i style={{ width: `${Math.min(100, (100 * cad) / k.pop.valor)}%` }} /></div>}</Card>],
    ['servidores', 'Servidores ativos', 'Prefeitura', () => <Card icon={<BadgeCheck size={14} />} label="Servidores ativos" value={fmtNum(k.ativos)} sub={k.pop?.valor && k.ativos ? `${fmtNum((1000 * k.ativos) / k.pop.valor, 1)} por 1.000 habitantes` : 'Quadro de pessoal'} onClick={() => onOpen('func')} />],
    ['consultas', 'Consultas na semana', 'Saúde', () => x.saude && <Card icon={<CalendarDays size={14} />} label="Consultas · próximos 7 dias" value={fmtNum(k.semana)} sub={`${k.hojeN} hoje · UNIsaúde`} onClick={() => onOpen('saude')} />],
    ['faltas', 'Faltas nas consultas', 'Saúde', () => x.saude && <Card icon={<UserX size={14} />} label="Faltas · últimos 30 dias" value={k.faltas == null ? '—' : `${fmtNum(k.faltas, 0)}%`} tone={k.faltas >= 20 ? 'warn' : ''} sub={`${k.ult.length} consultas no período`} onClick={() => onOpen('saude')} />],
    ['farmacia', 'Farmácia: repor', 'Saúde', () => x.saude && <Card icon={<Pill size={14} />} label="Farmácia · repor" value={fmtNum(k.repor)} tone={k.repor ? 'bad' : ''} sub={`${k.vencendo} vencendo em 60 dias`} onClick={() => onOpen('saude')} />],
    ['frota', 'Frota disponível', 'Frota', () => x.frotas && <Card icon={<Truck size={14} />} label="Frota disponível" value={<>{fmtNum((x.vehicles || []).filter((v2) => v2.status === 'disponivel').length)}<small className="in-unit"> de {(x.vehicles || []).length}</small></>} sub={`${(x.vehicles || []).filter((v2) => v2.status === 'em_uso').length} em uso · ${(x.vehicles || []).filter((v2) => v2.status === 'manutencao').length} em manutenção`} onClick={() => onOpen('frotas')} />],
    ['manut', 'Ordens de serviço abertas', 'Frota', () => x.frotas && <Card icon={<Wrench size={14} />} label="Ordens de serviço abertas" value={fmtNum(k.abertas.length)} tone={k.abertas.some((o) => o.priority === 'alta') ? 'warn' : ''} sub={`${k.abertas.filter((o) => o.priority === 'alta').length} com prioridade alta`} onClick={() => onOpen('frotas')} />],
    ['combustivel', 'Combustível no mês', 'Frota', () => x.frotas && <Card icon={<Fuel size={14} />} label="Combustível no mês" value={brl(k.gastoMes)} sub="Todas as secretarias" onClick={() => onOpen('frotas')} />],
    ['ar', 'Ar e UV', 'Ambiente', () => (x.ar || k.uv != null) && <Card icon={<Wind size={14} />} label="Ar e sol agora" value={x.ar?.us_aqi != null ? <>{x.ar.us_aqi}<small className="in-unit"> AQI · {aqiTxt(x.ar.us_aqi).toLowerCase()}</small></> : '—'} sub={k.uv != null ? `UV máx. hoje ${fmtNum(k.uv)} (${uvTxt(k.uv).toLowerCase()})` : null} />],
  ];
  return L.map(([id, nome, grupo, render]) => ({ id, nome, grupo, render }));
}

export function KpisMacro({ tenant, user, onOpen }) {
  const x = useCidade(tenant);
  const k = useMemo(() => derivar(x), [x]);
  const chave = `uc-kpis-${user.id}-${tenant.id}`;
  const [sel, setSel] = useState(() => { try { return JSON.parse(localStorage.getItem(chave)) || PADRAO; } catch { return PADRAO; } });
  const [editar, setEditar] = useState(false);
  const salvar = (v) => { setSel(v); try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* ignore */ } };
  const cat = catalogo(x, k, onOpen);
  const cards = sel.map((id) => cat.find((c) => c.id === id)).filter(Boolean).map((c) => [c.id, c.render()]).filter(([, el]) => el);
  const sinais = x.carregando ? [] : sinaisDe(x, k);
  return (
    <>
      <div className="section-title"><h2>Indicadores da cidade</h2>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn ghost sm" onClick={() => setEditar(true)}><SlidersHorizontal size={14} />Personalizar</button>
          <button className="btn sm" onClick={() => onOpen('intel')}><ScanEye size={14} />Central de inteligência</button>
        </div>
      </div>
      <div className="in-grid">{cards.map(([id, el]) => <div key={id} style={{ display: 'contents' }}>{el}</div>)}</div>
      {!!sinais.length && (
        <button className="glass in-resumo" onClick={() => onOpen('intel')}>
          <AlertTriangle size={16} /><b>{sinais.length} sinal(is) pedem atenção</b><span>{sinais[0][1]}</span><ChevronRight size={16} />
        </button>
      )}
      {editar && (
        <Modal title="Indicadores da página inicial" onClose={() => setEditar(false)}>
          <p className="muted" style={{ margin: '0 0 10px', fontSize: 13 }}>Escolha até {MAX_KPIS} indicadores macro. Os detalhes ficam na Central de inteligência. {sel.length}/{MAX_KPIS} escolhidos.</p>
          {[...new Set(cat.map((c) => c.grupo))].map((g) => (
            <div key={g} className="in-pick">
              <small>{g}</small>
              <div className="cid-tags">{cat.filter((c) => c.grupo === g).map((c) => {
                const on = sel.includes(c.id); const cheio = !on && sel.length >= MAX_KPIS;
                return <button key={c.id} type="button" disabled={cheio} className={`tagchk ${on ? 'on' : ''}`} onClick={() => salvar(on ? sel.filter((s) => s !== c.id) : [...sel, c.id])}>{on && <Check size={12} />}{c.nome}</button>;
              })}</div>
            </div>))}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn ghost sm" onClick={() => salvar(PADRAO)}>Voltar ao padrão</button>
            <span style={{ flex: 1 }} /><button className="btn primary sm" onClick={() => setEditar(false)}>Pronto</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ---------- Página: Central de inteligência ---------- */
const COMPARAR = [
  ['cresc', 'Crescimento da população desde 2010', (m) => { const a = m.ind[96385]?.['2010']; const b = ultimo(m.ind[29171]).valor; return a && b ? varPct(a, b) : null; }, (v) => pct(v)],
  ['pib', 'PIB per capita', (m) => ultimo(m.ind[47001]).valor, (v) => `R$ ${fmtNum(v)}`],
  ['salario', 'Salário médio formal (salários mínimos)', (m) => ultimo(m.ind[29765]).valor, (v) => fmtNum(v, 1)],
  ['escola', 'Escolarização 6–14 anos', (m) => ultimo(m.ind[60045]).valor, (v) => `${fmtNum(v, 1)}%`],
  ['esgoto', 'Esgoto adequado', (m) => ultimo(m.ind[60030]).valor, (v) => `${fmtNum(v, 1)}%`],
  ['repasses', 'Dependência de repasses externos (menor é melhor)', (m) => ultimo(m.ind[60048]).valor, (v) => `${fmtNum(v, 1)}%`, true],
];

function Regional({ tenant }) {
  const [reg, setReg] = useState(null); const [erro, setErro] = useState(false);
  const [crit, setCrit] = useState('cresc'); const [porte, setPorte] = useState(true);
  useEffect(() => { if (tenant.ibge) ibgeRegiao(tenant.ibge).then(setReg).catch(() => setErro(true)); }, [tenant.ibge]);
  if (!tenant.ibge) return null;
  if (erro) return <div className="glass card muted">Não consegui carregar a comparação regional do IBGE agora.</div>;
  if (!reg) return <div className="glass card muted">Carregando os municípios da região…</div>;
  const [, nome, f, fmt, menor] = COMPARAR.find((c) => c[0] === crit);
  const eu = reg.municipios.find((m) => m.id === String(tenant.ibge));
  const popEu = ultimo(eu?.ind[29171]).valor;
  const lista = reg.municipios
    .filter((m) => !porte || m.id === eu?.id || (ultimo(m.ind[29171]).valor || 0) <= Math.max(10000, (popEu || 0) * 3))
    .map((m) => ({ ...m, v: f(m) })).filter((m) => m.v != null)
    .sort((a, b) => (menor ? a.v - b.v : b.v - a.v));
  const pos = lista.findIndex((m) => m.id === eu?.id) + 1;
  const vs = lista.map((m) => m.v).sort((a, b) => a - b); const med = vs.length ? vs[Math.floor(vs.length / 2)] : null;
  const lo = Math.min(0, ...vs); const hi = Math.max(...vs);
  return (
    <div className="glass card">
      <div className="in-h"><Trophy size={16} /><b>Comparação regional</b><span className="muted">Região imediata de {reg.nome} · IBGE</span></div>
      <div className="in-tools">
        <select className="input sm" style={{ width: 'auto' }} value={crit} onChange={(e) => setCrit(e.target.value)}>{COMPARAR.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select>
        <label className="chk" style={{ fontSize: 12.5 }}><input type="checkbox" checked={porte} onChange={() => setPorte(!porte)} />Só cidades de porte parecido</label>
        {pos > 0 && <span className="in-pos">{tenant.name}: <b>{pos}º</b> de {lista.length}{med != null && <> · mediana {fmt(med)}</>}</span>}
      </div>
      <div className="in-rank">
        {lista.map((m, i) => (
          <div key={m.id} className={`in-rk ${m.id === eu?.id ? 'eu' : ''}`}>
            <span className="n">{i + 1}</span><span className="nome">{m.nome}</span>
            <span className="barra"><i style={{ left: `${((Math.min(0, m.v) - lo) / (hi - lo || 1)) * 100}%`, width: `${(Math.abs(m.v) / (hi - lo || 1)) * 100}%` }} /></span>
            <span className="val">{fmt(m.v)}</span>
          </div>))}
      </div>
      <small className="muted">{nome}. Fonte: IBGE Cidades (último ano disponível de cada indicador).</small>
    </div>
  );
}

function SaudeTendencia({ x }) {
  const h = hoje();
  const semanas = [...Array(8)].map((_, i) => { const fim = addDias(h, -7 * (7 - i)); const ini = addDias(fim, -6); return { ini, fim }; });
  const dados = semanas.map((s) => { const a = (x.appts || []).filter((y) => y.data >= s.ini && y.data <= s.fim); return { ...s, at: a.filter((y) => y.status === 'atendido').length, fa: a.filter((y) => y.status === 'faltou').length }; });
  const max = Math.max(1, ...dados.map((d) => d.at + d.fa));
  const porUnid = (x.units || []).map((u) => { const ps = (x.pros || []).filter((p) => p.unidade_id === u.id).map((p) => p.id); return [u, (x.appts || []).filter((a) => ps.includes(a.pro_id) && a.data >= addDias(h, -30) && a.data <= h && a.status !== 'cancelado').length]; }).filter(([, n]) => n);
  return (
    <div className="glass card">
      <div className="in-h"><Activity size={16} /><b>Saúde · últimas 8 semanas</b><span className="muted">atendidos e faltas</span></div>
      <div className="in-bars">
        {dados.map((d) => (
          <div key={d.ini} title={`${d.at} atendidos · ${d.fa} faltas`}>
            <span className="bcol"><i className="fa" style={{ height: `${(d.fa / max) * 100}%` }} /><i style={{ height: `${(d.at / max) * 100}%` }} /></span>
            <small>{new Date(d.ini + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</small>
          </div>))}
      </div>
      <div className="in-leg"><span><i />Atendidos</span><span><i className="fa" />Faltas</span></div>
      {!!porUnid.length && <div className="in-unid">{porUnid.map(([u, n]) => <span key={u.id}><Building2 size={12} />{u.nome}: <b>{n}</b> consultas em 30 dias</span>)}</div>}
    </div>
  );
}

const ABAS = [['visao', 'Visão geral'], ['financas', 'Finanças'], ['contratos', 'Contratos e preços'], ['fornecedores', 'Fornecedores'], ['empresas', 'Empresas da cidade']];
export default function Inteligencia({ tenant, onOpen, notify }) {
  const [aba, setAba] = useState('visao');
  return (
    <>
      <div className="section-title" style={{ marginTop: 0 }}>
        <h2><ScanEye size={18} style={{ verticalAlign: -3, color: '#2563eb' }} /> Central de inteligência · {tenant.name}</h2>
        <div className="tabs glass" style={{ padding: 5, margin: 0 }}>
          {ABAS.map(([k, l]) => <button key={k} className={`btn sm ${aba === k ? 'primary' : 'ghost'}`} onClick={() => setAba(k)}>{l}</button>)}
        </div>
      </div>
      {aba === 'visao' && <Visao tenant={tenant} onOpen={onOpen} />}
      {aba === 'financas' && <Financas tenant={tenant} />}
      {aba === 'contratos' && <Contratos tenant={tenant} />}
      {aba === 'fornecedores' && <Fornecedores tenant={tenant} notify={notify} />}
      {aba === 'empresas' && <Empresas tenant={tenant} notify={notify} />}
    </>
  );
}

function Visao({ tenant, onOpen }) {
  const x = useCidade(tenant);
  const k = useMemo(() => derivar(x), [x]);
  const sinais = x.carregando ? [] : sinaisDe(x, k);
  const wx = x.wx;
  const pibS = k.pib?.serie || {}; const pibAnos = Object.keys(pibS).sort();
  const yoy = pibAnos.slice(1).map((a, i) => [a, varPct(pibS[pibAnos[i]], pibS[a])]);
  const maxY = Math.max(1, ...yoy.map(([, v]) => Math.abs(v || 0)));
  return (
    <>
      <div className="in-top">
        <div className="glass card in-sinais">
          <div className="in-h"><AlertTriangle size={16} /><b>Sinais e riscos</b><span className="muted">cruzamentos que pedem ação</span></div>
          {sinais.map(([Ic, t, tone, mod], i) => (
            <button key={i} className={`in-sinal ${tone}`} onClick={() => mod && onOpen(mod)} disabled={!mod}><Ic size={15} /><span>{t}</span>{mod && <small>abrir →</small>}</button>))}
          {!x.carregando && !sinais.length && <p className="muted" style={{ margin: 0 }}>Nada fora do normal agora.</p>}
          {x.carregando && <p className="muted" style={{ margin: 0 }}>Cruzando os dados…</p>}
        </div>
        <div className="glass card">
          <div className="in-h"><Thermometer size={16} /><b>Clima · próximos 5 dias</b><span className="muted">risco para obras, estradas e eventos</span></div>
          {wx?.daily && <div className="in-dias">{wx.daily.time.map((d, i) => {
            const mm = wx.daily.precipitation_sum[i] || 0; const p = wx.daily.precipitation_probability_max[i];
            return (
              <div key={d} className={mm >= 20 || p >= 80 ? 'risco' : ''}>
                <small>{i === 0 ? 'Hoje' : new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' })}</small>
                <span className="ico">{tempo(wx.daily.weather_code[i]).ico}</span>
                <b>{Math.round(wx.daily.temperature_2m_max[i])}°<span className="muted"> {Math.round(wx.daily.temperature_2m_min[i])}°</span></b>
                <small>{p}% · {fmtNum(mm, mm < 10 ? 1 : 0)} mm</small>
                {wx.daily.uv_index_max && <small>UV {fmtNum(wx.daily.uv_index_max[i])}</small>}
              </div>);
          })}</div>}
          {!wx?.daily && <p className="muted">{x.carregando ? 'Carregando previsão…' : 'Previsão indisponível no momento.'}</p>}
          {x.ar && <div className="in-s" style={{ marginTop: 8 }}><Wind size={12} style={{ verticalAlign: -2 }} /> Ar agora: AQI {x.ar.us_aqi} ({aqiTxt(x.ar.us_aqi).toLowerCase()}){x.ar.pm2_5 != null && ` · PM2,5 ${fmtNum(x.ar.pm2_5, 1)} µg/m³`}</div>}
        </div>
      </div>

      <div className="in-two">
        <div className="glass card">
          <div className="in-h"><Users size={16} /><b>População</b><span className="muted">estimativas e censos do IBGE</span></div>
          {k.pop?.valor ? <>
            <div className="in-big">{fmtNum(k.pop.valor)} <small>habitantes em {k.pop.ano}</small> <Delta v={varPct(k.popAnt, k.pop.valor)} sufixo=" no ano" /></div>
            <Linha serie={{ ...k.pop.serie, ...(k.censo?.serie || {}) }} marcas={{ 2010: 'Censo 2010', 2022: 'Censo 2022' }} alto={120} eixos />
            <div className="in-facts">
              {k.c10 && <span>Censo 2010: <b>{fmtNum(k.c10)}</b></span>}
              {k.c22 && <span>Censo 2022: <b>{fmtNum(k.c22)}</b> ({pct(varPct(k.c10, k.c22))})</span>}
              {k.c10 && <span>Desde 2010: <b>{pct(varPct(k.c10, k.pop.valor))}</b> · ≈ <b>{pct(cagr(k.c10, k.pop.valor, Number(k.pop.ano) - 2010), 2)}</b> ao ano</span>}
            </div>
          </> : <p className="muted">{x.carregando ? 'Carregando…' : 'Sem dados do IBGE para esta cidade.'}</p>}
        </div>
        <div className="glass card">
          <div className="in-h"><Landmark size={16} /><b>Economia · PIB per capita</b><span className="muted">variação de cada ano</span></div>
          {k.pib?.valor ? <>
            <div className="in-big">R$ {fmtNum(k.pib.valor)} <small>em {k.pib.ano}</small> <Delta v={varPct(k.pibAnt, k.pib.valor)} sufixo=" no ano" /></div>
            <div className="in-yoy">{yoy.map(([a, v]) => (
              <div key={a} title={`${a}: ${pct(v)}`}><span className="bcol">{v >= 0 ? <i className="up" style={{ height: `${(v / maxY) * 50}%` }} /> : <i className="down" style={{ height: `${(-v / maxY) * 50}%` }} />}</span><small>{a.slice(2)}</small></div>))}</div>
            <div className="in-facts">
              {pibS['2010'] && <span>2010: <b>R$ {fmtNum(pibS['2010'])}</b></span>}
              {pibS['2010'] && <span>Crescimento: <b>{pct(varPct(pibS['2010'], k.pib.valor), 0)}</b> (valores correntes, sem descontar a inflação)</span>}
            </div>
          </> : <p className="muted">{x.carregando ? 'Carregando…' : 'Sem dados do IBGE.'}</p>}
        </div>
      </div>

      <Regional tenant={tenant} />

      <div className="in-two" style={{ marginTop: 14 }}>
        {x.saude && <SaudeTendencia x={x} />}
        <div className="glass card">
          <div className="in-h"><IdCard size={16} /><b>Cobertura da prefeitura</b><span className="muted">quanto da cidade o sistema já enxerga</span></div>
          {[['Moradores no Cidadão 360º', (x.citizens || []).length, k.pop?.valor, 'cidadaos'],
            ['Idosos cadastrados', (x.citizens || []).filter((c) => (c.tags || []).includes('Idoso')).length, null, 'cidadaos'],
            ['Servidores ativos', k.ativos, null, 'func']].map(([l, n, tot, mod]) => (
            <button key={l} className="in-cov" onClick={() => onOpen(mod)}>
              <span>{l}</span><b>{fmtNum(n)}</b>{tot ? <small>{fmtNum((100 * n) / tot, 1)}% da população</small> : <small />}
              {tot && <span className="in-bar"><i style={{ width: `${Math.min(100, (100 * n) / tot)}%` }} /></span>}
            </button>))}
          {k.pop?.valor && k.ativos > 0 && <div className="in-s" style={{ marginTop: 8 }}>{fmtNum((1000 * k.ativos) / k.pop.valor, 1)} servidores por 1.000 habitantes.</div>}
        </div>
      </div>
    </>
  );
}
