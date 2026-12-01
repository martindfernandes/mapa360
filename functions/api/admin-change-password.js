import { json, parse, sameOrigin, supabase, consumeRateLimit, platformAdmin } from './_shared.js';

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export async function onRequest({ request, env }) {
  if (!['feature/1.2.0-contas-usuarios', 'v1'].includes(env.CF_PAGES_BRANCH)) return json(404, { error: 'Não encontrado' });
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não autorizada' });

  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) return json(503, { error: 'Proteção temporariamente indisponível.' });

  try {
    const db = supabase(env);
    if (!(await consumeRateLimit(env, db, 'platform-admin-password-ip', ip, 5, 900))) {
      return json(429, { error: 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.' });
    }

    const auth = await platformAdmin(request, env, { requireMfa: true, action: 'change_own_password' });
    if (!auth.ok) return json(auth.status, { error: auth.error, code: auth.code });
    if (!auth.user.email) return json(400, { error: 'Não foi possível identificar a conta administrativa.' });

    if (!(await consumeRateLimit(env, db, 'platform-admin-password-user', auth.user.id, 3, 900))) {
      return json(429, { error: 'Limite de alterações atingido. Aguarde 15 minutos.' });
    }

    const body = await parse(request, 4096);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (currentPassword.length < 8 || currentPassword.length > 128) return json(400, { error: 'Senha atual inválida.' });
    if (newPassword.length < 14 || newPassword.length > 128 ||
        !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) ||
        !/[0-9]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      return json(400, { error: 'A nova senha deve ter ao menos 14 caracteres e incluir maiúscula, minúscula, número e símbolo.' });
    }
    if (currentPassword === newPassword) return json(400, { error: 'A nova senha deve ser diferente da senha atual.' });

    const authUrl = String(env.SUPABASE_DEV_URL || '').replace(/\/$/, '');
    const publishableKey = env.SUPABASE_DEV_PUBLISHABLE_KEY;
    if (!authUrl || !publishableKey) return json(503, { error: 'Autenticação DEV não configurada.' });

    const checkResponse = await fetch(authUrl + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishableKey },
      body: JSON.stringify({ email: auth.user.email, password: currentPassword })
    });
    const check = await checkResponse.json().catch(() => ({}));
    if (!checkResponse.ok || check.user?.id !== auth.user.id) {
      return json(401, { error: 'A senha atual está incorreta.' });
    }

    const { error } = await db.auth.admin.updateUserById(auth.user.id, { password: newPassword });
    if (error) return json(400, { error: 'Não foi possível atualizar a senha. Verifique os critérios e tente novamente.' });

    return json(200, { ok: true });
  } catch (error) {
    const status = Number(error?.status);
    if ([400, 413, 415].includes(status)) return json(status, { error: error.message });
    return json(503, { error: 'Não foi possível alterar a senha. Tente novamente.' });
  }
}
