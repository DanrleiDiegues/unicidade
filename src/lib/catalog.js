// Catálogo de módulos da plataforma. Novos módulos entram aqui e ganham uma rota em App.jsx.
export const MODULES = [
  { key: 'frotas', name: 'UNIfrotas', desc: 'Veículos, abastecimento e manutenção', icon: 'Truck', ready: true },
  { key: 'saude', name: 'UNIsaúde', desc: 'Agenda de consultas, farmácia e informativos', icon: 'HeartPulse', ready: true },
  { key: 'defesa', name: 'UNIdefesa', desc: 'Defesa Civil, áreas de risco e ocorrências', icon: 'ShieldCheck' },
  { key: 'educacao', name: 'UNIeducação', desc: 'Escolas, matrículas e merenda', icon: 'GraduationCap' },
  { key: 'infra', name: 'UNInfra', desc: 'Obras e projetos em etapas, da demanda à entrega', icon: 'Construction', ready: true },
  { key: 'financas', name: 'UNIfinanças', desc: 'Orçamento, despesas e receitas', icon: 'Landmark' },
  { key: 'cult', name: 'UNIcult', desc: 'Cultura, turismo, eventos e patrimônio da cidade', icon: 'Palette' },
  { key: 'social', name: 'UNIsocial', desc: 'Assistência social e programas', icon: 'HandHeart' },
  { key: 'mapa', name: 'UNImapa', desc: 'Mapa da cidade, prédios, clima e IBGE', icon: 'Map', ready: true },
  { key: 'ia', name: 'UNIagente', desc: 'Agente de IA sobre todos os dados', icon: 'Sparkles' },
];

// Papéis. 'geral' vê tudo da cidade; 'motorista' só registra e acompanha ocorrências no UNIfrotas.
// Novos papéis (ex.: 'saude') usam o mesmo formato: lista de módulos que podem ver.
// Perfil "geral" (prefeito, vice e assessoria do gabinete) vê tudo, inclusive os extras (Visão geral, Mapa, Cidadãos).
// Os demais perfis veem só o(s) módulo(s) UNIxxx da sua área.
export const ROLES = {
  geral: { label: 'Gabinete do prefeito', modules: ['*'] }, // prefeito, vice e assessoria
  motorista: { label: 'Motorista', modules: ['frotas'] },
  saude: { label: 'Saúde', modules: ['saude'] },
  educacao: { label: 'Educação', modules: ['educacao'] },
  infra: { label: 'Obras e infraestrutura', modules: ['infra'] },
};
export const isGeral = (role) => role === 'geral';

// Funil de manutenção: 6 etapas. Os 23 status do Frota Chácara (Django) viraram tarefas dentro delas.
export const STAGES = [
  { name: 'Solicitação', tasks: ['Formulário 01 (SMC) preenchido', 'Autorização do secretário da pasta'] },
  { name: 'Vistoria e OS', tasks: ['Formulário 03 (checklist de inspeção) preenchido', 'OS autorizada pela gestão da frota', 'Diagnóstico da oficina (serviços e peças)'] },
  { name: 'Orçamento', tasks: ['Formulário 02 (entrada, orçamento e diagnóstico) preenchido', 'Análise da comissão: necessidade, quantidades, valores e mão de obra', 'Aprovado pela comissão'] },
  { name: 'Execução', tasks: ['AF de serviço emitida', 'AF de peças emitida', 'Serviço executado (início, fim e o que foi feito)'] },
  { name: 'Recebimento', tasks: ['Formulário 02 (termo de recebimento e conferência) preenchido', 'Peças substituídas entregues', 'Relatório fotográfico (antes e depois)'] },
  { name: 'Pagamento', tasks: ['Liquidação (nota fiscal e valor)', 'Pagamento ao fornecedor'] },
];
// Tarefa marcada automaticamente quando cada formulário é concluído
export const FORM_TASK = { smc: STAGES[0].tasks[0], checklist: STAGES[1].tasks[0], oficina: STAGES[2].tasks[0], recebimento: STAGES[4].tasks[0] };

export const VEHICLE_TYPES = ['Ônibus', 'Carro do gabinete', 'Ambulância', 'Caminhão', 'Van', 'Máquina', 'Outro'];
export const VEHICLE_STATUS = { disponivel: 'Disponível', em_uso: 'Em uso', manutencao: 'Em manutenção', indisponivel: 'Indisponível', baixado: 'Baixado' };
export const MAINT_TYPES = ['Corretiva', 'Preventiva', 'Revisão', 'Troca de peça', 'Outra'];

export const canSee = (role, moduleKey) => {
  const m = ROLES[role]?.modules || [];
  return m.includes('*') || m.includes(moduleKey);
};

// UNInfra: acompanhamento simples de obras e projetos, em 4 etapas com linguagem do dia a dia.
export const INFRA_STAGES = [
  { name: 'Planejada', desc: 'Ideia aprovada, projeto e dinheiro sendo organizados' },
  { name: 'Contratando', desc: 'Licitação ou contratação da empresa' },
  { name: 'Em obra', desc: 'Obra acontecendo na rua' },
  { name: 'Concluída', desc: 'Obra entregue à população' },
];
export const INFRA_TYPES = ['Calçamento / asfalto', 'Estrada rural', 'Ponte / bueiro', 'Drenagem', 'Prédio público', 'Reforma', 'Praça / lazer', 'Iluminação', 'Saneamento', 'Projeto de desenvolvimento', 'Outro'];
export const INFRA_FONTES = ['Prefeitura', 'Emenda parlamentar', 'Governo do Estado', 'Governo Federal', 'A definir'];
