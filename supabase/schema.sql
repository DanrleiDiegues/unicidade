-- UNIcidade — esquema multi-cidade (multi-tenant) para Supabase/Postgres.
-- Um banco só para todas as cidades; cada linha carrega tenant_id e o
-- Row Level Security garante que cada usuário só vê a(s) cidade(s) dele.

create table tenants (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,              -- chacara -> chacara.unicidade.com.br
  name text not null, uf char(2) default 'MG',
  plan text not null default 'free',      -- trial | free | pro
  modules text[] not null default '{frotas}',
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text, email text unique,
  platform_admin boolean default false,   -- só você (dono da plataforma)
  welcomed boolean default false
);

create table members (
  user_id uuid references profiles on delete cascade,
  tenant_id uuid references tenants on delete cascade,
  role text not null check (role in ('geral','motorista')),  -- novos papéis entram aqui (ex.: 'saude')
  primary key (user_id, tenant_id)
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  plate text not null, model text, type text, secretaria text, year int, km int default 0,
  status text default 'disponivel'   -- disponivel | em_uso | manutencao | indisponivel | baixado
);

create table orders (               -- ocorrência / ordem de manutenção (funil de 6 etapas)
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vehicle_id uuid references vehicles on delete set null,
  title text not null, description text, priority text default 'media',
  type text default 'Corretiva', oficina text, value numeric default 0,
  closed boolean default false, cancelled boolean default false,
  stage smallint not null default 0 check (stage between 0 and 5),
  tasks jsonb not null default '[]', history jsonb not null default '[]',
  created_by uuid references profiles, created_at timestamptz default now()
);

create table fuel (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vehicle_id uuid references vehicles on delete cascade,
  liters numeric, value numeric, km int, date timestamptz default now()
);

create table moves (                -- saída e devolução de veículos
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vehicle_id uuid references vehicles on delete cascade,
  setor text, finalidade text, driver text,
  km_out int, km_in int, out_at timestamptz default now(), in_at timestamptz
);

create table outbox (               -- registro dos e-mails enviados (boas-vindas etc.)
  id uuid primary key default gen_random_uuid(),
  "to" text, subject text, kind text, at timestamptz default now()
);

create index on vehicles (tenant_id);
create index on orders (tenant_id, stage);
create index on fuel (tenant_id, date);

-- Perfil criado automaticamente a cada novo login/cadastro
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name) values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger on_auth_user after insert on auth.users for each row execute function handle_new_user();

-- Funções auxiliares usadas pelas políticas
create function is_admin() returns boolean language sql stable security definer set search_path = public as
  $$ select coalesce((select platform_admin from profiles where id = auth.uid()), false) $$;
create function role_in(t uuid) returns text language sql stable security definer set search_path = public as
  $$ select role from members where user_id = auth.uid() and tenant_id = t $$;

alter table tenants enable row level security;
alter table profiles enable row level security;
alter table members enable row level security;
alter table vehicles enable row level security;
alter table orders enable row level security;
alter table fuel enable row level security;
alter table moves enable row level security;
alter table outbox enable row level security;

create policy t_read on tenants for select using (is_admin() or role_in(id) is not null);
create policy t_admin on tenants for all using (is_admin()) with check (is_admin());
create policy p_read on profiles for select using (id = auth.uid() or is_admin()
  or exists (select 1 from members a join members b using (tenant_id) where a.user_id = auth.uid() and a.role = 'geral' and b.user_id = profiles.id));
create policy m_read on members for select using (user_id = auth.uid() or is_admin() or role_in(tenant_id) = 'geral');
create policy m_admin on members for all using (is_admin()) with check (is_admin());

-- Frota: gestão geral vê e edita tudo da cidade; motorista vê veículos e só as PRÓPRIAS ocorrências
create policy v_read on vehicles for select using (is_admin() or role_in(tenant_id) is not null);
create policy v_write on vehicles for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
create policy v_km on vehicles for update using (role_in(tenant_id) = 'motorista');
create policy o_read on orders for select using (is_admin() or role_in(tenant_id) = 'geral' or (role_in(tenant_id) = 'motorista' and created_by = auth.uid()));
create policy o_new on orders for insert with check (role_in(tenant_id) is not null and created_by = auth.uid());
create policy o_edit on orders for update using (is_admin() or role_in(tenant_id) = 'geral');
create policy f_read on fuel for select using (is_admin() or role_in(tenant_id) = 'geral');
create policy f_write on fuel for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
create policy mv_all on moves for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
create policy e_admin on outbox for select using (is_admin());

-- Cadastro grátis: cria uma cidade de teste e coloca o usuário como gestão geral
create function create_trial_city(city_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  insert into tenants (slug, name, plan, modules)
    values (substr(md5(random()::text), 1, 8), city_name || ' (teste)', 'trial', '{frotas}') returning id into t;
  insert into members (user_id, tenant_id, role) values (auth.uid(), t, 'geral');
  return t;
end $$;

-- Acesso da API (o projeto foi criado sem conceder acesso automático às tabelas)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function create_trial_city(text), is_admin(), role_in(uuid) to authenticated;

-- Dados iniciais: depois de criar as contas pelo painel do Supabase (Authentication > Users)
-- update profiles set platform_admin = true where email = 'danrlei.diegueso@gmail.com';
-- insert into tenants (slug, name, uf, modules) values ('chacara', 'Chácara', 'MG', '{frotas}');
-- insert into members select p.id, t.id, 'geral' from profiles p, tenants t
--   where p.email = 'danrlei.oliveira@estudante.ufjf.br' and t.slug = 'chacara';

-- Convites pré-aprovados (aplicado em 26/11/2026): quem se cadastrar ou for convidado com o e-mail
-- já entra na cidade com o papel certo, e não ganha cidade de teste.
create table if not exists invites (email text primary key, tenant_slug text not null, role text not null, name text);
alter table invites enable row level security;
create policy i_admin on invites for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on invites to authenticated;
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare i invites;
begin
  select * into i from invites where lower(email) = lower(new.email);
  insert into profiles (id, email, name)
    values (new.id, new.email, coalesce(i.name, new.raw_user_meta_data->>'name', split_part(new.email,'@',1)));
  if i.email is not null then
    insert into members (user_id, tenant_id, role) select new.id, t.id, i.role from tenants t where t.slug = i.tenant_slug on conflict do nothing;
  end if;
  return new;
end $$;
create or replace function create_trial_city(city_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select tenant_id into t from members where user_id = auth.uid() limit 1;
  if t is not null then return t; end if;
  insert into tenants (slug, name, plan, modules)
    values (substr(md5(random()::text), 1, 8), city_name || ' (teste)', 'trial', '{frotas}') returning id into t;
  insert into members (user_id, tenant_id, role) values (auth.uid(), t, 'geral');
  return t;
end $$;

-- Brasão da cidade (26/11/2026)
alter table tenants add column if not exists logo_url text;
update tenants set logo_url = '/logos/chacara.png' where slug = 'chacara';

-- Formulários 01, 02 e 03 dentro da ocorrência (26/11/2026)
alter table orders add column if not exists forms jsonb not null default '{}';

-- Fornecedores (lista fixa por cidade, usada na OS e no Formulário 02)
create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null, kind text, doc text, phone text,
  created_at timestamptz default now()
);
alter table suppliers enable row level security;
create policy s_read on suppliers for select using (is_admin() or role_in(tenant_id) is not null);
create policy s_write on suppliers for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
grant select, insert, update, delete on suppliers to authenticated;

-- Mapa da cidade: código IBGE e centro do município, local das ocorrências e prédios públicos
alter table tenants add column if not exists ibge text, add column if not exists lat double precision, add column if not exists lng double precision;
alter table orders add column if not exists lat double precision, add column if not exists lng double precision;
create table if not exists places (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null, kind text default 'outro', secretaria text,
  lat double precision not null, lng double precision not null,
  created_at timestamptz default now()
);
alter table places enable row level security;
create policy p_read on places for select using (is_admin() or role_in(tenant_id) is not null);
create policy p_write on places for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
grant select, insert, update, delete on places to authenticated;

-- Cidadão 360º (dados pessoais: só perfil geral; acessos registrados)
create table if not exists citizens (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  nome text not null, cpf text, nascimento date, telefone text, email text, endereco text, bairro text,
  tags text[] default '{}', notas text, created_at timestamptz default now());
create table if not exists citizen_events (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  citizen_id uuid not null references citizens on delete cascade, area text not null, titulo text not null,
  data date default current_date, detalhe text, por text, created_at timestamptz default now());
create table if not exists citizen_access (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  citizen_id uuid not null references citizens on delete cascade, user_id uuid, user_name text, at timestamptz default now());
alter table citizens enable row level security;
alter table citizen_events enable row level security;
alter table citizen_access enable row level security;
create policy c_all on citizens for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
create policy ce_all on citizen_events for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
create policy ca_read on citizen_access for select using (is_admin() or role_in(tenant_id) = 'geral');
create policy ca_ins on citizen_access for insert with check ((is_admin() or role_in(tenant_id) = 'geral') and user_id = auth.uid());
grant select, insert, update, delete on citizens, citizen_events to authenticated;
grant select, insert on citizen_access to authenticated;

-- Extras (mapa/prédios) só para o perfil geral (prefeito, vice e assessoria)
drop policy if exists p_read on places;
create policy p_read on places for select using (is_admin() or role_in(tenant_id) = 'geral');

-- Funcionários (só perfil geral). Sem CPF/salário.
create table if not exists employees (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  nome text not null, cargo text, secretaria text, vinculo text, desde date, ativo boolean default true,
  telefone text, email text, cnh_cat text, cnh_validade date, siplan_cod int, origem text, notas text,
  created_at timestamptz default now());
alter table employees enable row level security;
create policy e_all on employees for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
grant select, insert, update, delete on employees to authenticated;

-- Perfis por área (além de geral e motorista)
alter table members drop constraint if exists members_role_check;
alter table members add constraint members_role_check check (role in ('geral','motorista','saude','educacao'));

-- Sugestões de melhoria (qualquer usuário envia; só o admin da plataforma lê tudo e muda o status)
create table if not exists suggestions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants on delete set null,
  user_id uuid not null default auth.uid(), user_name text, user_email text,
  view text, tipo text default 'ideia', texto text not null,
  anexos jsonb default '[]', status text default 'nova', resposta text,
  created_at timestamptz default now());
alter table suggestions enable row level security;
create policy sg_ins on suggestions for insert to authenticated with check (user_id = auth.uid());
create policy sg_read on suggestions for select to authenticated using (user_id = auth.uid() or is_admin());
create policy sg_upd on suggestions for update to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update on suggestions to authenticated;
-- anexos: bucket privado, cada usuário grava na própria pasta; admin lê tudo
insert into storage.buckets (id, name, public, file_size_limit) values ('sugestoes', 'sugestoes', false, 8388608) on conflict (id) do nothing;
create policy sug_up on storage.objects for insert to authenticated with check (bucket_id = 'sugestoes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy sug_read on storage.objects for select to authenticated using (bucket_id = 'sugestoes' and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text));

-- Tutorial "Como usar": abre sozinho nos 2 primeiros acessos de cada usuário
alter table profiles add column if not exists tour_count int default 0;
create or replace function tour_should_show() returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update profiles set tour_count = coalesce(tour_count, 0) + 1 where id = auth.uid() and coalesce(tour_count, 0) < 2 returning tour_count into n;
  return n is not null;
end $$;
grant execute on function tour_should_show() to authenticated;

-- ===== UNIsaúde =====
-- Dados de saúde são sensíveis (LGPD): só os perfis "saude" e "geral" da cidade (e o admin) acessam.
create or replace function saude_ok(t uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select is_admin() or coalesce(role_in(t) in ('geral','saude'), false) $$;
grant execute on function saude_ok(uuid) to authenticated;

create table if not exists health_units (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  nome text not null, tipo text default 'UBS', cnes text, endereco text, telefone text, horario text,
  ativo boolean default true, created_at timestamptz default now());
create table if not exists health_pros (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  unidade_id uuid references health_units on delete set null, unidade text,
  nome text not null, especialidade text, dias int[] default '{1,2,3,4,5}', inicio text default '07:30', fim text default '11:30',
  duracao int default 20, ativo boolean default true, created_at timestamptz default now());
create table if not exists health_appts (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  pro_id uuid references health_pros on delete set null, citizen_id uuid references citizens on delete set null,
  paciente text, telefone text, data date not null, hora text not null, status text default 'agendado', motivo text, por text,
  created_at timestamptz default now());
create table if not exists health_notices (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  tipo text, titulo text not null, texto text, publico text default 'Todos', local text, inicio date, fim date,
  created_at timestamptz default now());
create table if not exists health_meds (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  nome text not null, apresentacao text, estoque int default 0, minimo int default 0, lote text, validade date,
  created_at timestamptz default now());
create table if not exists health_moves (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  med_id uuid references health_meds on delete cascade, tipo text not null, qtd int not null,
  citizen_id uuid references citizens on delete set null, paciente text, receita text, por text,
  created_at timestamptz default now());
create index if not exists health_appts_dia on health_appts (tenant_id, data);

do $$ declare t text; begin
  foreach t in array array['health_units','health_pros','health_appts','health_notices','health_meds','health_moves'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists hs_all on %I', t);
    execute format('create policy hs_all on %I for all using (saude_ok(tenant_id)) with check (saude_ok(tenant_id))', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;

-- A equipe da Saúde consulta e cadastra pacientes no Cidadão 360º e registra atendimentos só da área Saúde
drop policy if exists c_saude_read on citizens;
drop policy if exists c_saude_ins on citizens;
drop policy if exists ce_saude on citizen_events;
create policy c_saude_read on citizens for select using (role_in(tenant_id) = 'saude');
create policy c_saude_ins on citizens for insert with check (role_in(tenant_id) = 'saude');
create policy ce_saude on citizen_events for insert with check (role_in(tenant_id) = 'saude' and area = 'saude');

-- Chácara: liga o módulo e cadastra as unidades reais (CNES)
update tenants set modules = array(select distinct unnest(modules || array['saude'])) where slug = 'chacara';
insert into health_units (tenant_id, nome, tipo, cnes, endereco, telefone, horario)
select t.id, u.nome, u.tipo, u.cnes, u.endereco, u.telefone, u.horario from tenants t,
 (values ('Unidade Básica de Saúde de Chácara', 'UBS', '2141485', 'Rua Sinhô Candinho, 155 · Centro', '(32) 3277-1016', 'Seg a sex'),
         ('PSF Chácara', 'ESF / PSF', '6692168', 'Rua Valdirene Aparecida Pinto, s/n · Centro', '(32) 3277-1331', 'Seg a sex'),
         ('Centro Municipal de Fisioterapia Aurora de Almeida Bessa', 'Fisioterapia', '', 'Centro', '', 'Seg a sex'),
         ('Consultório Odontológico Pref. Nilto de Souza Bretas', 'Odontologia', '', 'Centro', '', 'Seg a sex'),
         ('Farmácia de Minas José Miguel Mansur', 'Farmácia', '', 'Centro', '', 'Seg a sex')) as u(nome, tipo, cnes, endereco, telefone, horario)
where t.slug = 'chacara' and not exists (select 1 from health_units h where h.tenant_id = t.id);

select (select count(*) from health_units) as unidades, (select modules from tenants where slug = 'chacara') as modulos;
-- ===== Central de inteligência: empresas (CNPJ) =====
-- Dados públicos da Receita Federal (via BrasilAPI), guardados por cidade. Só o gabinete (perfil geral) e o admin veem.
create table if not exists companies (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  cnpj text not null, origem text default 'manual', dados jsonb, razao text, situacao text, municipio text,
  atualizado timestamptz, created_at timestamptz default now(), unique (tenant_id, cnpj));
alter table companies enable row level security;
drop policy if exists co_all on companies;
create policy co_all on companies for all using (is_admin() or role_in(tenant_id) = 'geral') with check (is_admin() or role_in(tenant_id) = 'geral');
grant select, insert, update, delete on companies to authenticated;

-- ===== UNInfra: funil de obras e projetos de desenvolvimento =====
alter table members drop constraint if exists members_role_check;
alter table members add constraint members_role_check check (role in ('geral','motorista','saude','educacao','infra'));
create or replace function infra_ok(t uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select is_admin() or coalesce(role_in(t) in ('geral','infra'), false) $$;
grant execute on function infra_ok(uuid) to authenticated;
create table if not exists infra_works (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  numero text, titulo text not null, tipo text, secretaria text, local text, solicitante text, descricao text,
  fonte text, fonte_detalhe text, orcado numeric default 0, contratado numeric default 0, empresa text, fiscal text,
  inicio date, prazo date, prioridade text default 'media', lat double precision, lng double precision,
  stage int default 0, closed boolean default false, cancelled boolean default false,
  tasks jsonb default '[]', medicoes jsonb default '[]', history jsonb default '[]', created_at timestamptz default now());
create index if not exists infra_works_tenant on infra_works (tenant_id);
alter table infra_works enable row level security;
drop policy if exists iw_all on infra_works;
create policy iw_all on infra_works for all using (infra_ok(tenant_id)) with check (infra_ok(tenant_id));
grant select, insert, update, delete on infra_works to authenticated;
update tenants set modules = array(select distinct unnest(modules || array['infra'])) where slug = 'chacara';
select (select modules from tenants where slug = 'chacara') as modulos, (select count(*) from infra_works) as obras;
-- ===== Agenda da cidade: datas e linhas de ônibus =====
-- Todos os perfis da cidade leem; gabinete (geral) e admin editam.
create table if not exists city_events (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  titulo text not null, data date not null, fim date, tipo text default 'festa', local text, descricao text,
  recorrente boolean default false, contar_anos boolean default false, fonte text, created_at timestamptz default now());
create table if not exists bus_lines (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants on delete cascade,
  nome text not null, empresa text, origem text, destino text, telefone text, obs text, fonte text,
  horarios jsonb default '{}', created_at timestamptz default now());
do $$ declare t text; begin
  foreach t in array array['city_events','bus_lines'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists ag_read on %I', t);
    execute format('drop policy if exists ag_write on %I', t);
    execute format('create policy ag_read on %I for select using (is_admin() or role_in(tenant_id) is not null)', t);
    execute format('create policy ag_write on %I for all using (is_admin() or role_in(tenant_id) = ''geral'') with check (is_admin() or role_in(tenant_id) = ''geral'')', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop; end $$;
insert into city_events (tenant_id, titulo, data, tipo, recorrente, contar_anos, descricao, fonte)
select t.id, e.titulo, e.data::date, e.tipo, true, e.anos, e.descricao, e.fonte from tenants t, (values
  ('Aniversário de Chácara (emancipação política)', '1962-12-30', 'municipal', true, 'Lei estadual nº 2.764, de 30/12/1962, elevou Chácara a município, desmembrado de Juiz de Fora.', 'IBGE – histórico do município'),
  ('Instalação do município de Chácara', '1963-03-01', 'municipal', true, 'O município foi instalado em 1º/03/1963.', 'IBGE – histórico do município'),
  ('Dia de São Sebastião, padroeiro de Chácara', '1863-01-20', 'festa', false, 'A capela que deu origem à cidade foi erguida em 1863 sob o orago de São Sebastião. Conferir com a paróquia a programação da festa e se a data é feriado municipal.', 'IBGE – histórico do município'),
  ('Criação do distrito de Chácara', '1884-10-30', 'municipal', true, 'Lei provincial nº 3.276, de 30/10/1884, criou o distrito, então subordinado a Juiz de Fora.', 'IBGE – histórico do município'),
  ('Aniversário de Juiz de Fora', '1850-05-31', 'regiao', true, 'Cidade-polo da região. Comércio, serviços e ônibus podem ter horário especial.', 'Tribuna de Minas'),
  ('Santo Antônio (feriado em Juiz de Fora)', '2000-06-13', 'regiao', false, 'Feriado municipal em Juiz de Fora: repartições e parte do comércio de JF fecham.', 'Itatiaia – calendário de JF'),
  ('Aniversário de Minas Gerais', '1720-12-02', 'regiao', false, 'Data comemorativa estadual.', 'Calendário estadual')
) as e(titulo, data, tipo, anos, descricao, fonte)
where t.slug = 'chacara' and not exists (select 1 from city_events c where c.tenant_id = t.id);
insert into bus_lines (tenant_id, nome, empresa, origem, destino, telefone, obs, fonte, horarios)
select t.id, 'Chácara ⇄ Juiz de Fora', 'Empresa Unida Mansur', 'Chácara', 'Juiz de Fora', '(32) 2101-7200',
  'Linha mais antiga da Unida, criada em 1934. Horários publicados em agosto de 2024; confirme na rodoviária ou com a Unida antes de viajar.',
  'TMA Dicas (ago/2024) · empresaunida.com.br',
  '{"util":{"ida":["06:30","07:30","09:00","11:15","13:00","15:30","17:00","18:30"],"volta":["07:30","10:00","12:00","13:30","15:45","17:15","18:30","20:00"]},"fds":{"ida":["06:30","09:00","12:15","15:00","17:00","19:00","21:00"],"volta":["07:30","10:00","12:15","14:00","16:00","18:00","20:00"]}}'::jsonb
from tenants t where t.slug = 'chacara' and not exists (select 1 from bus_lines b where b.tenant_id = t.id);
select (select count(*) from city_events) as datas, (select count(*) from bus_lines) as linhas,
  has_table_privilege('authenticated','city_events','select') as pode_ler;
