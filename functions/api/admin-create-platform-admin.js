import { json, parse, sameOrigin, supabase, platformAdmin, consumeRateLimit } from './_shared.js';

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const OWNER_USERNAME = 'admin_mapa360';
const internalAdminEmail = username => username + '@mapa360-admin.invalid';

export async function onRequest({ request, env }) {
  if (!['feature/1.2.0-contas-usuarios', 'v1'].includes(env.CF_PAGES_BRANCH)) return json(404, { error: 'Não encontrado' });
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não autorizada' });
  try {
    const db = supabase(env), ip = request.headers.get('cf-connecting-ip');
    if (!ip) return json(503, { error: 'Proteção temporariamente indisponível.' });
    if (!(await consumeRateLimit(env, db, 'platform-admin-create', ip, 5, 900))) return json(429, { error: 'Muitas solicitações. Aguarde 15 minutos antes de tentar novamente.' });
    const auth = await platformAdmin(request, env, { action: 'platform_operational_admin_creation_attempted' });
    if (!auth.ok) return json(auth.status, { error: auth.error, code: auth.code });
    if (!auth.isOwner) return json(403, { error: 'Somente o Proprietário pode criar Administradores Globais.' });
    const body = await parse(request, 4096);
    const username = String(body.username || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!USERNAME.test(username) || username === OWNER_USERNAME) return json(400, { error: 'Use um identificador de 3 a 30 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.' });
    if (password.length < 14 || password.length > 128 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) return json(400, { error: 'A senha precisa ter pelo menos 14 caracteres, com maiúscula, minúscula, número e símbolo.' });

    const { data: created, error: createError } = await db.auth.admin.createUser({
      email: internalAdminEmail(username), password, email_confirm: true,
      user_metadata: { display_name: 'Administrador Global Operacional' }
    });
    if (createError || !created?.user?.id) return json(409, { error: 'Não foi possível criar este acesso. Verifique se o identificador já está em uso.' });
    const { error: grantError } = await db.rpc('grant_m360_platform_admin', { p_actor_user_id: auth.user.id, p_target_user_id: created.user.id });
    if (grantError) {
      const { error: rollbackError } = await db.auth.admin.deleteUser(created.user.id);
      if (rollbackError) return json(500, { error: 'A permissão não foi criada e a conta exige verificação manual do Proprietário.' });
      return json(500, { error: 'Não foi possível conceder a permissão. A conta criada foi revertida.' });
    }
    return json(201, { ok: true, username, role: 'Administrador Global Operacional', mfaSetupRequired: true });
  } catch (error) {
    const status = Number(error?.status);
    if ([400, 413, 415].includes(status)) return json(status, { error: error.message });
    return json(500, { error: 'Falha interna ao criar o acesso administrativo.' });
  }
}
