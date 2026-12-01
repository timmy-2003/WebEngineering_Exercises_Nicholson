import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { Repos } from '../repositories/types.js';

export type JobHandler = (payload: unknown, repos: Repos) => Promise<void>;
export type JobHandlers = Partial<Record<string, JobHandler>>;

const BLOCKED_WORDS = ['spam', 'scam', 'idiot'];
// Stands in for a call to an external moderation service.
const MODERATION_DELAY_MS = 3000;

const ModerateComment = z.object({ commentId: z.uuid() });

function containsBlockedWord(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((word) => lower.includes(word));
}

export function createHandlers({
  delayMs = MODERATION_DELAY_MS,
}: { delayMs?: number } = {}): JobHandlers {
  return {
    // Idempotent: a second run (after a crash before "done") changes nothing.
    async 'moderate-comment'(payload, repos) {
      const { commentId } = ModerateComment.parse(payload);
      await sleep(delayMs);
      await repos.transaction(async (tx) => {
        const comment = await tx.comments.findById(commentId, { lock: true });
        // Gone or already hidden: done before, nothing to do.
        if (comment?.hiddenAt !== null || !containsBlockedWord(comment.text)) {
          return;
        }
        await tx.comments.update(commentId, {
          reportCount: comment.reportCount,
          hiddenAt: new Date().toISOString(),
        });
      });
    },
  };
}
