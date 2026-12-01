import { z } from 'zod';

export const ProblemFieldError = z.object({
  path: z.string(),
  message: z.string(),
});

export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string(),
    instance: z.string(),
    errors: z.array(ProblemFieldError).optional(),
  })
  .meta({ id: 'Problem', description: 'RFC 9457 Problem Details' });
export type Problem = z.infer<typeof Problem>;

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_BAD_GATEWAY = 502;
const HTTP_SERVICE_UNAVAILABLE = 503;

const PROBLEM_RESPONSES = {
  validation: [HTTP_BAD_REQUEST, 'Invalid request (validation)'],
  unauthenticated: [HTTP_UNAUTHORIZED, 'Not logged in'],
  forbidden: [HTTP_FORBIDDEN, 'Logged in, but not allowed'],
  'not-found': [HTTP_NOT_FOUND, 'Resource not found'],
  conflict: [HTTP_CONFLICT, 'The e-mail address is already registered'],
  'payload-too-large': [HTTP_PAYLOAD_TOO_LARGE, 'Body larger than 16 KiB'],
  'rate-limited': [HTTP_TOO_MANY_REQUESTS, 'Too many requests'],
  'unsupported-media-type': [
    HTTP_UNSUPPORTED_MEDIA_TYPE,
    'Body is not application/json',
  ],
  internal: [HTTP_INTERNAL_SERVER_ERROR, 'Internal error'],
  upstream: [HTTP_BAD_GATEWAY, 'Wikipedia could not be reached'],
  'database-unavailable': [
    HTTP_SERVICE_UNAVAILABLE,
    'The database did not answer the readiness query',
  ],
} as const;

export type ProblemType = keyof typeof PROBLEM_RESPONSES;

interface ProblemResponse {
  description: string;
  content: { 'application/problem+json': { schema: typeof Problem } };
}

export function problemResponses(
  ...types: readonly ProblemType[]
): Record<number, ProblemResponse> {
  return Object.fromEntries(
    types.map((type) => {
      const {
        [type]: [status, description],
      } = PROBLEM_RESPONSES;
      return [
        status,
        {
          description,
          content: { 'application/problem+json': { schema: Problem } },
        },
      ];
    })
  );
}
