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
- Supabase Free: projeto com 500 MB de banco, sem backups automáticos, pausa após uma semana de inatividade e logs de auditoria do Auth por 24 horas; limites devem ser conferidos no painel e na página oficial antes de decisões operacionais. O plano também não oferece backups automáticos/PITR.
- Não assumir que logs do provedor substituem os registros internos de auditoria.
- Não guardar dados pessoais em tabelas públicas para facilitar o atendimento LGPD; manter dados operacionais sob o modelo de autorização existente.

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