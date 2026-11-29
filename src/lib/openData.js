// Fontes abertas da Central de inteligência (todas sem chave e chamadas direto do navegador):
// - Tesouro Nacional / SICONFI: contas anuais do município (DCA): receitas e gastos por área
// - PNCP (Portal Nacional de Contratações Públicas): contratos da prefeitura e das vizinhas
// - BrasilAPI (espelho da base aberta de CNPJ da Receita Federal): dados e sócios das empresas
// - Ministério da Saúde (CNES): estabelecimentos de saúde do município
const get = async (u, ms = 30000) => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(u, { signal: c.signal });
    if (r.status === 204) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
};
function cached(key, ttlMs, fn) {
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < ttlMs) return Promise.resolve(c.v); } catch { /* ignore */ }
  return fn().then((v) => { try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { /* cheio: segue sem cache */ } return v; });
}
const D = 864e5;

/* ---------- SICONFI: contas anuais (DCA) ---------- */
const SICONFI = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/';
// Contas que interessam: código no início do nome da conta
const RECEITAS = {
  correntes: '1.0.0.0.00.0.0', impostos: '1.1.1.0.00.0.0', iptu: '1.1.1.2.50.0.0', iss: '1.1.1.4.51.0.0', transf: '1.7.0.0.00.0.0',
  uniao: '1.7.1.0.00.0.0', fpm: '1.7.1.1.51.0.0', itr: '1.7.1.1.52.0.0', susUniao: '1.7.1.3.00.0.0', fnde: '1.7.1.4.00.0.0',
  estado: '1.7.2.0.00.0.0', icms: '1.7.2.1.50.0.0', ipva: '1.7.2.1.51.0.0', ipi: '1.7.2.1.52.0.0', susEstado: '1.7.2.3.00.0.0',
};
export const FUNCOES = { '10': 'Saúde', '12': 'Educação', '04': 'Administração', '15': 'Urbanismo', '26': 'Transporte', '08': 'Assistência social', '17': 'Saneamento', '20': 'Agricultura', '13': 'Cultura', '27': 'Desporto e lazer', '01': 'Legislativo', '18': 'Gestão ambiental', '09': 'Previdência', '28': 'Encargos especiais' };

async function dcaAno(ibge, ano) {
  const [rc, de] = await Promise.all([
    get(`${SICONFI}dca?an_exercicio=${ano}&no_anexo=DCA-Anexo%20I-C&id_ente=${ibge}`),
    get(`${SICONFI}dca?an_exercicio=${ano}&no_anexo=DCA-Anexo%20I-E&id_ente=${ibge}`),
  ]);
  const pref = (it) => (it?.items || []).filter((i) => /prefeitura/i.test(i.instituicao || ''));
  const rec = {}; pref(rc).filter((i) => i.coluna === 'Receitas Brutas Realizadas').forEach((i) => {
    const k = Object.keys(RECEITAS).find((x) => i.conta.replace(/\s/g, '').startsWith(RECEITAS[x])); if (k) rec[k] = i.valor;
  });
  // deduções que reduzem as receitas (FUNDEB etc.) não entram aqui: valores brutos
  const desp = {}; let total = null;
  pref(de).filter((i) => i.coluna === 'Despesas Empenhadas').forEach((i) => {
    if (/^Despesas Exceto/i.test(i.conta)) total = i.valor;
    const m = i.conta.match(/^(\d{2}) - /); if (m) desp[m[1]] = i.valor;
  });
  if (!total && !Object.keys(rec).length) return null;
  return { ano, rec, desp, total };
}
// Últimos anos disponíveis (o Tesouro publica a DCA do ano anterior por volta de maio)
export function contasAnuais(ibge) {
  const ate = new Date().getFullYear() - 1;
  return cached(`uc-dca-${ibge}-${ate}`, 7 * D, async () => {
    const anos = [...Array(6)].map((_, i) => ate - 5 + i);
    const r = await Promise.all(anos.map((a) => dcaAno(ibge, a).catch(() => null)));
    return r.filter(Boolean);
  });
}
// Base dos mínimos constitucionais: impostos próprios + transferências constitucionais de impostos
export const baseMinimos = (rec) => ['impostos', 'fpm', 'itr', 'icms', 'ipva', 'ipi'].reduce((s, k) => s + (rec[k] || 0), 0);

/* ---------- PNCP: contratos ---------- */
const PNCP = 'https://pncp.gov.br/api/consulta/v1/contratos';
export function contratos(cnpjOrgao, desde = 2023) {
  const ate = new Date().getFullYear();
  return cached(`uc-pncp-${cnpjOrgao}-${desde}`, D, async () => {
    const out = [];
    const anos = [...Array(ate - desde + 1)].map((_, i) => desde + i);
    // um pedido por ano ao mesmo tempo: o PNCP demora ~20 s por página
    await Promise.all(anos.map(async (ano) => {
      for (let p = 1; p <= 20; p++) {
        const j = await get(`${PNCP}?dataInicial=${ano}0101&dataFinal=${ano}1231&cnpjOrgao=${cnpjOrgao}&pagina=${p}&tamanhoPagina=50`, 60000).catch(() => null);
        (j?.data || []).forEach((c) => out.push({
          id: c.numeroControlePNCP, data: c.dataAssinatura, cnpj: c.niFornecedor, fornecedor: c.nomeRazaoSocialFornecedor,
          objeto: c.objetoContrato, valor: Number(c.valorGlobal || c.valorInicial || 0), tipo: c.tipoContrato?.nome, categoria: c.categoriaProcesso?.nome,
          orgao: c.orgaoEntidade?.razaoSocial, cnpjOrgao, ano: c.anoContrato, seq: c.sequencialContrato, fim: c.dataVigenciaFim,
        }));
        if (!j?.paginasRestantes) break;
      }
    }));
    return out;
  });
}
export const linkPncp = (c) => (c.cnpjOrgao && c.ano && c.seq ? `https://pncp.gov.br/app/contratos/${c.cnpjOrgao}/${c.ano}/${c.seq}` : 'https://pncp.gov.br/app/contratos');

// CNPJ das prefeituras (cadastro de entes do Tesouro)
// (a chamada sem parâmetro falha no navegador; com id_ente o Tesouro devolve a lista inteira)
export function cnpjPrefeituras(ibge = 3550308) {
  return cached('uc-entes-cnpj', 30 * D, async () => {
    const j = await get(`${SICONFI}entes?id_ente=${ibge}`, 45000);
    return Object.fromEntries((j?.items || []).filter((e) => e.esfera === 'M').map((e) => [String(e.cod_ibge), e.cnpj]));
  });
}

/* ---------- CNPJ (Receita Federal via BrasilAPI) ---------- */
export async function consultaCnpj(cnpj) {
  const d = String(cnpj).replace(/\D/g, '');
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try { return await get(`https://brasilapi.com.br/api/cnpj/v1/${d}`, 20000); } catch (e) {
      if (/404/.test(e.message)) return null;
      await new Promise((r) => setTimeout(r, 1500 * (tentativa + 1)));
    }
  }
  return null;
}
// Resumo do que guardamos de cada empresa
export function resumoEmpresa(j) {
  if (!j) return null;
  return {
    razao: j.razao_social, fantasia: j.nome_fantasia || '', situacao: j.descricao_situacao_cadastral || '', data_situacao: j.data_situacao_cadastral,
    abertura: j.data_inicio_atividade, cnae: j.cnae_fiscal ? String(j.cnae_fiscal) : '', cnae_desc: j.cnae_fiscal_descricao || '',
    natureza: j.natureza_juridica || '', porte: j.porte || j.descricao_porte || '', capital: Number(j.capital_social || 0),
    mei: !!j.opcao_pelo_mei, simples: !!j.opcao_pelo_simples, municipio: j.municipio || '', uf: j.uf || '',
    endereco: [j.descricao_tipo_de_logradouro, j.logradouro, j.numero, j.complemento].filter(Boolean).join(' ').trim(), bairro: j.bairro || '', cep: j.cep || '',
    telefone: j.ddd_telefone_1 || '', email: j.email || '',
    socios: (j.qsa || []).map((s) => ({ nome: s.nome_socio, qualificacao: s.qualificacao_socio, desde: s.data_entrada_sociedade, faixa: s.faixa_etaria })),
  };
}

/* ---------- Ministério da Saúde: estabelecimentos (CNES) ---------- */
export function estabelecimentosSaude(ibge6) {
  return cached(`uc-cnes-${ibge6}`, 7 * D, async () => {
    const j = await get(`https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=${ibge6}&limit=100`, 45000);
    return (j?.estabelecimentos || []);
  });
}
