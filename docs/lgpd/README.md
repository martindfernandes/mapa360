# Mapa360 — adequação à LGPD

**Status: em adequação. Este conjunto é documentação interna de trabalho, não parecer jurídico nem declaração de conformidade.**

## Escopo desta rodada
- Inventário inicial dos dados tratados pela plataforma.
- Separação preliminar dos papéis de controlador e operador.
- Minutas de aviso de privacidade e termos de uso.
- Procedimentos internos para direitos dos titulares, retenção e incidentes.
- Regras de preservação estatística para benchmarking.

## Restrições técnicas e financeiras
- Desenvolvimento somente na branch `v1` e no projeto Supabase DEV `mapa360-dev` (`adelbfwfyferfqudhuka`).
- Não alterar produção, não contratar serviços e não depender de recursos pagos.
- Supabase Free (documentação consultada em 01/12/2026): até 2 projetos Free por organização, 500 MB de banco por projeto, 1 GB de Storage, 50.000 MAU e 500.000 invocações de Edge Functions; projeto pode pausar após 7 dias de baixa atividade; não há backups automáticos diários nem PITR. Recomenda-se exportação manual periódica e cópia externa protegida. A proteção contra senhas vazadas está disponível apenas no Pro ou superior. Logs de auditoria Auth e retenção de logs dependem do plano/configuração; não fixar prazo de 24h sem confirmar no painel.
- Não assumir que logs do provedor substituem os registros internos de auditoria.
- Cloudflare Pages Free (documentação consultada em 01/12/2026): 500 builds/mês, 1 build simultâneo, retenção de deploys de 30 dias (mantidos os 100 mais recentes e o deploy de produção atual), 20.000 arquivos por site e 25 MiB por arquivo. Pages Functions usam a quota Workers Free: 100.000 requisições/dia e 10 ms de CPU por invocação. Requisições a assets estáticos não consomem quota de invocações de Functions.
- Não guardar dados pessoais em tabelas públicas para facilitar o atendimento LGPD; manter dados operacionais sob o modelo de autorização existente.
- Cloudflare Pages Free: até 500 builds/mês, 1 build simultâneo, até 20.000 arquivos por site e 25 MiB por arquivo. Pages Functions consomem a quota Workers Free: 100.000 requisições/dia e 10 ms CPU por invocação. Não depender de Workers Paid, Logpush, WAF pago ou funcionalidades de plano superior.

## Documentos
1. [Inventário de dados e operações](inventario-de-dados.md)
2. [Minuta de aviso de privacidade](politica-de-privacidade-minuta.md)
3. [Minuta de termos de uso](termos-de-uso-minuta.md)
4. [Retenção, descarte e anonimização](retencao-e-descarte.md)
5. [Atendimento aos direitos dos titulares](direitos-dos-titulares.md)
6. [Resposta a incidentes](resposta-a-incidentes.md)
7. [Acordo controlador-operador — minuta](acordo-controlador-operador-minuta.md)

## Pendências que impedem publicação jurídica
- Identificar a pessoa jurídica responsável pela plataforma (razão social, CNPJ e endereço).
- Definir e validar o canal de privacidade/encarregado (e-mail ou formulário monitorado).
- Confirmar fornecedores efetivamente habilitados em DEV e produção, regiões de hospedagem e transferências internacionais aplicáveis.
- Definir base legal por finalidade, prazos de retenção e procedimento de atendimento com responsável e suplente.
- Revisão por profissional jurídico com experiência em proteção de dados.
- Publicar as versões aprovadas e registrar versão/data de ciência no cadastro.

## Decisão de produto importante
A caixa “Li e compreendi” não deve ser apresentada como consentimento genérico para todo tratamento. O aviso deve informar as finalidades e bases legais aplicáveis. Se houver tratamento que dependa de consentimento, ele precisa ser separado, específico, destacado, demonstrável e revogável.

## Limite desta entrega
Os documentos ainda não foram ligados ao cadastro público nem exibidos como política vigente. Isso é intencional: não publicar uma minuta com dados jurídicos, contato ou prazos inventados.