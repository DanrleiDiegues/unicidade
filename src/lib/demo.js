import { available, formatCount, unsupported, ajudaUnity } from '../../supabase/functions/iris/metrics';
// Adaptador de DEMONSTRAÇÃO: guarda tudo no navegador (localStorage).
// Tem as mesmas funções do adaptador Supabase (supa.js), então as telas não mudam.
import { STAGES } from './catalog';
import { CHACARA_EVENTOS, CHACARA_ONIBUS, partidasUnity } from './agenda';

const KEY = 'unicidade-demo-v14';
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();
const daysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();
export const DEMO_PASSWORD = 'unicidade';

const tasksFor = (stage) =>
  STAGES.flatMap((s, i) => s.tasks.map((label) => ({ id: uid(), stage: i, label, done: i < stage || stage === 5 })));

function seedFleet(db, tenant_id, driverId) {
  const cars = [
    ['RTQ-4F21', 'Fiat Strada 1.3', 'Outro', 'Obras', 48210],
    ['QMZ-8B10', 'VW Virtus', 'Carro do gabinete', 'Gabinete', 91540],
    ['SAB-2C77', 'Mercedes Sprinter', 'Ambulância', 'Saúde', 133800],
    ['RTA-0E55', 'Iveco Ônibus Escolar', 'Ônibus', 'Educação', 210330],
    ['PYX-6D43', 'Renault Master', 'Van', 'Saúde', 76020],
    ['QOP-9A12', 'Caminhão Basculante VW', 'Caminhão', 'Obras', 158700],
  ].map(([plate, model, type, secretaria, km], i) => ({
    id: uid(), tenant_id, plate, model, type, secretaria, km, year: 2016 + (i % 8), status: 'disponivel',
  }));
  db.vehicles.push(...cars);
  const orders = [
    [2, 'Barulho na suspensão dianteira', 'alta', 3, 2],
    [3, 'Freio traseiro baixo', 'alta', 1, 5],
    [0, 'Troca de óleo e filtros (10 mil km)', 'baixa', 5, 9],
    [5, 'Pneu dianteiro furado', 'media', 0, 0],
    [1, 'Ar-condicionado não gela', 'baixa', 2, 4],
    [4, 'Revisão do sistema elétrico', 'media', 5, 14],
  ];
  orders.forEach(([v, title, priority, stage, d]) => {
    const car = cars[v];
    const closed = stage === 5;
    if (!closed) car.status = 'manutencao';
    db.orders.push({
      id: uid(), tenant_id, vehicle_id: car.id, title, description: '', priority, stage, closed, type: 'Corretiva', oficina: '', value: 0,
      tasks: tasksFor(stage), created_by: driverId, created_at: daysAgo(d), lat: [-21.655, -21.690, null, -21.700, -21.664, null][v] ?? null, lng: [-43.248, -43.205, null, -43.262, -43.190, null][v] ?? null,
      history: [{ at: daysAgo(d), text: 'Ocorrência registrada' }],
    });
  });
  db.moves.push({ id: uid(), tenant_id, vehicle_id: cars[0].id, setor: 'Obras', finalidade: 'Visita às obras da praça', driver: 'José Motorista', km_out: 48100, km_in: 48210, out_at: daysAgo(2), in_at: daysAgo(2) });
  for (let m = 0; m < 6; m++)
    cars.forEach((c, i) =>
      db.fuel.push({ id: uid(), tenant_id, vehicle_id: c.id, liters: 40 + ((i * 7 + m * 13) % 60),
        value: 0, date: daysAgo(m * 30 + i) }));
  db.fuel.forEach((f) => (f.value = f.value || Math.round(f.liters * 6.1)));
}

function seedCitizens(db, tenant_id) {
  const P = [
    ['Maria Aparecida Souza (exemplo)', '1951-03-14', 'Centro', ['Idoso', 'Programa social'], [['saude', 'Consulta de rotina na UBS', 6], ['transporte', 'Transporte para exame em Juiz de Fora', 20], ['social', 'Visita domiciliar do CRAS', 45]]],
    ['João Pedro Lima (exemplo)', '2014-08-02', 'Recanto das Cachoeiras', ['Criança', 'Estudante'], [['educacao', 'Matrícula no 6º ano', 290], ['transporte', 'Inscrito no transporte escolar', 280], ['saude', 'Vacinação em dia', 60]]],
    ['Ana Clara Ribeiro (exemplo)', '1993-11-21', 'Zona rural', ['Gestante', 'Zona rural'], [['saude', 'Pré-natal · 3ª consulta', 3], ['ouvidoria', 'Pedido de melhoria na estrada vicinal', 15], ['tributos', 'Emissão de guia de ITR', 120]]],
  ];
  P.forEach(([nome, nascimento, bairro, tags, ev], i) => {
    const c = { id: uid(), tenant_id, nome, nascimento, bairro, tags, cpf: `000${i + 1}23456789`.slice(0, 11), telefone: '(32) 9 0000-000' + i, email: '', endereco: '', notas: 'Cadastro fictício para demonstração.', created_at: now() };
    db.citizens.push(c);
    ev.forEach(([area, titulo, d]) => db.cevents.push({ id: uid(), tenant_id, citizen_id: c.id, area, titulo, data: daysAgo(d).slice(0, 10), detalhe: '', por: 'Equipe (exemplo)' }));
  });
}

// Unidades reais de Chácara (CNES / Governo de Minas). Horários e telefones conferir com a Secretaria de Saúde.
export const HEALTH_UNITS_CHACARA = [
  { nome: 'Unidade Básica de Saúde de Chácara', tipo: 'UBS', cnes: '2141485', endereco: 'Rua Sinhô Candinho, 155 · Centro', telefone: '(32) 3277-1016', horario: 'Seg a sex, 7h às 16h' },
  { nome: 'PSF Chácara', tipo: 'ESF / PSF', cnes: '6692168', endereco: 'Rua Valdirene Aparecida Pinto, s/n · Centro', telefone: '(32) 3277-1331', horario: 'Seg a sex, 7h às 16h' },
  { nome: 'Centro Municipal de Fisioterapia Aurora de Almeida Bessa', tipo: 'Fisioterapia', cnes: '', endereco: 'Centro', telefone: '', horario: 'Seg a sex' },
  { nome: 'Consultório Odontológico Pref. Nilto de Souza Bretas', tipo: 'Odontologia', cnes: '', endereco: 'Centro', telefone: '', horario: 'Seg a sex' },
  { nome: 'Farmácia de Minas José Miguel Mansur', tipo: 'Farmácia', cnes: '', endereco: 'Centro', telefone: '', horario: 'Seg a sex' },
];


// Obras de exemplo do UNInfra (fictícias, marcadas como exemplo). Etapas: 0 Planejada, 1 Contratando, 2 Em obra, 3 Concluída
const INFRA_EXEMPLOS = [
  // titulo, tipo, local, fonte, valor, etapa, prazo (dias a partir de hoje), lat, lng, atualizações [texto, %, dias atrás]
  ['Calçamento da Rua São José (exemplo)', 'Calçamento / asfalto', 'Centro', 'Emenda parlamentar', 452300, 2, 45, -21.6736, -43.2228, [['Base e sub-base prontas', 25, 40], ['Começou o assentamento dos bloquetes', 46, 6]]],
  ['Reforma da Escola Municipal (exemplo)', 'Reforma', 'Centro', 'Governo do Estado', 310000, 1, 120, -21.6748, -43.2250, []],
  ['Ponte da estrada do Barreiro (exemplo)', 'Ponte / bueiro', 'Zona rural', 'Prefeitura', 220000, 0, 200, -21.6835, -43.2120, []],
  ['Drenagem da Rua das Flores (exemplo)', 'Drenagem', 'Bairro Novo', 'A definir', 150000, 0, null, -21.6700, -43.2180, []],
  ['Praça e academia ao ar livre (exemplo)', 'Praça / lazer', 'Centro', 'Governo Federal', 260000, 1, 240, -21.6722, -43.2199, []],
  ['Iluminação LED na avenida (exemplo)', 'Iluminação', 'Avenida principal', 'Prefeitura', 91000, 2, -10, -21.6760, -43.2210, [['Postes da primeira quadra trocados', 40, 50]]],
  ['Cascalhamento de estradas rurais (exemplo)', 'Estrada rural', 'Zona rural', 'Prefeitura', 127500, 3, 20, -21.6880, -43.2290, [['Metade das estradas pronta', 50, 70]]],
  ['Distrito industrial (exemplo)', 'Projeto de desenvolvimento', 'Saída para Juiz de Fora', 'A definir', 0, 0, null, -21.6650, -43.2150, []],
];
function seedInfra(db, tenant_id) {
  const nomes = ['Planejada', 'Contratando', 'Em obra', 'Concluída'];
  INFRA_EXEMPLOS.forEach(([titulo, tipo, local, fonte, orcado, stage, prazo, lat, lng, us], i) => {
    const history = [{ at: daysAgo(90 - i * 5), text: 'Obra cadastrada como Planejada', by: 'Equipe (exemplo)' }];
    for (let k = 1; k <= stage; k++) history.push({ at: daysAgo(80 - k * 20 - i), text: `Etapa: ${nomes[k]}`, by: 'Equipe (exemplo)' });
    const medicoes = us.map(([texto, pct, d], j) => ({ id: `u${i}${j}`, at: daysAgo(d), data: daysAgo(d).slice(0, 10), texto, pct }));
    db.infra_works.push({ id: uid(), tenant_id, titulo, tipo, local, fonte, orcado, stage, prazo: prazo == null ? null : daysAgo(-prazo).slice(0, 10), lat, lng,
      empresa: stage >= 2 ? 'Construtora Exemplo Ltda' : '', closed: stage === 3, cancelled: false, tasks: [], medicoes, history, created_at: daysAgo(90 - i * 5) });
  });
}

function seedHealth(db, tenant_id) {
  const t = new Date(); while ([0, 6].includes(t.getDay())) t.setDate(t.getDate() + 1); // próximo dia útil
  const today = t.toLocaleDateString('sv-SE');
  const units = HEALTH_UNITS_CHACARA.map((u) => ({ id: uid(), tenant_id, ativo: true, ...u }));
  db.health_units.push(...units);
  const U = (tipo) => units.find((u) => u.tipo === tipo);
  const pros = [
    ['Dra. Ana Lúcia (exemplo)', 'Clínico geral', U('UBS'), [1, 2, 3, 4, 5], '07:30', '11:30', 20],
    ['Dr. Paulo Mendes (exemplo)', 'Pediatria', U('UBS'), [2, 4], '13:00', '16:00', 30],
    ['Enf. Maria (exemplo)', 'Enfermagem / pré-natal', U('ESF / PSF'), [1, 2, 3, 4, 5], '08:00', '11:00', 30],
    ['Dra. Júlia Costa (exemplo)', 'Odontologia', U('Odontologia'), [1, 2, 3, 4, 5], '08:00', '11:00', 30],
    ['Dr. Rafael Lima (exemplo)', 'Fisioterapia', U('Fisioterapia'), [1, 2, 3, 4, 5], '07:00', '11:00', 40],
  ].map(([nome, especialidade, u, dias, inicio, fim, duracao]) => ({ id: uid(), tenant_id, nome, especialidade, unidade_id: u.id, unidade: u.nome, dias, inicio, fim, duracao, ativo: true }));
  db.health_pros.push(...pros);
  const cs = db.citizens.filter((c) => c.tenant_id === tenant_id);
  [[0, 0, '07:30', 'atendido', 'Renovação de receita'], [2, 2, '08:00', 'confirmado', 'Pré-natal'], [0, 0, '07:50', 'agendado', 'Pressão alta'], [1, 3, '08:30', 'agendado', 'Revisão']]
    .forEach(([c, p, hora, status, motivo]) => db.health_appts.push({ id: uid(), tenant_id, pro_id: pros[p].id, citizen_id: cs[c]?.id, paciente: cs[c]?.nome, telefone: cs[c]?.telefone, data: today, hora, status, motivo, created_at: now() }));
  [['Campanha', 'Vacinação contra a gripe', 'Idosos, gestantes e crianças de 6 meses a 5 anos já podem se vacinar na UBS Central. Leve o cartão de vacina e um documento com foto.', 'Idoso', -3, 25, 'Unidade Básica de Saúde de Chácara'],
   ['Horário', 'Farmácia municipal com novo horário', 'A partir desta semana a farmácia municipal abre de segunda a sexta, das 7h às 16h, sem fechar no almoço.', 'Todos', -1, 30, 'Farmácia de Minas José Miguel Mansur'],
   ['Mutirão', 'Mutirão de saúde da mulher', 'Exames preventivos e orientações no sábado, das 8h às 12h. Não precisa agendar.', 'Todos', 4, 5, 'PSF Chácara']]
    .forEach(([tipo, titulo, texto, publico, a, b, local]) => db.health_notices.push({ id: uid(), tenant_id, tipo, titulo, texto, publico, inicio: daysAgo(-a).slice(0, 10), fim: daysAgo(-b).slice(0, 10), local, created_at: now() }));
  [['Losartana 50 mg', 'comprimido', 1240, 300, 210], ['Metformina 850 mg', 'comprimido', 180, 400, 160], ['Dipirona 500 mg', 'comprimido', 860, 200, 40],
   ['Amoxicilina 500 mg', 'cápsula', 96, 100, 75], ['Sinvastatina 20 mg', 'comprimido', 520, 150, 300], ['Sulfato ferroso 40 mg', 'comprimido', 340, 100, 25]]
    .forEach(([nome, apresentacao, estoque, minimo, d]) => db.health_meds.push({ id: uid(), tenant_id, nome, apresentacao, estoque, minimo, validade: daysAgo(-d).slice(0, 10), lote: 'L' + (1000 + estoque) }));
  const m0 = db.health_meds.find((m) => m.tenant_id === tenant_id);
  db.health_moves.push({ id: uid(), tenant_id, med_id: m0.id, tipo: 'saida', qtd: 60, citizen_id: cs[0]?.id, paciente: cs[0]?.nome, receita: 'Receita 0231 · Dra. Ana Lúcia', por: 'Equipe (exemplo)', created_at: daysAgo(12) });
}

function seed() {
  const db = { users: [], tenants: [], members: [], vehicles: [], orders: [], fuel: [], outbox: [], moves: [], suppliers: [], places: [], citizens: [], cevents: [], caccess: [], employees: [], suggestions: [], health_units: [], health_pros: [], health_appts: [], health_notices: [], health_meds: [], health_moves: [], infra_works: [], city_events: [], bus_lines: [] };
  const admin = { id: uid(), name: 'Danrlei Diegues', email: 'danrlei.diegueso@gmail.com', platform_admin: true, welcomed: true };
  const gestor = { id: uid(), name: 'Danrlei Oliveira', email: 'danrlei.oliveira@estudante.ufjf.br', welcomed: false };
  const motorista = { id: uid(), name: 'José Motorista', email: 'motorista@chacara.demo', welcomed: false };
  const helton = { id: uid(), name: 'Helton Diegues', email: 'heltondiegues@gmail.com', password: 'heltonchacara', welcomed: false };
  const enfermeira = { id: uid(), name: 'Maria Enfermeira', email: 'saude@chacara.demo', welcomed: false };
  const engenheiro = { id: uid(), name: 'Paulo Engenheiro', email: 'obras@chacara.demo', welcomed: false };
  db.users.push(admin, gestor, motorista, helton, enfermeira, engenheiro);
  const chacara = { id: uid(), slug: 'chacara', name: 'Chácara', uf: 'MG', logo_url: './logos/chacara.png', ibge: '3115904', lat: -21.6728, lng: -43.2207, plan: 'free', modules: ['frotas', 'mapa', 'saude', 'infra'], created_at: now() };
  db.tenants.push(chacara);
  db.members.push({ user_id: helton.id, tenant_id: chacara.id, role: 'geral' }, { user_id: gestor.id, tenant_id: chacara.id, role: 'geral' }, { user_id: motorista.id, tenant_id: chacara.id, role: 'motorista' }, { user_id: enfermeira.id, tenant_id: chacara.id, role: 'saude' }, { user_id: engenheiro.id, tenant_id: chacara.id, role: 'infra' });
  seedFleet(db, chacara.id, motorista.id);
  [['Prefeitura Municipal (exemplo)', 'prefeitura', 'Gabinete', -21.6731, -43.2216], ['UBS Central (exemplo)', 'saude', 'Saúde', -21.6712, -43.2242],
    ['Escola Municipal (exemplo)', 'educacao', 'Educação', -21.6748, -43.2250], ['Garagem da frota (exemplo)', 'garagem', '', -21.6766, -43.2172],
    ['Pátio de obras (exemplo)', 'obras', 'Obras', -21.6790, -43.2195]]
    .forEach(([name, kind, secretaria, lat, lng]) => db.places.push({ id: uid(), tenant_id: chacara.id, name, kind, secretaria, lat, lng }));
  seedCitizens(db, chacara.id);
  seedHealth(db, chacara.id);
  seedInfra(db, chacara.id);
  CHACARA_EVENTOS.forEach((e) => db.city_events.push({ id: uid(), tenant_id: chacara.id, ...e, created_at: now() }));
  db.bus_lines.push({ id: uid(), tenant_id: chacara.id, ...CHACARA_ONIBUS, created_at: now() });
  [['José Motorista', 'Motorista', 'Obras e Serviços Urbanos', 'Efetivo', '2019-03-01', 'D', 40], ['Prefeito (exemplo)', 'Prefeito Municipal', 'Gabinete', 'Agente político', '2025-01-01', 'B', 900],
   ['Maria Enfermeira (exemplo)', 'Enfermeiro(a)', 'Saúde', 'Efetivo', '2016-05-10', 'B', 400], ['Carlos Operador (exemplo)', '', 'Obras e Serviços Urbanos', 'Contratado', '2024-07-01', 'E', -10]]
    .forEach(([nome, cargo, secretaria, vinculo, desde, cnh_cat, d]) => db.employees.push({ id: uid(), tenant_id: chacara.id, nome, cargo, secretaria, vinculo, desde, ativo: true, cnh_cat, cnh_validade: daysAgo(-d).slice(0, 10), origem: 'Exemplo' }));
  [['Auto Elétrica Chácara (exemplo)', 'Auto elétrica'], ['Mecânica Diesel São João (exemplo)', 'Oficina mecânica'], ['Concessionária VW Juiz de Fora (exemplo)', 'Concessionária']]
    .forEach(([name, kind]) => db.suppliers.push({ id: uid(), tenant_id: chacara.id, name, kind, doc: '', phone: '' }));
  return db;
}

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } };
let db = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* sem storage */ } };
let current = null;
try { current = sessionStorage.getItem(KEY + '-me'); } catch { /* ignore */ }

function welcome(user, tenantName) {
  db.outbox.unshift({
    id: uid(), at: now(), to: user.email,
    subject: `Bem-vindo(a) ao UNIcidade${tenantName ? ' — ' + tenantName : ''}`,
    body: `Olá, ${user.name}! Sua conta no UNIcidade está pronta. Acesse a plataforma e conheça os módulos da sua cidade.`,
  });
}

function sessionOf(id) {
  const user = db.users.find((u) => u.id === id);
  if (!user) return null;
  const memberships = db.members.filter((m) => m.user_id === id)
    .map((m) => ({ ...m, tenant: db.tenants.find((t) => t.id === m.tenant_id) }));
  return { user, memberships };
}

export const demo = {
  mode: 'demo',
  async askIris(tenantId, question) {
    const session = await this.session();
    const role = session?.user.platform_admin ? 'geral' : session?.memberships.find(m => m.tenant_id === tenantId)?.role;
    const city = db.tenants.find(t => t.id === tenantId);
    if (!role || !city) throw new Error('Cidade indisponível.');
    const normalize = s => s.toLocaleLowerCase('pt-BR').replace(/[?!.,]/g,'').trim();
    const options = available(role, city.modules);
    if (/ajud|pode responder|pode fazer|pode consultar/i.test(question)) return ajudaUnity(options);
    if (role === 'geral' && /(?:próxim|proxim).*ônibus/i.test(question)) {
      const partidas = partidasUnity(await this.rows('bus_lines', tenantId), await this.rows('city_events', tenantId));
      const p = partidas[0];
      return { text: p ? 'A próxima saída prevista é ' + p.data + ' às ' + p.hora + ', de ' + p.origem + ' para ' + p.destino + '.' : 'A Agenda não tem partidas previstas para os próximos dias.', source:'Agenda · Transporte' };
    }
    const metric = options.find(m => normalize(m.question) === normalize(question) || normalize(m.label) === normalize(question));
    if (!metric) return unsupported;
    const rows = (db[metric.table] || []).filter(r => r.tenant_id === tenantId && (role !== 'motorista' || r.created_by === session.user.id));
    return formatCount(metric,rows.filter(r => Object.entries(metric.filters || {}).every(([field,value]) => (r[field] ?? (value === false ? false : undefined)) === value)).length,role);
  },
  needsPassword: false,
  async setPassword() {},
  async resetPassword() {},
  async session() { return current ? sessionOf(current) : null; },
  async signIn(email, password) {
    const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || password !== (u.password || DEMO_PASSWORD)) throw new Error('E-mail ou senha inválidos.');
    let sent = false;
    if (!u.welcomed) { welcome(u); u.welcomed = true; sent = true; save(); }
    current = u.id; try { sessionStorage.setItem(KEY + '-me', u.id); } catch { /* ignore */ }
    return { ...sessionOf(u.id), welcomeSent: sent };
  },
  async signOut() { current = null; try { sessionStorage.removeItem(KEY + '-me'); } catch { /* ignore */ } },
  async signUp({ name, email, city }) {
    if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) throw new Error('Este e-mail já tem conta.');
    const u = { id: uid(), name, email, welcomed: true };
    const t = { id: uid(), slug: uid(), name: `${city || 'Minha cidade'} (teste)`, uf: 'MG', plan: 'trial', modules: ['frotas', 'mapa'], created_at: now() };
    db.users.push(u); db.tenants.push(t); db.members.push({ user_id: u.id, tenant_id: t.id, role: 'geral' });
    seedFleet(db, t.id, u.id); welcome(u, t.name); save();
    current = u.id; try { sessionStorage.setItem(KEY + '-me', u.id); } catch { /* ignore */ }
    return { ...sessionOf(u.id), welcomeSent: true };
  },
  // Administração da plataforma
  async tenants() { return db.tenants.map((t) => ({ ...t, users: db.members.filter((m) => m.tenant_id === t.id).length })); },
  async createTenant({ name, slug, uf, modules, ibge = null, lat = null, lng = null, logo_url = null }) {
    if (db.tenants.some((t) => t.slug === slug)) throw new Error('Já existe uma cidade com esse endereço.');
    const t = { id: uid(), name, slug, uf, plan: 'free', modules, ibge, lat, lng, logo_url, created_at: now() }; db.tenants.push(t); save(); return t;
  },
  async updateTenant(id, patch) { Object.assign(db.tenants.find((t) => t.id === id), patch); save(); },
  async members(tenant_id) {
    return db.members.filter((m) => !tenant_id || m.tenant_id === tenant_id)
      .map((m) => ({ ...m, user: db.users.find((u) => u.id === m.user_id), tenant: db.tenants.find((t) => t.id === m.tenant_id) }));
  },
  async invite({ name, email, tenant_id, role }) {
    let u = db.users.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!u) { u = { id: uid(), name, email, welcomed: true }; db.users.push(u); }
    if (db.members.some((m) => m.user_id === u.id && m.tenant_id === tenant_id)) throw new Error('Usuário já está nessa cidade.');
    db.members.push({ user_id: u.id, tenant_id, role });
    welcome(u, db.tenants.find((t) => t.id === tenant_id)?.name); save();
  },
  async outbox() { return db.outbox; },
  // UNIfrotas
  async vehicles(tenant_id) { return db.vehicles.filter((v) => v.tenant_id === tenant_id); },
  async addVehicle(v) { const x = { id: uid(), status: 'disponivel', ...v }; db.vehicles.push(x); save(); return x; },
  async orders(tenant_id, onlyUser) {
    return db.orders.filter((o) => o.tenant_id === tenant_id && (!onlyUser || o.created_by === onlyUser))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async createOrder({ tenant_id, vehicle_id, title, description, priority, km, by, type = 'Corretiva', forms = {}, lat = null, lng = null }) {
    const o = { id: uid(), tenant_id, vehicle_id, title, description, priority, type, forms, lat, lng, oficina: '', value: 0, closed: false, stage: 0, tasks: tasksFor(0),
      created_by: by, created_at: now(), history: [{ at: now(), text: `Ocorrência registrada${km ? ` (km ${km})` : ''}` }] };
    db.orders.push(o);
    const v = db.vehicles.find((x) => x.id === vehicle_id); if (v) { v.status = 'manutencao'; if (km) v.km = Number(km); }
    save(); return o;
  },
  async updateOrder(id, patch, note) {
    const o = db.orders.find((x) => x.id === id); Object.assign(o, patch);
    if (note) o.history.push({ at: now(), text: note });
    const v = db.vehicles.find((x) => x.id === o.vehicle_id);
    if (v) v.status = db.orders.some((x) => x.vehicle_id === v.id && !x.closed) ? 'manutencao' : 'disponivel';
    save(); return o;
  },
  // Movimentações (saída e devolução de veículos)
  async moves(tenant_id) { return db.moves.filter((m) => m.tenant_id === tenant_id).sort((a, b) => b.out_at.localeCompare(a.out_at)); },
  async checkout(m) {
    db.moves.push({ id: uid(), ...m, km_out: Number(m.km_out), out_at: now(), in_at: null, km_in: null });
    const v = db.vehicles.find((x) => x.id === m.vehicle_id); if (v) v.status = 'em_uso';
    save();
  },
  async checkin(id, km_in) {
    const m = db.moves.find((x) => x.id === id); Object.assign(m, { km_in: Number(km_in), in_at: now() });
    const v = db.vehicles.find((x) => x.id === m.vehicle_id); if (v) { v.status = 'disponivel'; v.km = Math.max(v.km, Number(km_in)); }
    save();
  },
  async tourShouldShow() { const u = db.users.find((x) => x.id === current); if (!u) return false; u.tour = (u.tour || 0) + 1; save(); return u.tour <= 2; },
  async addSuggestion(row, files = []) {
    const toUrl = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
    const anexos = [];
    for (const f of files) { const url = f.size < 900000 ? await toUrl(f) : null; anexos.push({ name: f.name, type: f.type, size: f.size, url }); }
    const x = { id: uid(), user_id: current, status: 'nova', created_at: now(), anexos, ...row };
    (db.suggestions ||= []).push(x); save(); return x;
  },
  async mySuggestions() { return (db.suggestions || []).filter((x) => x.user_id === current).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  async suggestions() {
    return (db.suggestions || []).map((x) => ({ ...x, tenant_name: db.tenants.find((t) => t.id === x.tenant_id)?.name,
      anexos: (x.anexos || []).map((a) => ({ ...a, preview: a.type?.startsWith('image/') ? a.url : null })) })).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async updateSuggestion(id, patch) { Object.assign(db.suggestions.find((x) => x.id === id), patch); save(); },
  async suggestionFileUrl(a) { return a.url || null; },
  // Genérico (UNIsaúde e próximos módulos): listar, inserir, alterar e apagar linhas de uma tabela
  async rows(table, tenant_id) { return (db[table] ||= []).filter((x) => x.tenant_id === tenant_id); },
  async addRow(table, x) { const r = { id: uid(), created_at: now(), ...x }; (db[table] ||= []).push(r); save(); return r; },
  async updateRow(table, id, patch) { const r = (db[table] || []).find((x) => x.id === id); Object.assign(r, patch); save(); return r; },
  async delRow(table, id) { db[table] = (db[table] || []).filter((x) => x.id !== id); save(); },
  async employees(tenant_id) { return (db.employees || []).filter((x) => x.tenant_id === tenant_id).sort((a, b) => a.nome.localeCompare(b.nome)); },
  async addEmployee(x) { const e = { id: uid(), ...x }; (db.employees ||= []).push(e); save(); return e; },
  async updateEmployee(id, patch) { Object.assign(db.employees.find((x) => x.id === id), patch); save(); },
  async citizens(tenant_id) { return (db.citizens || []).filter((x) => x.tenant_id === tenant_id).sort((a, b) => a.nome.localeCompare(b.nome)); },
  async addCitizen(x) { const c = { id: uid(), created_at: now(), ...x }; (db.citizens ||= []).push(c); save(); return c; },
  async citizenEvents(citizen_id) { return (db.cevents || []).filter((x) => x.citizen_id === citizen_id).sort((a, b) => b.data.localeCompare(a.data)); },
  async addCitizenEvent(x) { const e = { id: uid(), ...x }; (db.cevents ||= []).push(e); save(); return e; },
  async logCitizenAccess(x) { (db.caccess ||= []).push({ id: uid(), at: now(), ...x }); save(); },
  async citizenAccess(citizen_id) { return (db.caccess || []).filter((x) => x.citizen_id === citizen_id).sort((a, b) => b.at.localeCompare(a.at)); },
  async places(tenant_id) { return (db.places || []).filter((x) => x.tenant_id === tenant_id); },
  async addPlace(x) { const p = { id: uid(), ...x }; (db.places ||= []).push(p); save(); return p; },
  async updatePlace(id, patch) { Object.assign(db.places.find((x) => x.id === id), patch); save(); },
  async suppliers(tenant_id) { return (db.suppliers || []).filter((x) => x.tenant_id === tenant_id).sort((a, b) => a.name.localeCompare(b.name)); },
  async addSupplier(x) { const s = { id: uid(), ...x }; (db.suppliers ||= []).push(s); save(); return s; },
  async fuel(tenant_id) { return db.fuel.filter((f) => f.tenant_id === tenant_id); },
  async reset() { db = seed(); save(); },
};
