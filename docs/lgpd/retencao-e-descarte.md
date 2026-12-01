# Retenção, descarte e anonimização

**Estado:** proposta para aprovação; nenhuma exclusão automática será criada nesta etapa.

| Categoria | Regra proposta |
|---|---|
| Contas Auth | Manter enquanto necessárias; antes de excluir, verificar outros vínculos e papéis globais |
| Empresas e membros | Rever no encerramento contratual; manter apenas o necessário |
| Convites | Respeitar validade; definir descarte de hashes e metadados expirados |
| Avaliações incompletas | Definir prazo após inatividade e aviso ao cliente |
| Avaliações concluídas | Definir retenção contratual e legal; permitir exportação conforme contrato |
| Auditoria | Reter o mínimo necessário para segurança e exercício de direitos |
| Rate limits | Limpeza periódica; não presumir cron agendado no plano Free |
| Benchmark | Preservar somente agregados aprovados, com supressão de coortes pequenas |

## Regras
1. Hash, pseudônimo ou remoção de nome não equivalem automaticamente a anonimização.
2. Não prometer eliminação imediata de cópias de segurança de terceiros.
3. Não armazenar dados sensíveis ou conteúdo livre desnecessário.
4. Registrar autorização, executor, finalidade e resultado de exclusões sem copiar o conteúdo removido.
5. Não criar rotina dependente de Supabase Cron/pg_cron ou backup pago.
6. No plano Free, planejar exportação/backup manual seguro e testar restauração antes de dados reais relevantes.

## Encerramento de empresa
- **Excluir definitivamente:** remove dados operacionais, preservando contas com outros vínculos ou papéis globais.
- **Encerrar e preservar resultados:** rotina separada destinada a médias agregadas, sem dados identificadores diretos ou respostas individuais.
- A rotina atual ainda requer validação transacional, estatística e de reidentificação antes de uso em produção.

## Aprovações pendentes
Definir prazos por categoria, responsável, exceções legais, retenção de auditoria e política de cópias de segurança.