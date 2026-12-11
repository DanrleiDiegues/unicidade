export const metrics = [
  { key: 'veiculos', module: 'frotas', roles: ['geral'], table: 'vehicles', label: 'Veículos cadastrados', source: 'UNIfrotas · Veículos', question: 'Quantos veículos estão cadastrados?' },
  { key: 'disponiveis', module: 'frotas', roles: ['geral'], table: 'vehicles', filters: { status: 'disponivel' }, label: 'Veículos disponíveis', source: 'UNIfrotas · Veículos', question: 'Quantos veículos estão disponíveis?' },
  { key: 'manutencao', module: 'frotas', roles: ['geral'], table: 'vehicles', filters: { status: 'manutencao' }, label: 'Veículos em manutenção', source: 'UNIfrotas · Veículos', question: 'Quantos veículos estão em manutenção?' },
  { key: 'ordens', module: 'frotas', roles: ['geral','motorista'], table: 'orders', filters: { closed: false, cancelled: false }, label: 'Ordens de manutenção abertas', source: 'UNIfrotas · Ordens', question: 'Quantas ordens estão abertas?' },
  { key: 'unidades', module: 'saude', roles: ['geral','saude'], table: 'health_units', label: 'Unidades de saúde cadastradas', source: 'UNIsaúde · Unidades', question: 'Quantas unidades de saúde estão cadastradas?' },
  { key: 'medicamentos', module: 'saude', roles: ['geral','saude'], table: 'health_meds', label: 'Itens no cadastro de medicamentos', source: 'UNIsaúde · Farmácia', question: 'Quantos itens de medicamentos estão cadastrados?' },
  { key: 'obras', module: 'infra', roles: ['geral','infra'], table: 'infra_works', filters: { closed: false, cancelled: false }, label: 'Obras e projetos em aberto', source: 'UNInfra · Obras', question: 'Quantas obras e projetos estão em aberto?' },
  { key: 'eventos', roles: ['geral'], table: 'city_events', label: 'Eventos cadastrados', source: 'Agenda · Eventos', question: 'Quantos eventos estão cadastrados?' },
  { key: 'linhas', roles: ['geral'], table: 'bus_lines', label: 'Linhas de ônibus cadastradas', source: 'Agenda · Transporte', question: 'Quantas linhas de ônibus estão cadastradas?' }
];
export function available(role, modules = []) {
  return metrics.filter(m => m.roles.includes(role) && (!m.module || modules?.includes(m.module)));
}
export function formatCount(metric, count, role) {
  return { text: metric.label + (role === 'motorista' ? ' por você' : '') + ': ' + count.toLocaleString('pt-BR') + '.', source: metric.source, topic: metric.key };
}
export const unsupported = { text: 'Essa pergunta vai além dos indicadores disponíveis. Escolha uma das consultas sugeridas.' };

export function ajudaUnity(options) {
  if (!options.length) return { text: 'Ainda não há consultas disponíveis para este perfil.' };
  const assuntos = options.map(m => m.label.toLocaleLowerCase('pt-BR'));
  if (options.some(m => m.key === 'linhas')) assuntos.push('próximas partidas de ônibus nos dois sentidos');
  return { text: 'Posso consultar ' + assuntos.join(', ') + '. Por exemplo: “' + options[0].question + '”' };
}
