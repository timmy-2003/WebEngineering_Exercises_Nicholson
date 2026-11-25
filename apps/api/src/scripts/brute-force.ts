// Brute-force demo (Task 4): 15 wrong passwords for one e-mail.
// Usage: npm run attack:login -- [apiUrl] [email]   (default http://localhost:3000)
const ATTEMPTS = 15;
const API_URL_ARG = 2; // node, script, apiUrl, email
const EMAIL_ARG = 3;
const apiUrl = process.argv.at(API_URL_ARG) ?? 'http://localhost:3000';
const email = process.argv.at(EMAIL_ARG) ?? 'moderator@bears.example';

async function attempt(n: number): Promise<string> {
  const res = await fetch(new URL('/api/auth/login', apiUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: `guess-number-${n}` }),
  });
  const retryAfter = res.headers.get('retry-after');
  return `attempt ${n} → ${res.status}${retryAfter === null ? '' : ` (retry-after: ${retryAfter} s)`}`;
}

// Sequential on purpose: like a simple script trying one password after another.
for (let n = 1; n <= ATTEMPTS; n += 1) {
  // eslint-disable-next-line no-await-in-loop -- one request after the other
  process.stdout.write(`${await attempt(n)}\n`);
}
