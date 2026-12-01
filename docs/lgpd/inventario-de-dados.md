# Inventário inicial de dados — Mapeamento 360

**Versão de trabalho: 2026-12-01 · Ambiente avaliado: DEV**

Este inventário deriva da estrutura atual do banco e dos fluxos de aplicação. Deve ser confirmado com o responsável pelo produto e com as configurações reais de cada fornecedor.

| Grupo | Dados identificados | Finalidade operacional | Observações |
|---|---|---|---|
| Conta | Nome, e-mail, identificador de usuário e credencial gerenciada pelo Supabase Auth | Criar conta, autenticar e recuperar acesso | Senha não deve ser acessível em texto aos administradores da plataforma |
| Empresa | Nome, identificador, data de cadastro e usuário criador | Vincular avaliações e participantes | Nome empresarial pode identificar empresário individual dependendo do caso |
| Participantes | Nome, e-mail, função, estado do vínculo, datas e quem convidou | Gestão de acesso por empresa | Acesso por empresa e por módulo |
| Convites | E-mail, hash de token, validade, criador, aceite e datas | Convidar administradores/membros e iniciar avaliações | Tokens em banco devem permanecer como hash |
| Avaliações | Contexto, setor, porte, região/UF, título, estado, datas e metadados | Diagnóstico e relatório executivo | Verificar todos os campos livres antes da produção |
| Respostas | Níveis, evidências, justificativas e metadados de validação por módulo | Calcular maturidade e apoiar plano de melhoria | Texto livre pode conter dados pessoais; orientar empresas a não inserir dados sensíveis ou desnecessários |
| Segurança | Eventos administrativos, eventos de membros, IP transformado por HMAC em chave de rate limit, identificadores de atores/alvos | Prevenir abuso, investigar operações e auditar acessos | Não tratar hash de identificador como anonimização automática |
| Benchmark | Ano, grupo setorial, porte, macrorregião, versão do instrumento e médias agregadas | Comparação entre grupos de empresas | Arquivo estatístico separado, sem nome, e-mail, ID original de empresa/avaliação ou respostas individuais |

## Operações e destinatários técnicos
- **Supabase:** banco PostgreSQL e autenticação; o projeto DEV é separado da produção.
- **Cloudflare Pages/Functions:** hospedagem da interface e execução do backend.
- **Serviços externos chamados pelo código:** consulta de dados públicos do IBGE; Cloudflare Turnstile quando configurado; Resend para e-mail quando as respectivas variáveis estiverem configuradas.
- Não presumir que um serviço opcional está ativo em produção. Confirmar secrets, contratos, região, retenção e suboperadores no painel de cada conta.

## Papéis preliminares
- A empresa cliente tende a ser controladora dos dados pessoais que decide inserir sobre seus colaboradores e contatos.
- O operador da plataforma tende a tratar esses dados conforme instruções documentadas da empresa cliente.
- A entidade que opera o Mapeamento 360 pode ser controladora independente de dados de conta, segurança, faturamento/relacionamento e administração da própria plataforma, conforme as finalidades reais.
- O papel depende de quem efetivamente determina finalidade e meios essenciais; não basta escrever “operador” no contrato.

## Minimização recomendada
- Não solicitar CPF, documento, endereço residencial, data de nascimento, dados de saúde, dados biométricos ou dados sensíveis nas respostas de diagnóstico.
- Não inserir nomes de colaboradores em justificativas ou evidências quando uma descrição de processo for suficiente.
- Não usar e-mails ou identificadores pessoais para benchmarking.
- Não exportar respostas individualizadas para a base estatística.

## Revisões necessárias
- Percorrer todos os campos livres e anexos (se houver) para confirmar que não coletam dados pessoais sensíveis.
- Confirmar quais metadados são enviados a serviços externos.
- Definir o controlador da plataforma, encarregado/canal, bases legais, prazos e regiões de hospedagem.
- Manter este inventário versionado sempre que novas funcionalidades forem adicionadas (Plano de Ações, Kanban, Cronograma e Gantt).