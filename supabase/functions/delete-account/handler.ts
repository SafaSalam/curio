/**
 * Deletes the calling user's account. Every user table references
 * auth.users with `on delete cascade`, so removing the auth user removes
 * their profile, readings, progress, saved lessons, reflections and devices.
 *
 * Runs server-side only: it needs the service-role key, which never ships
 * to a client.
 */
export interface DeleteAccountDeps {
  /** Resolves the user for a bearer token, or null if it is not valid. */
  getUser(token: string): Promise<{ id: string } | null>;
  deleteUser(id: string): Promise<void>;
  /** Origins allowed to call from a browser (the web app). */
  allowedOrigins: string[];
}

const CONFIRMATION = 'DELETE MY ACCOUNT';

export function createHandler(deps: DeleteAccountDeps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('Origin');
    const cors: Record<string, string> =
      origin && deps.allowedOrigins.includes(origin)
        ? {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            Vary: 'Origin',
          }
        : {};
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...cors },
      });

    if (req.method === 'OPTIONS')
      return new Response(null, {
        status: origin && cors['Access-Control-Allow-Origin'] ? 204 : 403,
        headers: cors,
      });
    if (req.method !== 'POST') return json(405, { error: 'Use POST' });

    const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
    if (!token) return json(401, { error: 'Sign in first' });

    let body: unknown = null;
    try {
      body = await req.json();
    } catch {
      /* handled below */
    }
    if (
      !body ||
      typeof body !== 'object' ||
      (body as { confirm?: unknown }).confirm !== CONFIRMATION
    ) {
      return json(400, { error: `Send {"confirm": "${CONFIRMATION}"} to delete your account` });
    }

    const user = await deps.getUser(token).catch(() => null);
    if (!user) return json(401, { error: 'Your session has expired. Sign in again.' });

    try {
      await deps.deleteUser(user.id);
    } catch {
      return json(500, {
        error: 'Could not delete the account. Nothing was removed; try again later.',
      });
    }
    return json(200, { deleted: true });
  };
}
