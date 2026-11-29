// Central de inteligência: cruza dados abertos (IBGE, clima, ar) com os dados da prefeitura
// (Cidadão 360º, funcionários, UNIsaúde, UNIfrotas) e mostra tendências e sinais do dia.
import { useEffect, useState } from 'react';
import {
  Users, TrendingUp, TrendingDown, Landmark, IdCard, BadgeCheck, CalendarDays, UserX, Pill, Wind, Radar,
  AlertTriangle, CloudRain, Wrench, HeartPulse, Sun,
} from 'lucide-react';
import { api } from '../lib/api';
import { fmtNum, varPct, cagr, qualidadeAr, aqiTxt, uvTxt } from '../lib/cityData';

const hoje = () => new Date().toLocaleDateString('sv-SE');
const addDias = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const pct = (v, casas = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, casas)}%`);

// Linha simples em SVG (sem biblioteca) para séries anuais
function Linha({ serie, cor = '#2563eb', marcas = {} }) {
  const anos = Object.keys(serie).sort();
  if (anos.length < 2) return null;
  const vs = anos.map((a) => serie[a]); const lo = Math.min(...vs); const hi = Math.max(...vs); const W = 220; const H = 46;
  const x = (i) => 4 + (i * (W - 8)) / (anos.length - 1); const y = (v) => H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 14);
  const d = anos.map((a, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(serie[a]).toFixed(1)}`).join(' ');
  return (
    <svg className="in-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Série de ${anos[0]} a ${anos[anos.length - 1]}`}>
      <path d={`${d} L${x(anos.length - 1)},${H} L${x(0)},${H} Z`} fill={cor} opacity=".08" />
      <path d={d} fill="none" stroke={cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {anos.map((a, i) => marcas[a] && <circle key={a} cx={x(i)} cy={y(serie[a])} r="3" fill={cor}><title>{marcas[a]}: {fmtNum(serie[a])}</title></circle>)}
      <circle cx={x(anos.length - 1)} cy={y(vs[vs.length - 1])} r="3.5" fill={cor} />
    </svg>
  );
}

const Delta = ({ v, inverso = false, sufixo = '' }) => {
  if (v == null || isNaN(v)) return null;
  const bom = inverso ? v < 0 : v > 0;
  const I = v >= 0 ? TrendingUp : TrendingDown;
  return <span className={`in-delta ${Math.abs(v) < 0.05 ? '' : bom ? 'up' : 'down'}`}><I size={12} />{pct(v)}{sufixo}</span>;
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

export default function Intel({ tenant, ind, wx, frota, onOpen }) {
  const [x, setX] = useState({});
  const [ar, setAr] = useState(null);
  const temSaude = tenant.modules?.includes('saude');
  useEffect(() => {
    Promise.all([
      api.citizens(tenant.id).catch(() => []), api.employees(tenant.id).catch(() => []),
      temSaude ? api.rows('health_appts', tenant.id).catch(() => []) : [], temSaude ? api.rows('health_meds', tenant.id).catch(() => []) : [],
    ]).then(([citizens, employees, appts, meds]) => setX({ citizens, employees, appts, meds }));
    if (tenant.lat) qualidadeAr(tenant.lat, tenant.lng).then((r) => setAr(r.current)).catch(() => {});
  }, [tenant.id, tenant.lat, tenant.lng, temSaude]);

  const I = (id) => ind?.find((i) => i.id === id);
  const pop = I(29171); const censo = I(96385); const pib = I(47001);
  const popS = pop?.serie || {}; const anosP = Object.keys(popS).sort();
  const popAnt = anosP.length > 1 ? popS[anosP[anosP.length - 2]] : null;
  const c10 = censo?.serie?.['2010']; const c22 = censo?.serie?.['2022'];
  // série completa de população: censos + estimativas
  const popTudo = { ...popS, ...(censo?.serie || {}) };
  const pibS = pib?.serie || {}; const anosB = Object.keys(pibS).sort();
  const pibAnt = anosB.length > 1 ? pibS[anosB[anosB.length - 2]] : null;

  const h = hoje();
  const ativos = (x.employees || []).filter((e) => e.ativo !== false).length;
  const appts = x.appts || [];
  const semana = appts.filter((a) => a.data >= h && a.data <= addDias(h, 6) && a.status !== 'cancelado').length;
  const ult = appts.filter((a) => a.data < h && a.data >= addDias(h, -30) && ['atendido', 'faltou'].includes(a.status));
  const faltas = ult.length ? (100 * ult.filter((a) => a.status === 'faltou').length) / ult.length : null;
  const repor = (x.meds || []).filter((m) => Number(m.estoque) <= Number(m.minimo)).length;
  const vencendo = (x.meds || []).filter((m) => m.validade && m.validade <= addDias(h, 60)).length;
  const uv = wx?.daily?.uv_index_max?.[0];

  // Sinais do dia: cruzamentos que pedem ação
  const sinais = [];
  const chuva1 = wx?.daily?.precipitation_probability_max?.[1]; const mm1 = wx?.daily?.precipitation_sum?.[1];
  if (chuva1 >= 70) sinais.push([CloudRain, `Chuva provável amanhã (${chuva1}%${mm1 ? `, ~${fmtNum(mm1)} mm` : ''}): avisar Obras e conferir estradas rurais.`, 'warn']);
  if (uv >= 8) sinais.push([Sun, `UV ${uvTxt(uv).toLowerCase()} hoje (${fmtNum(uv)}): reforçar proteção em atividades ao ar livre e escolas.`, 'warn']);
  if (repor) sinais.push([Pill, `${repor} remédio(s) abaixo do estoque mínimo na farmácia municipal.`, 'bad', 'saude']);
  if (vencendo) sinais.push([Pill, `${vencendo} remédio(s) vencem em até 60 dias: priorizar a entrega.`, 'warn', 'saude']);
  if (faltas != null && faltas >= 20) sinais.push([UserX, `${fmtNum(faltas, 0)}% de faltas nas consultas do último mês: vale mandar lembretes.`, 'warn', 'saude']);
  const cnh = (x.employees || []).filter((e) => e.cnh_validade && e.cnh_validade <= addDias(h, 30)).length;
  if (cnh) sinais.push([IdCard, `${cnh} servidor(es) com CNH vencida ou vencendo em 30 dias.`, 'warn']);
  const altas = (frota?.orders || []).filter((o) => !o.closed && o.priority === 'alta').length;
  if (altas) sinais.push([Wrench, `${altas} ocorrência(s) de frota com prioridade alta em aberto.`, 'bad', 'frotas']);
  if (ar?.us_aqi > 100) sinais.push([Wind, `Qualidade do ar ${aqiTxt(ar.us_aqi).toLowerCase()} (AQI ${ar.us_aqi}).`, 'warn']);

  return (
    <>
      <div className="section-title"><h2><Radar size={17} style={{ verticalAlign: -3, color: '#2563eb' }} /> Central de inteligência</h2><span className="muted" style={{ fontSize: 12.5 }}>IBGE · Open-Meteo · dados da prefeitura</span></div>
      <div className="in-grid">
        {pop?.valor && (
          <Card icon={<Users size={14} />} label={`População · IBGE ${pop.ano}`} value={fmtNum(pop.valor)} delta={<Delta v={varPct(popAnt, pop.valor)} sufixo=" no ano" />}
            sub={<>{c22 && <>{pct(varPct(c22, pop.valor))} desde o Censo 2022 · </>}{c10 && <>{pct(varPct(c10, pop.valor), 0)} desde 2010 (≈ {pct(cagr(c10, pop.valor, Number(pop.ano) - 2010))} ao ano)</>}</>}>
            <Linha serie={popTudo} marcas={{ 2010: 'Censo 2010', 2022: 'Censo 2022' }} />
          </Card>
        )}
        {pib?.valor && (
          <Card icon={<Landmark size={14} />} label={`PIB per capita · ${pib.ano}`} value={`R$ ${fmtNum(pib.valor)}`} delta={<Delta v={varPct(pibAnt, pib.valor)} sufixo=" no ano" />}
            sub={pibS['2010'] ? <>{pct(varPct(pibS['2010'], pib.valor), 0)} desde 2010 (valores correntes)</> : null}>
            <Linha serie={pibS} cor="#0d9488" />
          </Card>
        )}
        <Card icon={<IdCard size={14} />} label="Moradores no Cidadão 360º" value={fmtNum((x.citizens || []).length)}
          sub={pop?.valor ? `${fmtNum((100 * (x.citizens || []).length) / pop.valor, 1)}% da população cadastrada` : 'Cadastro único do munícipe'} onClick={() => onOpen('cidadaos')}>
          {pop?.valor && <div className="in-bar"><i style={{ width: `${Math.min(100, (100 * (x.citizens || []).length) / pop.valor)}%` }} /></div>}
        </Card>
        <Card icon={<BadgeCheck size={14} />} label="Servidores ativos" value={fmtNum(ativos)}
          sub={pop?.valor && ativos ? `${fmtNum((1000 * ativos) / pop.valor, 1)} por 1.000 habitantes` : 'Quadro de pessoal'} onClick={() => onOpen('func')} />
        {temSaude && <>
          <Card icon={<CalendarDays size={14} />} label="Consultas · próximos 7 dias" value={fmtNum(semana)} sub={`${appts.filter((a) => a.data === h && a.status !== 'cancelado').length} hoje · UNIsaúde`} onClick={() => onOpen('saude')} />
          <Card icon={<UserX size={14} />} label="Faltas · últimos 30 dias" value={faltas == null ? '—' : `${fmtNum(faltas, 0)}%`} tone={faltas >= 20 ? 'warn' : ''} sub={`${ult.length} consultas no período`} onClick={() => onOpen('saude')} />
          <Card icon={<Pill size={14} />} label="Farmácia · repor" value={fmtNum(repor)} tone={repor ? 'bad' : ''} sub={`${vencendo} vencendo em 60 dias`} onClick={() => onOpen('saude')} />
        </>}
        {(ar || uv != null) && (
          <Card icon={<Wind size={14} />} label="Ar e sol agora" value={ar?.us_aqi != null ? <>{ar.us_aqi}<small className="in-unit"> AQI</small></> : '—'}
            sub={`Ar ${aqiTxt(ar?.us_aqi).toLowerCase()}${ar?.pm2_5 != null ? ` · PM2,5 ${fmtNum(ar.pm2_5, 1)} µg/m³` : ''}${uv != null ? ` · UV máx. ${fmtNum(uv)} (${uvTxt(uv).toLowerCase()})` : ''}`} />
        )}
      </div>

      <div className="glass card in-sinais">
        <h3><AlertTriangle size={16} />Sinais do dia <span className="muted">· cruzamentos que pedem atenção</span></h3>
        {sinais.map(([Ic, t, tone, mod], i) => (
          <button key={i} className={`in-sinal ${tone}`} onClick={() => mod && onOpen(mod)} disabled={!mod}><Ic size={15} /><span>{t}</span>{mod && <small>abrir →</small>}</button>
        ))}
        {!sinais.length && <p className="muted" style={{ margin: 0 }}><HeartPulse size={14} style={{ verticalAlign: -2 }} /> Nada fora do normal hoje.</p>}
      </div>
    </>
  );
}
