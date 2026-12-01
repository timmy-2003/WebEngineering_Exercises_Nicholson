import type { Bear, BearDetail } from '../schemas/bear.js';
import type { Actor } from '../auth/policy.js';
import type { Comment } from '../schemas/comment.js';

export type Role = 'user' | 'moderator';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
}

export interface NewUserRecord {
  email: string;
  passwordHash: string;
  role?: Role;
}

export interface UserRepository {
  /** Rejects with ConflictError if the e-mail is already registered. */
  create: (input: NewUserRecord) => Promise<User>;
  findByEmail: (email: string) => Promise<User | null>;
  findById: (id: string) => Promise<User | null>;
}

export interface BearRepository {
  /** `q` filters by name (case-insensitive substring). */
  list: (q?: string) => Promise<Bear[]>;
  get: (id: string) => Promise<BearDetail | null>;
  upsertMany: (bears: readonly BearDetail[]) => Promise<void>;
}

export interface NewCommentRecord {
  bearId: string;
  /** Null only for comments from before login (and test setup). */
  authorId: string | null;
  author: string;
  text: string;
}

export interface Page {
  limit: number;
  cursor?: string;
}

export interface CommentPage {
  items: Comment[];
  nextCursor: string | null;
}

export interface ReportPatch {
  reportCount: number;
  hiddenAt: string | null;
}

export interface CommentRepository {
  /** Newest first, hidden comments excluded. Rejects with InvalidCursorError for a foreign cursor. */
  listByBear: (bearId: string, page: Page) => Promise<CommentPage>;
  /** `lock` takes a row lock (SELECT … FOR UPDATE); only useful inside `transaction`. */
  findById: (
    id: string,
    options?: { lock?: boolean }
  ) => Promise<Comment | null>;
  /** Rejects with NotFoundError if the bear does not exist. */
  create: (input: NewCommentRecord) => Promise<Comment>;
  /** Ownership is part of the WHERE: deletes only the actor's own row, any row for a moderator. */
  delete: (id: string, actor: Actor) => Promise<boolean>;
  update: (id: string, patch: ReportPatch) => Promise<Comment | null>;
}

export type CommentEventType = 'comment.created' | 'comment.deleted';

export interface CommentEvent {
  bearId: string;
  seq: number;
  type: CommentEventType;
  data: unknown;
}

export interface CommentEventRepository {
  /** Next seq for the bear; call inside `transaction` with the comment write. */
  append: (
    bearId: string,
    type: CommentEventType,
    data: unknown
  ) => Promise<CommentEvent>;
  /** Events of one bear with seq greater than `seq`, oldest first. */
  since: (bearId: string, seq: number) => Promise<CommentEvent[]>;
  /** 0 if the bear has no events. */
  latestSeq: (bearId: string) => Promise<number>;
}

export type JobStatus = 'queued' | 'running' | 'done' | 'dead';

export interface Job {
  id: number;
  type: string;
  payload: unknown;
  /** Including the current run. */
  attempts: number;
}

export interface JobRow extends Job {
  status: JobStatus;
  runAt: string;
  lockedAt: string | null;
  lastError: string | null;
}

export const MAX_JOB_ATTEMPTS = 3;

export interface JobRepository {
  /** Call inside `transaction` with the write that needs the job. */
  enqueue: (type: string, payload: unknown) => Promise<number>;
  /** Oldest due job, now running; null if none. Concurrent claims never share a job. */
  claim: () => Promise<Job | null>;
  complete: (id: number) => Promise<void>;
  /** Back to queued after `retryInMs`, or dead after MAX_JOB_ATTEMPTS. */
  fail: (id: number, error: string, retryInMs: number) => Promise<JobStatus>;
  /** Requeues running jobs locked longer than `leaseMs` (their worker died). */
  releaseExpired: (leaseMs: number) => Promise<number>;
  find: (id: number) => Promise<JobRow | null>;
}

export interface Repos {
  bears: BearRepository;
  events: CommentEventRepository;
  jobs: JobRepository;
  comments: CommentRepository;
  users: UserRepository;
  /** Runs `work` in one database transaction; the service decides where it starts and ends. */
  transaction: <T>(work: (tx: Repos) => Promise<T>) => Promise<T>;
}
