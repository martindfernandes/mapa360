# Procedimento de resposta a incidentes de segurança

**Estado:** playbook interno inicial.

## Exemplos
Acesso não autorizado, vazamento, exfiltração, perda de disponibilidade com impacto em dados pessoais, credenciais comprometidas ou alteração indevida de registros.

## Ações imediatas
1. Registrar data/hora, descobridor, ambiente (DEV/produção), sistemas e dados potencialmente envolvidos.
2. Preservar evidências e logs disponíveis; não apagar registros.
3. Conter o incidente: revogar sessões/credenciais afetadas, bloquear acesso comprometido e corrigir com mudança controlada.
4. Evitar mudanças destrutivas que eliminem evidências.
5. Acionar responsável técnico e controlador dos dados.

## Avaliação
Documentar confirmação, tipos e volume de dados, titulares afetados, possibilidade de identificação, impacto em confidencialidade/integridade/disponibilidade, risco ou dano relevante, medidas tomadas e fornecedores envolvidos.

## Comunicação
Quando a plataforma atuar como operadora, avisar o controlador sem demora injustificada, conforme contrato.
Quando a entidade da plataforma atuar como controladora, avaliar comunicação à ANPD e aos titulares conforme a Resolução CD/ANPD nº 15/2024. A regra geral para incidente que possa acarretar risco ou dano relevante é até 3 dias úteis, observadas exceções e regras específicas. Confirmar o enquadramento jurídico no momento do incidente.

## Encerramento
Registrar causa raiz, impacto, ações, responsáveis e prevenção. Revisar permissões, chaves, logs e inventário.

## Restrições Free
Não depender de backups automáticos, PITR ou retenção longa de logs do Supabase Free. Manter evidências internas mínimas e exportação manual segura de dados críticos. Testar restauração antes de armazenar dados reais relevantes.

## Contatos
Responsável técnico: **[PREENCHER]**. Controlador da plataforma: **[PREENCHER]**. Canal de privacidade: **[PREENCHER]**. Fornecedores: **[CONFIRMAR CONTAS E CONTRATOS]**