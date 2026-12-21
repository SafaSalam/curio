import { assertEquals } from '@std/assert';
import { createHandler, type DeleteAccountDeps } from './handler.ts';

function setup(overrides: Partial<DeleteAccountDeps> = {}) {
  const deleted: string[] = [];
  const handler = createHandler({
    getUser: async (token) => (token === 'good-token' ? { id: 'user-1' } : null),
    deleteUser: async (id) => void deleted.push(id),
    allowedOrigins: ['https://curio.example'],
    ...overrides,
  });
  return { handler, deleted };
}

const post = (headers: Record<string, string>, body?: unknown) =>
  new Request('http://localhost/delete-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

Deno.test('deletes the signed-in user after explicit confirmation', async () => {
  const { handler, deleted } = setup();
  const res = await handler(
    post({ Authorization: 'Bearer good-token' }, { confirm: 'DELETE MY ACCOUNT' }),
  );
  assertEquals(res.status, 200);
  assertEquals(deleted, ['user-1']);
});

Deno.test('refuses without a session', async () => {
  const { handler, deleted } = setup();
  assertEquals((await handler(post({}, { confirm: 'DELETE MY ACCOUNT' }))).status, 401);
  assertEquals(
    (await handler(post({ Authorization: 'Bearer forged' }, { confirm: 'DELETE MY ACCOUNT' })))
      .status,
    401,
  );
  assertEquals(deleted, []);
});

Deno.test('refuses without the confirmation phrase', async () => {
  const { handler, deleted } = setup();
  assertEquals((await handler(post({ Authorization: 'Bearer good-token' }, {}))).status, 400);
  assertEquals((await handler(post({ Authorization: 'Bearer good-token' }))).status, 400);
  assertEquals(deleted, []);
});

Deno.test('only answers CORS preflight for allowed origins', async () => {
  const { handler } = setup();
  const ok = await handler(
    new Request('http://localhost/', {
      method: 'OPTIONS',
      headers: { Origin: 'https://curio.example' },
    }),
  );
  assertEquals(ok.status, 204);
  assertEquals(ok.headers.get('Access-Control-Allow-Origin'), 'https://curio.example');
  const bad = await handler(
    new Request('http://localhost/', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    }),
  );
  assertEquals(bad.status, 403);
  assertEquals(bad.headers.get('Access-Control-Allow-Origin'), null);
});

Deno.test('reports a failed deletion without claiming success', async () => {
  const { handler } = setup({ deleteUser: async () => Promise.reject(new Error('db down')) });
  const res = await handler(
    post({ Authorization: 'Bearer good-token' }, { confirm: 'DELETE MY ACCOUNT' }),
  );
  assertEquals(res.status, 500);
});
