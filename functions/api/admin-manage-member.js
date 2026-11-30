import { supabase, json, platformAdmin, parse, sameOrigin, consumeRateLimit } from './_shared.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(['promote', 'demote', 'transfer', 'remove', 'block', 'unblock', 'appoint_master', 'remove_master']);

export async function onRequest({ request, env }) {
  if (!['feature/1.2.0-contas-usuarios', 'v1'].includes(env.CF_PAGES_BRANCH)) return json(404, { error: 'Não encontrado' });
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não autorizada' });

  try {
    const ip = request.headers.get('cf-connecting-ip');
    if (!ip) return json(503, { error: 'Proteção temporariamente indisponível.' });
    const db = supabase(env);
    if (!(await consumeRateLimit(env, db, 'platformAdmin-member', ip, 10, 900))) {
      return json(429, { error: 'Muitas operações administrativas. Aguarde e tente novamente.' });
    }
    const body = await parse(request, 4096);
    const companyId = String(body.company_id || '');
    const userId = String(body.user_id || '');
    const action = String(body.action || '');
    if (!UUID.test(companyId) || !UUID.test(userId) || !ACTIONS.has(action)) {
      return json(400, { error: 'Dados da operação inválidos' });
    }
    const authorizationReference = String(body.authorization_reference || '').trim().slice(0, 500);
    if (action === 'remove_master' && authorizationReference.length < 5) {
      return json(400, { error: 'Informe a referência da solicitação formal do contratante para remover o Administrador Master.' });
    }
    const platformAuth = await platformAdmin(request, env, { action: 'admin_member_action_attempted', targetUserId: userId, metadata: { company_id: companyId, requested_action: action, authorization_reference: action === 'remove_master' ? authorizationReference : null } });
    if (!platformAuth.ok) return json(platformAuth.status, { error: platformAuth.error, code: platformAuth.code });
    if ((action === 'appoint_master' || action === 'remove_master') && !platformAuth.isOwner) {
      return json(403, { error: 'A designação e remoção de Administrador Master são restritas ao Proprietário da plataforma.' });
    }

    if (action === 'appoint_master' || action === 'remove_master') {
      const { error: masterError } = await db.rpc('manage_m360_company_master_admin', {
        p_company_id: companyId,
        p_user_id: userId,
        p_actor_user_id: platformAuth.user.id,
        p_action: action === 'appoint_master' ? 'appoint' : 'remove'
      });
      if (masterError) {
        const detail = masterError.message || '';
        if (detail.includes('master_must_be_active_admin')) return json(409, { error: 'O Administrador Master precisa estar ativo e ter perfil de administrador.' });
        if (detail.includes('member_not_found')) return json(404, { error: 'Usuário não encontrado nesta empresa.' });
        return json(400, { error: 'Não foi possível alterar o Administrador Master.' });
      }
      return json(200, { ok: true, action });
    }

    // O bloqueio/desbloqueio também atua no Supabase Auth, não apenas no vínculo empresarial.
    if (action === 'block' || action === 'unblock') {
      // Guarda o estado anterior para não remover um bloqueio preexistente
      // caso a atualização do vínculo empresarial falhe.
      const { data: targetUser, error: targetUserError } = await db.auth.admin.getUserById(userId);
      if (targetUserError || !targetUser?.user) {
        return json(404, { error: 'Não foi possível localizar a conta para alterar o acesso.' });
      }
      const previousBanUntil = targetUser.user.banned_until || null;
      const previousBanDate = previousBanUntil ? new Date(previousBanUntil) : null;
      const restoreBanDuration = previousBanDate && !Number.isNaN(previousBanDate.getTime()) && previousBanDate > new Date()
        ? Math.max(1, Math.ceil((previousBanDate.getTime() - Date.now()) / 3600000)) + 'h'
        : 'none';

      const ban_duration = action === 'block' ? '876000h' : 'none';
      const { error: authError } = await db.auth.admin.updateUserById(userId, { ban_duration });
      if (authError) return json(400, { error: 'Não foi possível alterar o acesso da conta. Nenhuma alteração no vínculo foi aplicada.' });

      const { error: rpcError } = await db.rpc('manage_m360_company_member', {
        p_company_id: companyId, p_user_id: userId, p_action: action
      });
      if (rpcError) {
        const { error: rollbackError } = await db.auth.admin.updateUserById(userId, { ban_duration: restoreBanDuration });
        if (rollbackError) {
          return json(500, { error: 'A alteração do vínculo falhou e o bloqueio anterior não pôde ser restaurado automaticamente. A conta exige verificação administrativa.' });
        }
        const message = rpcError.message || '';
        if (message.includes('last_active_admin')) return json(409, { error: 'A empresa precisa manter pelo menos um administrador ativo.' });
        if (message.includes('member_not_found')) return json(404, { error: 'Usuário não encontrado nesta empresa.' });
        return json(400, { error: 'Não foi possível concluir a alteração. O estado anterior da conta foi restaurado.' });
      }
    } else {
      const { error } = await db.rpc('manage_m360_company_member', {
        p_company_id: companyId, p_user_id: userId, p_action: action
      });
      if (error) {
        const message = error.message || '';
        if (message.includes('last_active_admin')) return json(409, { error: 'A empresa precisa manter pelo menos um administrador ativo.' });
        if (message.includes('member_blocked')) return json(409, { error: 'Desbloqueie o usuário antes de promovê-lo ou transferir a administração.' });
        if (message.includes('member_not_found')) return json(404, { error: 'Usuário não encontrado nesta empresa.' });
        return json(400, { error: 'Não foi possível concluir a operação.' });
      }
    }
    return json(200, { ok: true, action });
  } catch (error) {
    return json(Number(error?.status) || 500, { error: error?.message || 'Falha interna ao administrar usuário' });
  }
}
