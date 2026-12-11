// Agenda da cidade: feriados nacionais calculados (inclui os móveis, pela Páscoa), datas locais e horários de ônibus.
export const TIPOS_EVENTO = {
  feriado: 'Feriado',
  facultativo: 'Ponto facultativo',
  municipal: 'Data do município',
  regiao: 'Região',
  festa: 'Festa / evento',
  prefeitura: 'Prefeitura',
  saude: 'Saúde',
  obra: 'Obra',
};

const iso = (d) => d.toLocaleDateString('sv-SE');
const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher)
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia, 12);
}

// Feriados nacionais (Lei 662/1949, 6.802/1980, 14.759/2023) e pontos facultativos federais mais comuns
export function feriadosNacionais(ano) {
  const p = pascoa(ano);
  const fixo = (m, d, titulo, tipo = 'feriado') => ({ data: `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, titulo, tipo, fonte: 'Calendário nacional', auto: true });
  return [
    fixo(1, 1, 'Confraternização Universal'),
    { data: iso(somaDias(p, -48)), titulo: 'Carnaval', tipo: 'facultativo', fonte: 'Ponto facultativo federal', auto: true },
    { data: iso(somaDias(p, -47)), titulo: 'Carnaval', tipo: 'facultativo', fonte: 'Ponto facultativo federal', auto: true },
    { data: iso(somaDias(p, -46)), titulo: 'Quarta-feira de Cinzas (até 14h)', tipo: 'facultativo', fonte: 'Ponto facultativo federal', auto: true },
    { data: iso(somaDias(p, -2)), titulo: 'Sexta-feira Santa (Paixão de Cristo)', tipo: 'feriado', fonte: 'Calendário nacional', auto: true },
    { data: iso(p), titulo: 'Páscoa', tipo: 'municipal', fonte: 'Data religiosa', auto: true },
    fixo(4, 21, 'Tiradentes · Data Magna de Minas Gerais'),
    fixo(5, 1, 'Dia do Trabalho'),
    { data: iso(somaDias(p, 60)), titulo: 'Corpus Christi', tipo: 'facultativo', fonte: 'Ponto facultativo federal (feriado em muitos municípios)', auto: true },
    fixo(9, 7, 'Independência do Brasil'),
    fixo(10, 12, 'Nossa Senhora Aparecida'),
    fixo(10, 28, 'Dia do Servidor Público', 'facultativo'),
    fixo(11, 2, 'Finados'),
    fixo(11, 15, 'Proclamação da República'),
    fixo(11, 20, 'Dia Nacional de Zumbi e da Consciência Negra'),
    fixo(12, 24, 'Véspera de Natal (após 14h)', 'facultativo'),
    fixo(12, 25, 'Natal'),
    fixo(12, 31, 'Véspera de Ano Novo (após 14h)', 'facultativo'),
  ];
}

// Eventos guardados com "recorrente" repetem todo ano no mesmo dia e mês.
export function expandir(eventos, ano) {
  return eventos.flatMap((e) => {
    if (!e.recorrente) return [e];
    const md = String(e.data).slice(5, 10);
    const anos = ano - Number(String(e.data).slice(0, 4));
    return [ano - 1, ano, ano + 1].map((y) => ({ ...e, data: `${y}-${md}`, fim: null, anos: e.contar_anos ? anos + (y - ano) : null }));
  });
}

export const ehFeriado = (dia, eventos) => eventos.some((e) => e.data === dia && e.tipo === 'feriado');

// Grade de horários: "util" (segunda a sexta) e "fds" (sábado, domingo e feriados). ida = saindo da cidade; volta = saindo do destino.
export function tipoDia(d, eventos) {
  const w = d.getDay();
  return w === 0 || w === 6 || ehFeriado(iso(d), eventos) ? 'fds' : 'util';
}
export function proximos(linha, sentido, eventos, agora = new Date(), n = 3) {
  const out = [];
  for (let k = 0; k < 3 && out.length < n; k++) {
    const d = somaDias(agora, k); d.setHours(0, 0, 0, 0);
    const lista = linha.horarios?.[tipoDia(d, eventos)]?.[sentido] || [];
    for (const h of lista) {
      const [hh, mm] = h.split(':').map(Number); const t = new Date(d); t.setHours(hh, mm);
      if (t > agora) out.push({ hora: h, quando: t, dia: k });
      if (out.length >= n) break;
    }
  }
  return out;
}
export const faltam = (t, agora = new Date()) => {
  const m = Math.round((t - agora) / 6e4);
  return m < 60 ? `em ${m} min` : m < 24 * 60 ? `em ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : 'amanhã';
};
export const parseHoras = (txt) => [...new Set((txt.match(/\d{1,2}[:h]\d{2}/g) || []).map((h) => { const [a, b] = h.split(/[:h]/); return `${a.padStart(2, '0')}:${b}`; }))].sort();

// Dados iniciais de Chácara-MG (pesquisa em fontes públicas; a prefeitura pode corrigir e completar)
export const CHACARA_EVENTOS = [
  { titulo: 'Aniversário de Chácara (emancipação política)', data: '1962-12-30', tipo: 'municipal', recorrente: true, contar_anos: true, descricao: 'Lei estadual nº 2.764, de 30/12/1962, elevou Chácara a município, desmembrado de Juiz de Fora.', fonte: 'IBGE – histórico do município' },
  { titulo: 'Instalação do município de Chácara', data: '1963-03-01', tipo: 'municipal', recorrente: true, contar_anos: true, descricao: 'O município foi instalado em 1º/03/1963.', fonte: 'IBGE – histórico do município' },
  { titulo: 'Dia de São Sebastião, padroeiro de Chácara', data: '1863-01-20', tipo: 'festa', recorrente: true, descricao: 'A capela que deu origem à cidade foi erguida em 1863 sob o orago de São Sebastião. Conferir com a paróquia a programação da festa e se a data é feriado municipal.', fonte: 'IBGE – histórico do município' },
  { titulo: 'Criação do distrito de Chácara', data: '1884-10-30', tipo: 'municipal', recorrente: true, contar_anos: true, descricao: 'Lei provincial nº 3.276, de 30/10/1884, criou o distrito, então subordinado a Juiz de Fora.', fonte: 'IBGE – histórico do município' },
  { titulo: 'Aniversário de Juiz de Fora', data: '1850-05-31', tipo: 'regiao', recorrente: true, contar_anos: true, descricao: 'Cidade-polo da região. Comércio, serviços e ônibus podem ter horário especial.', fonte: 'Tribuna de Minas' },
  { titulo: 'Santo Antônio (feriado em Juiz de Fora)', data: '2000-06-13', tipo: 'regiao', recorrente: true, descricao: 'Feriado municipal em Juiz de Fora: repartições e parte do comércio de JF fecham.', fonte: 'Itatiaia – calendário de JF' },
  { titulo: 'Aniversário de Minas Gerais', data: '1720-12-02', tipo: 'regiao', recorrente: true, descricao: 'Data comemorativa estadual.', fonte: 'Calendário estadual' },
];

export const CHACARA_ONIBUS = {
  nome: 'Chácara ⇄ Juiz de Fora', empresa: 'Empresa Unida Mansur', origem: 'Chácara', destino: 'Juiz de Fora', telefone: '(32) 2101-7200',
  obs: 'Linha mais antiga da Unida, criada em 1934. Horários publicados em agosto de 2024; confirme na rodoviária ou com a Unida antes de viajar.',
  fonte: 'TMA Dicas (ago/2024) · empresaunida.com.br',
  horarios: {
    util: { ida: ['06:30', '07:30', '09:00', '11:15', '13:00', '15:30', '17:00', '18:30'], volta: ['07:30', '10:00', '12:00', '13:30', '15:45', '17:15', '18:30', '20:00'] },
    fds: { ida: ['06:30', '09:00', '12:15', '15:00', '17:00', '19:00', '21:00'], volta: ['07:30', '10:00', '12:15', '14:00', '16:00', '18:00', '20:00'] },
  },
};

// Mesma grade da Agenda, inclusive quando a função roda em um servidor UTC.
export function partidasUnity(linhas, eventos, instante = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(instante).map(p => [p.type, p.value]));
  const agora = new Date(+partes.year, +partes.month - 1, +partes.day, +partes.hour, +partes.minute);
  const ano = agora.getFullYear();
  const calendario = [...feriadosNacionais(ano), ...feriadosNacionais(ano + 1), ...expandir(eventos, ano)];
  return linhas.flatMap(linha => ['ida', 'volta'].flatMap(sentido => {
    const origem = sentido === 'ida' ? linha.origem : linha.destino;
    const destino = sentido === 'ida' ? linha.destino : linha.origem;
    return proximos(linha, sentido, calendario, agora, 3).map(p => ({
      origem, destino, sentido, data: iso(p.quando), hora: p.hora, dia: p.dia
    }));
  })).sort((a,b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));
}
