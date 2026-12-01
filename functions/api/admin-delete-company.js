import { json, parse, sameOrigin, supabase, platformAdmin, consumeRateLimit } from './_shared.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function onRequest({ request, env }) {
  if (!['feature/1.2.0-contas-usuarios', 'v1'].includes(env.CF_PAGES_BRANCH)) return json(404, { error: 'Não encontrado' });
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não autorizada' });

  try {
    const db = supabase(env);
    const ip = request.headers.get('cf-connecting-ip');
    if (!ip) return json(503, { error: 'Proteção temporariamente indisponível.' });
    if (!(await consumeRateLimit(env, db, 'platform-admin-delete-company', ip, 3, 3600))) {
      return json(429, { error: 'Limite de exclusões atingido. Aguarde e tente novamente.' });
    }

    const auth = await platformAdmin(request, env, { requireMfa: true, action: 'company_deletion_attempted' });
    if (!auth.ok) return json(auth.status, { error: auth.error, code: auth.code });
    if (auth.isOwner !== true) return json(403, { error: 'Somente o Proprietário pode excluir empresas.' });

    const body = await parse(request, 4096);
    const companyId = String(body.company_id || '');
    const confirmation = String(body.confirmation || '').trim();
    if (!UUID.test(companyId) || confirmation.length < 2 || confirmation.length > 180) {
      return json(400, { error: 'Dados da exclusão inválidos.' });
    }

    const { data: company, error: companyError } = await db.from('m360_companies')
      .select('id,name').eq('id', companyId).maybeSingle();
    if (companyError) return json(500, { error: 'Não foi possível consultar a empresa.' });
    if (!company) return json(404, { error: 'Empresa não encontrada.' });
    if (company.name.trim().toLocaleLowerCase('pt-BR') !== confirmation.toLocaleLowerCase('pt-BR')) {
      return json(409, { error: 'A confirmação não corresponde ao nome da empresa.' });
    }

    const { data, error } = await db.rpc('delete_m360_company_as_owner', {
      p_company_id: companyId,
      p_actor_user_id: auth.user.id
    });
    if (error) {
      const detail = error.message || '';
      if (detail.includes('platform_owner_required')) return json(403, { error: 'Somente o Proprietário pode excluir empresas.' });
      if (detail.includes('company_not_found')) return json(404, { error: 'Empresa não encontrada.' });
      return json(409, { error: 'Não foi possível excluir a empresa com segurança. Nenhum dado foi removido.' });
    }

    let deleted = 0;
    let failed = 0;
    for (const userId of (data?.eligible_auth_user_ids || [])) {
      if (userId === auth.user.id) continue;
      const { error: deleteError } = await db.auth.admin.deleteUser(userId);
      if (deleteError) failed++;
      else deleted++;
    }

    const { error: auditError } = await db.rpc('audit_m360_platform_admin_action', {
      p_actor_user_id: auth.user.id,
      p_action: 'company_deleted',
      p_target_user_id: null,
      p_metadata: {
        company_id: companyId,
        company_name: data.company_name,
        members_deleted: data.members_deleted,
        assessments_deleted: data.assessments_deleted,
        auth_accounts_deleted: deleted,
        auth_account_deletion_failures: failed
      }
    });

    return json(200, {
      ok: true,
      company_name: data.company_name,
      members_deleted: data.members_deleted,
      assessments_deleted: data.assessments_deleted,
      company_invitations_deleted: data.company_invitations_deleted,
      assessment_events_deleted: data.assessment_events_deleted,
      auth_accounts_deleted: deleted,
      auth_account_deletion_failures: failed,
      audit_recorded: !auditError
    });
  } catch {
    return json(500, { error: 'Falha interna ao excluir empresa.' });
  }
}
