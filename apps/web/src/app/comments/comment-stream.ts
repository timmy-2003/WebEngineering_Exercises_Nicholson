import { isComment } from '../api/api-client';
import { API_BASE_URL } from '../api/api-base-url';
import type { Comment } from './comment';

export interface CommentStreamHandlers {
  created: (comment: Comment) => void;
  deleted: (id: string) => void;
}

/** Live comment events for one bear; returns a function that closes the stream. */
export function subscribeComments(
  bearId: string,
  on: CommentStreamHandlers
): () => void {
  // EventSource reconnects by itself and sends Last-Event-ID, so the server
  // replays what was missed.
  const source = new EventSource(
    `${API_BASE_URL}/api/bears/${encodeURIComponent(bearId)}/comments/stream`,
    { withCredentials: true }
  );
  source.addEventListener('comment.created', (event: MessageEvent<string>) => {
    const data: unknown = JSON.parse(event.data);
    if (isComment(data)) {
      on.created(data);
    }
  });
  source.addEventListener('comment.deleted', (event: MessageEvent<string>) => {
    const data: unknown = JSON.parse(event.data);
    if (typeof data === 'object' && data !== null && 'id' in data) {
      on.deleted(String(data.id));
    }
  });
  return () => {
    source.close();
  };
}
