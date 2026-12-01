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
    if (!(await consumeRateLimit(env, db, 'platform-admin-company-lifecycle', ip, 3, 3600))) {
      return json(429, { error: 'Limite de operações de encerramento atingido. Aguarde e tente novamente.' });
    }

    const body = await parse(request, 4096);
    const mode = String(body.mode || '');
    const companyId = String(body.company_id || '');
    const confirmation = String(body.confirmation || '').trim();
    if (!['archive', 'delete'].includes(mode) || !UUID.test(companyId) || confirmation.length < 2 || confirmation.length > 180) {
      return json(400, { error: 'Dados da operação inválidos.' });
    }

    const auth = await platformAdmin(request, env, {
      requireMfa: true,
      action: 'company_lifecycle_attempted',
      metadata: { company_id: companyId, mode }
    });
    if (!auth.ok) return json(auth.status, { error: auth.error, code: auth.code });
    if (auth.isOwner !== true) return json(403, { error: 'Somente o Proprietário pode encerrar ou excluir empresas.' });

    const { data: company, error: companyError } = await db.from('m360_companies')
      .select('id,name').eq('id', companyId).maybeSingle();
    if (companyError) return json(500, { error: 'Não foi possível consultar a empresa.' });
    if (!company) return json(404, { error: 'Empresa não encontrada.' });
    if (company.name.trim().toLocaleLowerCase('pt-BR') !== confirmation.toLocaleLowerCase('pt-BR')) {
      return json(409, { error: 'A confirmação não corresponde ao nome da empresa.' });
    }

    const rpcName = mode === 'archive' ? 'archive_m360_company_as_owner' : 'delete_m360_company_as_owner';
    const { data, error } = await db.rpc(rpcName, {
      p_company_id: companyId,
      p_actor_user_id: auth.user.id
    });
    if (error) {
      const detail = error.message || '';
      if (detail.includes('platform_owner_required')) return json(403, { error: 'Somente o Proprietário pode executar esta operação.' });
      if (detail.includes('company_not_found')) return json(404, { error: 'Empresa não encontrada.' });
      return json(409, { error: 'Não foi possível concluir a operação com segurança. Nenhum dado foi removido.' });
    }

    let deleted = 0, failed = 0;
    for (const userId of (data?.eligible_auth_user_ids || [])) {
      if (userId === auth.user.id) continue;
      const { error: deleteError } = await db.auth.admin.deleteUser(userId);
      if (deleteError) failed++;
      else deleted++;
    }

    const action = mode === 'archive' ? 'company_closed_benchmark_preserved' : 'company_deleted_permanently';
    const { error: auditError } = await db.rpc('audit_m360_platform_admin_action', {
      p_actor_user_id: auth.user.id,
      p_action: action,
      p_target_user_id: null,
      p_metadata: {
        company_id: companyId,
        company_name: data.company_name,
        members_deleted: data.members_deleted,
        assessments_deleted: data.assessments_deleted,
        archived_company_cohorts: data.archived_company_cohorts || 0,
        auth_accounts_deleted: deleted,
        auth_account_deletion_failures: failed
      }
    });

    return json(200, {
      ok: true,
      mode,
      company_name: data.company_name,
      members_deleted: data.members_deleted,
      assessments_deleted: data.assessments_deleted,
      archived_company_cohorts: data.archived_company_cohorts || 0,
      auth_accounts_deleted: deleted,
      auth_account_deletion_failures: failed,
      audit_recorded: !auditError
    });
  } catch {
    return json(500, { error: 'Falha interna ao processar o ciclo de vida da empresa.' });
  }
}
