// Abas da Central de inteligência que usam fontes abertas do governo:
// Finanças (Tesouro/SICONFI), Contratos e preços (PNCP), Fornecedores (rede de sócios, Receita via BrasilAPI),
// Empresas da cidade (CNPJ) e Rede de saúde (CNES/DataSUS).
import { useEffect, useMemo, useState } from 'react';
import {
  Landmark, TrendingUp, TrendingDown, Search, ExternalLink, Building2, AlertTriangle, Network, Users, Plus, RefreshCw,
  Store, ShieldAlert, HeartPulse, FileText, Scale, BadgeCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { Modal, brl } from '../ui';
import { fmtNum, ibgeRegiao, ultimo } from '../lib/cityData';
import {
  contasAnuais, baseMinimos, FUNCOES, contratos, linkPncp, cnpjPrefeituras, consultaCnpj, resumoEmpresa, estabelecimentosSaude,
} from '../lib/openData';

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pct = (v, c = 1) => (v == null || isNaN(v) ? '—' : `${fmtNum(v, c)}%`);
const mi = (v) => (v == null ? '—' : v >= 1e6 ? `R$ ${fmtNum(v / 1e6, 1)} mi` : v >= 1e3 ? `R$ ${fmtNum(v / 1e3, 0)} mil` : `R$ ${fmtNum(v, 0)}`);
const fd = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—');
const fmtCnpj = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : d; };
const ehCnpj = (c) => String(c || '').replace(/\D/g, '').length === 14;
const meses = (de, ate = new Date()) => (de ? (new Date(ate) - new Date(String(de).slice(0, 10) + 'T12:00')) / (30.44 * 864e5) : null);
const Fonte = ({ children }) => <small className="muted in-fonte">{children}</small>;
const Carregando = ({ txt }) => <div className="glass card muted in-load"><RefreshCw size={15} className="spin" /> {txt}</div>;

/* ============ FINANÇAS (Tesouro Nacional) ============ */
export function Financas({ tenant }) {
  const [d, setD] = useState(null); const [erro, setErro] = useState(false);
  useEffect(() => { if (tenant.ibge) contasAnuais(tenant.ibge).then(setD).catch(() => setErro(true)); }, [tenant.ibge]);
  if (!tenant.ibge) return <div className="glass card muted">Cadastre o código IBGE da cidade no Admin.</div>;
  if (erro) return <div className="glass card muted">Não consegui falar com o Tesouro Nacional agora. Tente de novo mais tarde.</div>;
  if (!d) return <Carregando txt="Buscando as contas anuais da prefeitura no Tesouro Nacional…" />;
  if (!d.length) return <div className="glass card muted">O Tesouro não tem contas anuais publicadas para esta cidade.</div>;
  const u = d[d.length - 1]; const a = d.length > 1 ? d[d.length - 2] : null; const r = u.rec;
  const base = baseMinimos(r);
  const transfPct = r.correntes ? (100 * (r.transf || 0)) / r.correntes : null;
  const saudeProprio = (u.desp['10'] || 0) - (r.susUniao || 0) - (r.susEstado || 0);
  const educProprio = (u.desp['12'] || 0) - (r.fnde || 0);
  const minS = base ? (100 * saudeProprio) / base : null; const minE = base ? (100 * educProprio) / base : null;
  const funcs = Object.entries(u.desp).map(([k, v]) => [FUNCOES[k] || `Função ${k}`, v]).sort((x, y) => y[1] - x[1]).slice(0, 9);
  const maxF = Math.max(1, ...funcs.map(([, v]) => v));
  const maxS = Math.max(1, ...d.map((x) => Math.max(x.rec.correntes || 0, x.total || 0)));
  const varR = a?.rec.correntes ? (100 * (r.correntes - a.rec.correntes)) / a.rec.correntes : null;
  return (
    <>
      <div className="in-grid">
        <div className="glass in-card"><div className="in-l"><Landmark size={14} />Receita corrente · {u.ano}</div><div className="in-v">{mi(r.correntes)}{varR != null && <span className={`in-delta ${varR >= 0 ? 'up' : 'down'}`}>{varR >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{varR > 0 ? '+' : ''}{fmtNum(varR, 1)}%</span>}</div><div className="in-s">Gasto total {mi(u.total)}</div></div>
        <div className={`glass in-card ${transfPct > 85 ? 'warn' : ''}`}><div className="in-l"><Scale size={14} />Dependência de repasses</div><div className="in-v">{pct(transfPct, 0)}</div><div className="in-s">da receita vem da União e do Estado · FPM {mi(r.fpm)}</div></div>
        <div className="glass in-card"><div className="in-l"><FileText size={14} />Arrecadação própria</div><div className="in-v">{mi(r.impostos)}</div><div className="in-s">IPTU {mi(r.iptu)} · ISS {mi(r.iss)}</div></div>
        <div className="glass in-card"><div className="in-l"><HeartPulse size={14} />Saúde e educação · {u.ano}</div><div className="in-v">{mi((u.desp['10'] || 0) + (u.desp['12'] || 0))}</div><div className="in-s">{pct((100 * ((u.desp['10'] || 0) + (u.desp['12'] || 0))) / (u.total || 1), 0)} de tudo o que a prefeitura gastou</div></div>
      </div>
      <div className="in-two" style={{ marginTop: 14 }}>
        <div className="glass card">
          <div className="in-h"><Scale size={16} /><b>Mínimos constitucionais · {u.ano}</b><span className="muted">estimativa</span></div>
          {[['Saúde', minS, 15, saudeProprio], ['Educação', minE, 25, educProprio]].map(([l, v, meta, valor]) => (
            <div key={l} className="in-min">
              <div className="in-min-t"><b>{l}</b><span className={v >= meta ? 'ok' : 'bad'}>{pct(v)} <small>mínimo {meta}%</small></span></div>
              <div className="in-min-bar"><i style={{ width: `${Math.min(100, (v / 50) * 100)}%` }} className={v >= meta ? 'ok' : 'bad'} /><span style={{ left: `${(meta / 50) * 100}%` }} /></div>
              <small className="muted">{mi(valor)} de recursos próprios sobre {mi(base)} de impostos e repasses de impostos</small>
            </div>))}
          <Fonte>Cálculo aproximado a partir das contas anuais (DCA): gasto da função, menos repasses do SUS ou do FNDE, dividido pelos impostos e repasses constitucionais. O índice oficial é o do SIOPS (saúde) e do SIOPE (educação).</Fonte>
        </div>
        <div className="glass card">
          <div className="in-h"><Landmark size={16} /><b>Onde o dinheiro foi gasto · {u.ano}</b><span className="muted">por área</span></div>
          <div className="in-fx">{funcs.map(([l, v]) => (
            <div key={l}><span>{l}</span><span className="barra"><i style={{ width: `${(v / maxF) * 100}%` }} /></span><b>{mi(v)}</b><small>{pct((100 * v) / (u.total || 1), 0)}</small></div>))}</div>
        </div>
      </div>
      <div className="glass card">
        <div className="in-h"><TrendingUp size={16} /><b>Receitas e gastos ao longo dos anos</b><span className="muted">valores correntes</span></div>
        <div className="in-anos">{d.map((x) => (
          <div key={x.ano}>
            <span className="cols"><i className="rec" style={{ height: `${((x.rec.correntes || 0) / maxS) * 100}%` }} title={`Receita ${mi(x.rec.correntes)}`} /><i className="desp" style={{ height: `${((x.total || 0) / maxS) * 100}%` }} title={`Gasto ${mi(x.total)}`} /></span>
            <small>{x.ano}</small><small className="muted">{mi(x.rec.correntes)}</small>
          </div>))}</div>
        <div className="in-leg"><span><i style={{ background: '#2563eb' }} />Receita corrente</span><span><i style={{ background: '#94a3b8' }} />Gasto total</span></div>
        <Fonte>Fonte: Tesouro Nacional · SICONFI, Declaração de Contas Anuais (DCA) da Prefeitura.</Fonte>
      </div>
    </>
  );
}

/* ============ CONTRATOS E PREÇOS (PNCP) ============ */
const ATALHOS = ['combustível', 'pneu', 'medicamento', 'merenda', 'transporte escolar', 'obra', 'show', 'locação'];
export function useContratos(tenant) {
  const [cnpj, setCnpj] = useState(null); const [lista, setLista] = useState(null); const [erro, setErro] = useState(false);
  useEffect(() => {
    if (!tenant.ibge) return;
    cnpjPrefeituras(tenant.ibge).then((m) => { const c = m[String(tenant.ibge)]; setCnpj(c); return c ? contratos(c) : []; }).then(setLista).catch(() => setErro(true));
  }, [tenant.ibge]);
  return { cnpj, lista, erro };
}

export function Contratos({ tenant }) {
  const { lista, erro } = useContratos(tenant);
  const [q, setQ] = useState(''); const [ano, setAno] = useState('');
  const [reg, setReg] = useState(null); const [regLoad, setRegLoad] = useState(false);
  if (erro) return <div className="glass card muted">Não consegui falar com o Portal Nacional de Contratações agora.</div>;
  if (!lista) return <Carregando txt="Buscando os contratos da prefeitura no PNCP (pode levar até 1 minuto na primeira vez)…" />;
  const anos = [...new Set(lista.map((c) => c.ano))].sort().reverse();
  const f = lista.filter((c) => (!ano || String(c.ano) === ano) && (!q || norm(`${c.objeto} ${c.fornecedor}`).includes(norm(q)))).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const total = f.reduce((s, c) => s + c.valor, 0);
  const hj = new Date().toISOString().slice(0, 10); const em60 = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  const vencendo = lista.filter((c) => c.fim && c.fim >= hj && c.fim <= em60).length;
  async function compararRegiao() {
    setRegLoad(true);
    try {
      const [r, cnpjs] = await Promise.all([ibgeRegiao(tenant.ibge), cnpjPrefeituras(tenant.ibge)]);
      const eu = r.municipios.find((m) => m.id === String(tenant.ibge)); const popEu = ultimo(eu?.ind[29171]).valor || 0;
      const viz = r.municipios.filter((m) => m.id !== String(tenant.ibge) && (ultimo(m.ind[29171]).valor || 0) <= Math.max(10000, popEu * 3) && cnpjs[m.id]).slice(0, 10);
      const ano0 = new Date().getFullYear() - 1;
      const res = await Promise.all(viz.map((m) => contratos(cnpjs[m.id], ano0).then((cs) => cs.map((c) => ({ ...c, cidade: m.nome }))).catch(() => [])));
      setReg({ cidades: viz.map((m) => m.nome), lista: res.flat() });
    } finally { setRegLoad(false); }
  }
  const regF = reg && q ? reg.lista.filter((c) => norm(c.objeto).includes(norm(q))).sort((a, b) => b.valor - a.valor) : [];
  const meusQ = q ? lista.filter((c) => norm(c.objeto).includes(norm(q))) : [];
  return (
    <>
      <div className="in-grid">
        <div className="glass in-card"><div className="in-l"><FileText size={14} />Contratos publicados</div><div className="in-v">{fmtNum(lista.length)}</div><div className="in-s">desde {anos[anos.length - 1] || '—'} no PNCP</div></div>
        <div className="glass in-card"><div className="in-l"><Landmark size={14} />Valor contratado {ano || 'no período'}</div><div className="in-v">{mi((ano ? lista.filter((c) => String(c.ano) === ano) : lista).reduce((s, c) => s + c.valor, 0))}</div></div>
        <div className="glass in-card"><div className="in-l"><Store size={14} />Fornecedores diferentes</div><div className="in-v">{fmtNum(new Set(lista.map((c) => c.cnpj)).size)}</div></div>
        <div className={`glass in-card ${vencendo ? 'warn' : ''}`}><div className="in-l"><AlertTriangle size={14} />Vencem em até 60 dias</div><div className="in-v">{fmtNum(vencendo)}</div><div className="in-s">contratos para renovar ou licitar</div></div>
      </div>
      <div className="glass card" style={{ marginTop: 14 }}>
        <div className="in-tools">
          <div className="cid-search" style={{ flex: 1, minWidth: 220 }}><Search size={14} /><input placeholder="Buscar no objeto ou no fornecedor (ex.: pneu, combustível)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input sm" style={{ width: 'auto' }} value={ano} onChange={(e) => setAno(e.target.value)}><option value="">Todos os anos</option>{anos.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
        <div className="cid-tags" style={{ marginBottom: 10 }}>{ATALHOS.map((a) => <button key={a} className={`tagchk ${q === a ? 'on' : ''}`} onClick={() => setQ(q === a ? '' : a)}>{a}</button>)}</div>
        {q && (
          <div className="in-radar">
            <div className="in-h" style={{ marginBottom: 6 }}><Scale size={16} /><b>Radar de preços: “{q}”</b><span className="muted">{meusQ.length} contrato(s) em {tenant.name} somando {mi(meusQ.reduce((s, c) => s + c.valor, 0))}</span></div>
            {!reg && <button className="btn sm" disabled={regLoad} onClick={compararRegiao}>{regLoad ? <><RefreshCw size={14} className="spin" />Buscando nas cidades vizinhas…</> : <><Scale size={14} />Comparar com cidades vizinhas de porte parecido</>}</button>}
            {reg && <>
              <small className="muted">Cidades comparadas: {reg.cidades.join(', ')} (contratos desde {new Date().getFullYear() - 1}).</small>
              <table className="sa-tab" style={{ marginTop: 8 }}><thead><tr><th>Cidade</th><th>Objeto</th><th>Fornecedor</th><th>Valor</th><th /></tr></thead>
                <tbody>{regF.slice(0, 40).map((c) => <tr key={c.id}><td>{c.cidade}</td><td>{String(c.objeto).slice(0, 110)}<small>{fd(c.data)}</small></td><td>{c.fornecedor}</td><td>{brl(c.valor)}</td><td><a href={linkPncp(c)} target="_blank" rel="noreferrer" aria-label="Abrir no PNCP"><ExternalLink size={13} /></a></td></tr>)}</tbody></table>
              {!regF.length && <p className="muted">Nenhum contrato parecido nas vizinhas.</p>}
            </>}
            <Fonte>Compare objeto, quantidade e prazo antes de concluir: o valor é o total do contrato, não o preço unitário.</Fonte>
          </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table className="sa-tab">
            <thead><tr><th>Data</th><th>Objeto</th><th>Fornecedor</th><th>Valor</th><th /></tr></thead>
            <tbody>{f.slice(0, 150).map((c) => (
              <tr key={c.id}><td>{fd(c.data)}</td><td>{String(c.objeto).slice(0, 140)}<small>{c.categoria}{c.fim ? ` · até ${fd(c.fim)}` : ''}</small></td><td>{c.fornecedor}<small>{fmtCnpj(c.cnpj)}</small></td><td>{brl(c.valor)}</td><td><a href={linkPncp(c)} target="_blank" rel="noreferrer" aria-label="Abrir no PNCP"><ExternalLink size={13} /></a></td></tr>))}</tbody>
          </table>
          {!f.length && <p className="muted">Nenhum contrato encontrado.</p>}
        </div>
        <Fonte>Fonte: Portal Nacional de Contratações Públicas (PNCP). Mostra só o que a prefeitura publicou lá. Total filtrado: {brl(total)}.</Fonte>
      </div>
    </>
  );
}

/* ============ EMPRESAS (base local + Receita via BrasilAPI) ============ */
// Busca na Receita as empresas que faltam ou estão desatualizadas (mais de 30 dias) e guarda no banco
export async function atualizarEmpresas(tenant, cnpjs, origem, existentes, onProg) {
  const mapa = Object.fromEntries(existentes.map((e) => [e.cnpj, e]));
  const fila = [...new Set(cnpjs.map((c) => String(c).replace(/\D/g, '')).filter((c) => c.length === 14))]
    .filter((c) => !mapa[c]?.dados || !mapa[c].atualizado || Date.now() - new Date(mapa[c].atualizado) > 30 * 864e5);
  let feitos = 0; const total = fila.length;
  onProg?.(0, total);
  const trabalhador = async () => {
    while (fila.length) {
      const c = fila.shift();
      const r = resumoEmpresa(await consultaCnpj(c));
      const row = { dados: r, razao: r?.razao || null, situacao: r?.situacao || null, municipio: r?.municipio || null, atualizado: new Date().toISOString() };
      try {
        if (mapa[c]) await api.updateRow('companies', mapa[c].id, { ...row, origem: mapa[c].origem?.includes(origem) ? mapa[c].origem : `${mapa[c].origem},${origem}` });
        else await api.addRow('companies', { tenant_id: tenant.id, cnpj: c, origem, ...row });
      } catch { /* segue com as outras */ }
      onProg?.(++feitos, total);
    }
  };
  await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
  return total;
}

const SETORES = [[1, 3, 'Agro'], [5, 9, 'Indústria extrativa'], [10, 33, 'Indústria'], [35, 39, 'Água, luz e saneamento'], [41, 43, 'Construção'], [45, 47, 'Comércio'], [49, 53, 'Transporte'], [55, 56, 'Hotelaria e alimentação'], [58, 63, 'Informação e comunicação'], [64, 68, 'Finanças e imóveis'], [69, 82, 'Serviços profissionais'], [84, 84, 'Administração pública'], [85, 85, 'Educação'], [86, 88, 'Saúde e social'], [90, 99, 'Outros serviços']];
const setor = (cnae) => { const n = Number(String(cnae).padStart(7, '0').slice(0, 2)); return SETORES.find(([a, b]) => n >= a && n <= b)?.[2] || 'Outros'; };

export function Empresas({ tenant, notify }) {
  const [rows, setRows] = useState(null); const [prog, setProg] = useState(null);
  const [q, setQ] = useState(''); const [sit, setSit] = useState('ATIVA'); const [set, setSet] = useState(''); const [sel, setSel] = useState(null);
  const [add, setAdd] = useState(false); const [txt, setTxt] = useState('');
  const [servidores, setServidores] = useState([]);
  const load = () => api.rows('companies', tenant.id).then((r) => { setRows(r); return r; }).catch(() => { setRows([]); return []; });
  useEffect(() => { load(); api.employees(tenant.id).then(setServidores).catch(() => {}); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cidade = norm(tenant.name).toUpperCase();
  const daCidade = (rows || []).filter((r) => r.dados && norm(r.dados.municipio).toUpperCase() === cidade);
  const pendentes = (rows || []).filter((r) => !r.dados);
  const lista = daCidade.filter((r) => (!sit || r.dados.situacao === sit) && (!set || setor(r.dados.cnae) === set)
    && (!q || norm(`${r.dados.razao} ${r.dados.fantasia} ${r.cnpj} ${(r.dados.socios || []).map((s) => s.nome).join(' ')} ${r.dados.cnae_desc}`).includes(norm(q))))
    .sort((a, b) => (b.dados.capital || 0) - (a.dados.capital || 0));
  const ativas = daCidade.filter((r) => r.dados.situacao === 'ATIVA');
  const novas = ativas.filter((r) => meses(r.dados.abertura) <= 12).length;
  const porSetor = Object.entries(ativas.reduce((m, r) => { const s = setor(r.dados.cnae); m[s] = (m[s] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const maxSet = Math.max(1, ...porSetor.map(([, n]) => n));
  const nomesServ = new Set(servidores.map((s) => norm(s.nome)));
  // CNPJs cadastrados sem dados ainda: busca na Receita sozinho ao abrir
  useEffect(() => { if (rows && pendentes.length && !prog) atualizar(pendentes.map((r) => r.cnpj), 'base'); }, [rows?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  async function atualizar(lista2, origem) {
    setProg([0, 0]);
    const n = await atualizarEmpresas(tenant, lista2, origem, rows || [], (a, b) => setProg([a, b]));
    await load(); setProg(null); notify(n ? `${n} empresa(s) atualizada(s) com os dados da Receita.` : 'Tudo já estava atualizado.');
  }
  if (!rows) return <Carregando txt="Carregando as empresas…" />;
  return (
    <>
      <div className="in-grid">
        <div className="glass in-card"><div className="in-l"><Store size={14} />Empresas ativas na base</div><div className="in-v">{fmtNum(ativas.length)}</div><div className="in-s">{fmtNum(daCidade.length)} com sede em {tenant.name}</div></div>
        <div className="glass in-card"><div className="in-l"><TrendingUp size={14} />Abertas nos últimos 12 meses</div><div className="in-v">{fmtNum(novas)}</div></div>
        <div className="glass in-card"><div className="in-l"><BadgeCheck size={14} />MEI</div><div className="in-v">{fmtNum(ativas.filter((r) => r.dados.mei).length)}</div><div className="in-s">{fmtNum(ativas.filter((r) => r.dados.simples).length)} no Simples Nacional</div></div>
        <div className="glass in-card"><div className="in-l"><Users size={14} />Sócios mapeados</div><div className="in-v">{fmtNum(new Set(ativas.flatMap((r) => (r.dados.socios || []).map((s) => s.nome))).size)}</div></div>
      </div>
      <div className="in-two" style={{ marginTop: 14, gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <div className="glass card">
          <div className="in-tools">
            <div className="cid-search" style={{ flex: 1, minWidth: 200 }}><Search size={14} /><input placeholder="Buscar por nome, CNPJ, sócio ou atividade" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input sm" style={{ width: 'auto' }} value={sit} onChange={(e) => setSit(e.target.value)}><option value="ATIVA">Ativas</option><option value="">Todas</option>{[...new Set(daCidade.map((r) => r.dados.situacao))].filter((s) => s !== 'ATIVA').map((s) => <option key={s}>{s}</option>)}</select>
            <select className="input sm" style={{ width: 'auto' }} value={set} onChange={(e) => setSet(e.target.value)}><option value="">Todos os setores</option>{porSetor.map(([s]) => <option key={s}>{s}</option>)}</select>
            <button className="btn sm" onClick={() => setAdd(true)}><Plus size={14} />Adicionar CNPJs</button>
            <button className="btn ghost sm" disabled={!!prog} onClick={() => atualizar((rows || []).map((r) => r.cnpj), 'base')}><RefreshCw size={14} className={prog ? 'spin' : ''} />{prog ? `${prog[0]}/${prog[1]}` : 'Atualizar'}</button>
          </div>
          {!!pendentes.length && !prog && <div className="sa-alerta" style={{ marginBottom: 8 }}><AlertTriangle size={13} />{pendentes.length} CNPJ(s) ainda sem dados da Receita. <button className="btn ghost sm" onClick={() => atualizar(pendentes.map((r) => r.cnpj), 'base')}>Buscar agora</button></div>}
          <div className="in-emp">
            {lista.slice(0, 300).map((r) => {
              const servidor = (r.dados.socios || []).some((s) => nomesServ.has(norm(s.nome)));
              return (
                <button key={r.id} className={`in-emp-i ${sel?.id === r.id ? 'on' : ''}`} onClick={() => setSel(r)}>
                  <div className="grow"><b>{r.dados.fantasia || r.dados.razao}</b><small>{fmtCnpj(r.cnpj)} · {r.dados.cnae_desc?.slice(0, 70)}</small></div>
                  {servidor && <span className="sa-st" style={{ '--c': '#d97706' }} title="Um sócio tem o mesmo nome de um servidor">Verificar</span>}
                  {r.dados.mei && <span className="badge">MEI</span>}
                  {r.dados.situacao !== 'ATIVA' && <span className="badge">{r.dados.situacao}</span>}
                </button>);
            })}
            {!lista.length && <p className="muted">{daCidade.length ? 'Nenhuma empresa com esses filtros.' : 'Nenhuma empresa na base ainda. Use “Adicionar CNPJs”.'}</p>}
          </div>
        </div>
        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          {sel ? <EmpresaFicha r={sel} servidores={nomesServ} /> : (
            <div className="glass card">
              <div className="in-h"><Building2 size={16} /><b>Empresas ativas por setor</b></div>
              <div className="in-fx">{porSetor.map(([s, n]) => <div key={s}><span>{s}</span><span className="barra"><i style={{ width: `${(n / maxSet) * 100}%` }} /></span><b>{n}</b><small /></div>)}</div>
            </div>)}
          <Fonte>Dados públicos do cadastro de CNPJ da Receita Federal (via BrasilAPI), com até ~30 dias de atraso. Nomes de sócios: uso restrito ao gabinete, para análise de risco em compras. Um alerta é sinal para verificar, nunca acusação.</Fonte>
        </div>
      </div>
      {add && <Modal title="Adicionar CNPJs à base" onClose={() => setAdd(false)}>
        <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>Cole os CNPJs (um por linha ou separados por vírgula). O sistema busca nome, situação, atividade e sócios na Receita.</p>
        <textarea className="input" rows={8} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="00.000.000/0001-00" />
        <button className="btn primary" style={{ marginTop: 10 }} onClick={async () => {
          const cs = (txt.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g) || []).map((c) => c.replace(/\D/g, ''));
          if (!cs.length) return notify('Nenhum CNPJ encontrado no texto.');
          setAdd(false); setTxt(''); await atualizar(cs, 'manual');
        }}>Buscar na Receita e salvar</button>
      </Modal>}
    </>
  );
}

function EmpresaFicha({ r, servidores }) {
  const d = r.dados;
  const idade = meses(d.abertura);
  return (
    <div className="glass card in-ficha">
      <b className="sa-info-t">{d.fantasia || d.razao}</b>
      {d.fantasia && <small className="muted">{d.razao}</small>}
      <div className="cid-meta" style={{ marginTop: 6 }}>
        <span>{fmtCnpj(r.cnpj)}</span><span>{d.situacao}</span><span>Aberta em {fd(d.abertura)}{idade != null && ` (${idade < 12 ? `${Math.round(idade)} meses` : `${Math.floor(idade / 12)} anos`})`}</span>
      </div>
      <div className="in-kv">
        <span>Atividade</span><b>{d.cnae_desc || '—'}</b>
        <span>Natureza</span><b>{d.natureza || '—'}{d.mei ? ' · MEI' : d.simples ? ' · Simples' : ''}</b>
        <span>Porte</span><b>{d.porte || '—'}</b>
        <span>Capital social</span><b>{brl(d.capital || 0)}</b>
        <span>Endereço</span><b>{[d.endereco, d.bairro].filter(Boolean).join(' · ') || '—'}</b>
        {d.telefone && <><span>Telefone</span><b>{d.telefone}</b></>}
      </div>
      <div className="in-h" style={{ marginTop: 10 }}><Users size={15} /><b>Sócios e administradores</b></div>
      {(d.socios || []).map((s) => (
        <div key={s.nome + s.qualificacao} className="in-socio">
          <b>{s.nome}</b><small>{s.qualificacao}{s.desde ? ` · desde ${fd(s.desde)}` : ''}{s.faixa ? ` · ${s.faixa}` : ''}</small>
          {servidores.has(norm(s.nome)) && <span className="sa-alerta"><ShieldAlert size={13} />Mesmo nome de um servidor da prefeitura: verificar</span>}
        </div>))}
      {!(d.socios || []).length && <small className="muted">{d.mei ? 'Empresário individual (MEI): o dono é a própria pessoa do nome.' : 'A Receita não lista sócios para este CNPJ.'}</small>}
    </div>
  );
}

/* ============ FORNECEDORES (rede) ============ */
export function Fornecedores({ tenant, notify }) {
  const { lista, erro } = useContratos(tenant);
  const [emp, setEmp] = useState(null); const [prog, setProg] = useState(null); const [servidores, setServidores] = useState([]);
  const [foco, setFoco] = useState(null);
  const loadEmp = () => api.rows('companies', tenant.id).then(setEmp).catch(() => setEmp([]));
  useEffect(() => { loadEmp(); api.employees(tenant.id).then(setServidores).catch(() => {}); }, [tenant.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const forn = useMemo(() => {
    const m = {}; (lista || []).forEach((c) => { const k = c.cnpj; (m[k] ||= { cnpj: k, nome: c.fornecedor, total: 0, n: 0, primeiro: c.data, objetos: [] }); m[k].total += c.valor; m[k].n++; if (c.data < m[k].primeiro) m[k].primeiro = c.data; m[k].objetos.push(c.objeto); });
    return Object.values(m).sort((a, b) => b.total - a.total);
  }, [lista]);
  // busca na Receita os fornecedores com CNPJ que ainda não estão na base
  useEffect(() => {
    if (!lista || !emp || prog) return;
    const faltam = forn.filter((f) => ehCnpj(f.cnpj) && !emp.find((e) => e.cnpj === f.cnpj && e.dados));
    if (!faltam.length) return;
    setProg([0, faltam.length]);
    atualizarEmpresas(tenant, faltam.map((f) => f.cnpj), 'fornecedor', emp, (a, b) => setProg([a, b])).then(loadEmp).finally(() => setProg(null));
  }, [lista, emp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (erro) return <div className="glass card muted">Não consegui falar com o Portal Nacional de Contratações agora.</div>;
  if (!lista || !emp) return <Carregando txt="Montando a rede de fornecedores a partir dos contratos do PNCP…" />;
  const dadosDe = (cnpj) => emp.find((e) => e.cnpj === cnpj)?.dados;
  const total = forn.reduce((s, f) => s + f.total, 0);
  const nomesServ = Object.fromEntries(servidores.map((s) => [norm(s.nome), s]));
  // sócios ligando fornecedores
  const socios = {};
  forn.forEach((f) => (dadosDe(f.cnpj)?.socios || []).forEach((s) => { (socios[s.nome] ||= new Set()).add(f.cnpj); }));
  const alertas = [];
  forn.forEach((f) => {
    const d = dadosDe(f.cnpj); if (!d) return;
    if (d.situacao && d.situacao !== 'ATIVA') alertas.push(['bad', `${f.nome}: CNPJ com situação “${d.situacao}” na Receita.`, f.cnpj]);
    const idade = d.abertura && f.primeiro ? (new Date(f.primeiro) - new Date(d.abertura)) / (30.44 * 864e5) : null;
    if (idade != null && idade < 12) alertas.push(['warn', `${f.nome}: empresa aberta ${Math.max(0, Math.round(idade))} mês(es) antes do primeiro contrato (${fd(d.abertura)}).`, f.cnpj]);
    if (total && f.total / total > 0.3) alertas.push(['warn', `${f.nome} concentra ${pct((100 * f.total) / total, 0)} de todo o valor contratado.`, f.cnpj]);
    (d.socios || []).forEach((s) => { if (nomesServ[norm(s.nome)]) alertas.push(['bad', `${f.nome}: o sócio ${s.nome} tem o mesmo nome de um servidor (${nomesServ[norm(s.nome)].cargo || 'servidor'}). Verificar.`, f.cnpj]); });
  });
  Object.entries(socios).filter(([, set]) => set.size > 1).forEach(([nome, set]) => alertas.push(['warn', `${nome} é sócio de ${set.size} fornecedores: ${[...set].map((c) => forn.find((f) => f.cnpj === c)?.nome).join(', ')}.`, [...set][0]]));

  // Desenho: prefeitura no centro, fornecedores em volta (tamanho = valor), sócios por fora ligados às empresas
  const top = forn.slice(0, 18); const W = 760; const H = 520; const cx = W / 2; const cy = H / 2;
  const pos = Object.fromEntries(top.map((f, i) => { const a = (2 * Math.PI * i) / top.length - Math.PI / 2; return [f.cnpj, [cx + Math.cos(a) * 165, cy + Math.sin(a) * 165, a]]; }));
  const socNos = Object.entries(socios).filter(([, set]) => [...set].some((c) => pos[c])).map(([nome, set]) => {
    const cs = [...set].filter((c) => pos[c]); const a = cs.reduce((s, c) => s + pos[c][2], 0) / cs.length;
    return { nome, cs, x: cx + Math.cos(a) * 240, y: cy + Math.sin(a) * 225, comp: cs.length > 1, serv: !!nomesServ[norm(nome)] };
  });
  // espalha sócios que caem no mesmo ponto
  socNos.forEach((s, i) => { const iguais = socNos.slice(0, i).filter((o) => Math.hypot(o.x - s.x, o.y - s.y) < 16).length; s.y += iguais * 16; });
  const maxV = Math.max(1, ...top.map((f) => f.total));
  const r = (v) => 8 + 18 * Math.sqrt(v / maxV);
  const focoSet = foco ? new Set([foco, ...socNos.filter((s) => s.cs.includes(foco)).flatMap((s) => [s.nome, ...s.cs])]) : null;
  return (
    <>
      <div className="in-top">
        <div className="glass card">
          <div className="in-h"><Network size={16} /><b>Rede de fornecedores</b><span className="muted">quem vende para a prefeitura e quem são os donos</span></div>
          {prog && <div className="sa-alerta"><RefreshCw size={13} className="spin" />Consultando a Receita: {prog[0]} de {prog[1]} fornecedores…</div>}
          <svg viewBox={`0 0 ${W} ${H}`} className="in-rede" role="img" aria-label="Rede de fornecedores e sócios">
            {top.map((f) => <line key={'l' + f.cnpj} x1={cx} y1={cy} x2={pos[f.cnpj][0]} y2={pos[f.cnpj][1]} className={`lk ${focoSet && !focoSet.has(f.cnpj) ? 'dim' : ''}`} strokeWidth={1 + 4 * (f.total / maxV)} />)}
            {socNos.map((s) => s.cs.map((c) => <line key={s.nome + c} x1={s.x} y1={s.y} x2={pos[c][0]} y2={pos[c][1]} className={`lk soc ${s.comp ? 'comp' : ''} ${focoSet && !focoSet.has(s.nome) ? 'dim' : ''}`} />))}
            <circle cx={cx} cy={cy} r="30" className="nd pref" /><text x={cx} y={cy + 4} textAnchor="middle" className="tx b">Prefeitura</text>
            {top.map((f) => { const [x, y] = pos[f.cnpj]; const d = dadosDe(f.cnpj); const al = alertas.some((a) => a[2] === f.cnpj);
              return <g key={f.cnpj} className={`gn ${focoSet && !focoSet.has(f.cnpj) ? 'dim' : ''}`} onClick={() => setFoco(foco === f.cnpj ? null : f.cnpj)}>
                <circle cx={x} cy={y} r={r(f.total)} className={`nd forn ${al ? 'al' : ''} ${d?.situacao && d.situacao !== 'ATIVA' ? 'bad' : ''}`}><title>{f.nome}: {brl(f.total)} em {f.n} contrato(s)</title></circle>
                <text x={x} y={y + r(f.total) + 12} textAnchor="middle" className="tx">{(d?.fantasia || f.nome).slice(0, 22)}</text>
              </g>; })}
            {socNos.map((s) => <g key={s.nome} className={focoSet && !focoSet.has(s.nome) ? 'dim' : ''}><circle cx={s.x} cy={s.y} r="5" className={`nd soc ${s.comp ? 'comp' : ''} ${s.serv ? 'serv' : ''}`}><title>{s.nome}</title></circle><text x={s.x + (s.x > cx ? 8 : -8)} y={s.y + 3} textAnchor={s.x > cx ? 'start' : 'end'} className="tx s">{s.nome.split(' ').slice(0, 2).join(' ')}</text></g>)}
          </svg>
          <div className="in-leg"><span><i style={{ background: '#2563eb' }} />Fornecedor (maior = mais dinheiro)</span><span><i style={{ background: '#94a3b8' }} />Sócio</span><span><i style={{ background: '#d97706' }} />Sócio em mais de uma empresa</span><span><i style={{ background: '#dc2626' }} />Alerta</span></div>
          <Fonte>Clique num fornecedor para destacar as ligações. Mostra os {top.length} maiores de {forn.length} fornecedores. Pessoas físicas aparecem com CPF mascarado e sem sócios.</Fonte>
        </div>
        <div className="glass card in-sinais">
          <div className="in-h"><ShieldAlert size={16} /><b>Alertas para verificar</b><span className="muted">{alertas.length}</span></div>
          {alertas.map(([tone, t, c], i) => <button key={i} className={`in-sinal ${tone}`} onClick={() => setFoco(c)}><AlertTriangle size={15} /><span>{t}</span></button>)}
          {!alertas.length && <p className="muted" style={{ margin: 0 }}>Nenhum alerta nos fornecedores consultados.</p>}
          <Fonte>Sinais automáticos para conferir: situação na Receita, empresa recém-aberta, concentração de valor, sócio em comum e nome igual ao de servidor. Não indicam irregularidade por si só.</Fonte>
        </div>
      </div>
      <div className="glass card">
        <div className="in-h"><Store size={16} /><b>Fornecedores por valor contratado</b><span className="muted">total {mi(total)}</span></div>
        <div style={{ overflowX: 'auto' }}><table className="sa-tab">
          <thead><tr><th>Fornecedor</th><th>Atividade</th><th>Contratos</th><th>Valor</th><th>Participação</th></tr></thead>
          <tbody>{forn.slice(0, 60).map((f) => { const d = dadosDe(f.cnpj); return (
            <tr key={f.cnpj} onClick={() => setFoco(f.cnpj)} style={{ cursor: 'pointer' }}><td><b>{d?.fantasia || f.nome}</b><small>{fmtCnpj(f.cnpj)}{d ? ` · ${d.municipio}/${d.uf}` : ''}</small></td><td>{d?.cnae_desc?.slice(0, 60) || (ehCnpj(f.cnpj) ? '…' : 'Pessoa física')}<small>{d?.situacao && d.situacao !== 'ATIVA' ? d.situacao : ''}</small></td><td>{f.n}</td><td>{brl(f.total)}</td><td>{pct((100 * f.total) / (total || 1), 1)}</td></tr>); })}</tbody>
        </table></div>
      </div>
    </>
  );
}

/* ============ REDE DE SAÚDE (DataSUS / CNES) ============ */
export function SaudeAberta({ tenant }) {
  const [l, setL] = useState(null); const [erro, setErro] = useState(false);
  useEffect(() => { if (tenant.ibge) estabelecimentosSaude(String(tenant.ibge).slice(0, 6)).then(setL).catch(() => setErro(true)); }, [tenant.ibge]);
  if (erro) return <div className="glass card muted">A API de dados abertos do Ministério da Saúde não respondeu agora. Ela costuma ser lenta; tente de novo mais tarde.</div>;
  if (!l) return <Carregando txt="Consultando o cadastro de estabelecimentos de saúde (CNES/DataSUS)…" />;
  return (
    <div className="glass card">
      <div className="in-h"><HeartPulse size={16} /><b>Estabelecimentos de saúde no CNES</b><span className="muted">{l.length} cadastrados</span></div>
      <table className="sa-tab"><thead><tr><th>Nome</th><th>Tipo</th><th>CNES</th><th>Gestão</th></tr></thead>
        <tbody>{l.map((e) => <tr key={e.codigo_cnes}><td>{e.nome_fantasia || e.nome_razao_social}<small>{[e.endereco_estabelecimento, e.numero_estabelecimento, e.bairro_estabelecimento].filter(Boolean).join(', ')}</small></td><td>{e.descricao_turno_atendimento || e.codigo_tipo_unidade}</td><td>{e.codigo_cnes}</td><td>{e.tipo_gestao}</td></tr>)}</tbody></table>
      <Fonte>Fonte: Ministério da Saúde · CNES (apidadosabertos.saude.gov.br).</Fonte>
    </div>
  );
}
