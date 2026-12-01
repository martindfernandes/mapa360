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
Quando a entidade da plataforma atuar como controladora, avaliar comunicação à ANPD e aos titulares conforme a Resolução CD/ANPD nº 15/2024. A regra geral da Resolução CD/ANPD nº 15/2024 é de 3 dias úteis, contados do conhecimento de que o incidente afetou dados pessoais. A Resolução CD/ANPD nº 2/2022, art. 14, prevê prazo em dobro para agentes de tratamento de pequeno porte nas hipóteses abrangidas, observadas as exceções legais e a elegibilidade do agente. Não presumir que a plataforma ou cada cliente se enquadra automaticamente como pequeno porte: tratamento de alto risco, receita e grupo econômico podem afastar o regime. Confirmar o enquadramento jurídico no momento do incidente.

## Encerramento
Registrar causa raiz, impacto, ações, responsáveis e prevenção. Revisar permissões, chaves, logs e inventário. O controlador deve manter o registro do incidente, inclusive quando não comunicado, por pelo menos 5 anos, conforme art. 10 da Resolução CD/ANPD nº 15/2024, salvo obrigação de prazo maior.

## Restrições Free
Não depender de backups automáticos, PITR ou retenção longa de logs do Supabase Free. Manter evidências internas mínimas e exportação manual segura de dados críticos. Testar restauração antes de armazenar dados reais relevantes.

## Contatos
Responsável técnico: **[PREENCHER]**. Controlador da plataforma: **[PREENCHER]**. Canal de privacidade: **[PREENCHER]**. Fornecedores: **[CONFIRMAR CONTAS E CONTRATOS]**