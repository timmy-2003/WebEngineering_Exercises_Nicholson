// Sends concurrent reports for one new comment and prints the final count.
// Usage: npm run db:storm -- [apiUrl]   (default http://localhost:3000)
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const REPORTS = 50;
const BEAR_ID = 'ursus-arctos';

const CreatedComment = z.object({ id: z.uuid() });
const ReportedComment = z.object({
  reportCount: z.number(),
  hiddenAt: z.string().nullable(),
});

const API_URL_ARG = 2; // node, script, apiUrl
const apiUrl = process.argv.at(API_URL_ARG) ?? 'http://localhost:3000';

async function send(
  path: string,
  method: string,
  body?: unknown,
  cookie = ''
): Promise<Response> {
  const res = await fetch(new URL(path, apiUrl), {
    method,
    headers: {
      ...(cookie === '' ? {} : { cookie }),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    throw new Error(`${method} ${path} answered ${res.status}`);
  }
  return res;
}

async function request(
  path: string,
  method: string,
  body?: unknown,
  cookie = ''
): Promise<unknown> {
  return await (await send(path, method, body, cookie)).json();
}

// Writing a comment needs a login (reports stay anonymous): a throwaway user.
const user = {
  email: `storm-${randomUUID()}@bears.example`,
  password: randomUUID(),
};
await request('/api/auth/register', 'POST', user);
const login = await send('/api/auth/login', 'POST', user);
const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';

const { id } = CreatedComment.parse(
  await request(
    `/api/bears/${BEAR_ID}/comments`,
    'POST',
    { text: 'Report me' },
    cookie
  )
);

await Promise.all(
  Array.from(
    { length: REPORTS },
    async () => await request(`/api/comments/${id}/report`, 'POST')
  )
);

const { reportCount, hiddenAt } = ReportedComment.parse(
  await request(`/api/comments/${id}`, 'GET')
);
process.stdout.write(
  `comment ${id}\nfinal count: ${reportCount} (expected ${REPORTS})\nhidden: ${hiddenAt ?? 'no'}\n`
);
