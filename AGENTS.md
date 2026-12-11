# UNIcidade — contexto para assistentes de código (Claude, Codex/ChatGPT)

Este projeto é desenvolvido alternando entre Claude e Codex (ChatGPT). Leia este arquivo inteiro antes de mudar qualquer coisa e, ao terminar, registre o que fez no DIÁRIO no fim deste arquivo.

## O que é
Sistema web de gestão municipal (SaaS para prefeituras). Piloto: prefeitura de Chácara-MG. Site: https://unicidade.onrender.com

## Stack
- React + Vite (JavaScript, sem TypeScript), ícones lucide-react, mapas com Leaflet.
- Banco, login e permissões: Supabase (PostgreSQL com RLS). Projeto: cvaomfmovjqrafkfzatu.
- Hospedagem: Render (site estático), com publicação automática a cada push no branch main.
- PWA instalável (public/manifest.webmanifest, public/sw.js). O app se atualiza sozinho quando muda o bundle.

## Estrutura
- src/App.jsx: menu, perfis e navegação entre módulos.
- src/pages/: telas (Hub = Visão geral, Intel = Central de inteligência, Frotas = UNIfrotas, Saude = UNIsaúde, Infra = UNInfra, Agenda = calendário e ônibus, Mapa, Auth = login, RedeFundo = fundo animado do login, Tour = tutorial).
- src/lib/api.js escolhe o adaptador: supa.js (produção, Supabase) ou demo.js (modo demonstração, dados no navegador). Os dois têm a mesma API genérica: rows(tabela, tenant_id), addRow, updateRow, delRow. Toda função nova precisa existir nos dois.
- src/lib/catalog.js: módulos, perfis e etapas.
- src/lib/cityData.js e openData.js: APIs abertas (IBGE, Open-Meteo, SICONFI, PNCP, BrasilAPI).
- supabase/schema.sql: todo o SQL do banco. Toda tabela nova precisa de RLS e de `grant select, insert, update, delete on <tabela> to authenticated`.
- tools/resumo/: geradores dos e-mails (resumo diário e News UNIcidade).

## Perfis
"geral" (prefeito e gabinete) vê tudo. Os demais (motorista, saude, infra etc.) veem só o próprio módulo. Cada cidade é um tenant com uma lista de módulos ativos.

## Regras de design
- Modo claro por padrão, com opção de escuro.
- Visual sério e profissional: ícones de linha sem cor (lucide), nada de emojis na interface.
- Linguagem simples, para servidores públicos. Telas fáceis, com poucos passos.
- Funcionar bem no celular (menu inferior em telas de até 900px).

## Regras de dados
- LGPD: dados de saúde e de cidadãos são sensíveis. Nada de vigiar pessoas. Alertas dizem "verificar", nunca acusam ninguém.
- O SIPLAN (sistema atual da prefeitura) é só leitura: nunca alterar nada lá.
- Não coloque chaves secretas no código. A chave publishable do Supabase pode ficar no front-end.

## Como trabalhar
- Antes de mudar, leia os arquivos envolvidos e siga o padrão que já existe.
- Teste com o build de demonstração (`npx vite build --mode demo`) e confira que compila sem erros.
- Se a mudança precisar de SQL, adicione-o ao fim de supabase/schema.sql e avise o Danrlei que ele precisa rodá-lo no SQL Editor do Supabase.
- Faça mudanças pequenas e explique em português o que mudou.
- Ao terminar, adicione uma linha no DIÁRIO abaixo: data, quem fez (Claude ou Codex), o que mudou e se ficou SQL pendente.

## DIÁRIO (mais recente no fim)
- 2026-11 (Claude): PWA, UNIsaúde, Central de inteligência, fontes abertas (SICONFI, PNCP, CNPJ), UNInfra simplificado (4 etapas), Agenda da cidade com ônibus da Unida, cards "em breve" de UNIdefesa e UNIcult.
- 2026-12-08 (Claude): Supabase gratuito tinha pausado por falta de uso; projeto reativado. As tarefas automáticas (resumo diário, News, verificação semanal) não existem mais e precisam ser recriadas se quiser.
- 2026-12-10 (Claude): fundo interativo de rede de partículas no login (src/pages/RedeFundo.jsx). Tutorial reativado para o Helton.

- 2026-12-11 (Codex): Íris no painel lateral e na Central de Inteligência, com Gemini para interpretar perguntas sobre indicadores por cidade, perfil e módulo. Demonstração com consultas locais. Sem SQL pendente.

- 2026-12-11 (Codex): Unity substitui Íris na interface, com esfera 3D, contexto recente, combinação de indicadores e horários da Agenda calculados no fuso de Brasília. Sem SQL pendente.
