export interface CommentDraft {
  text: string;
}

export interface Comment extends CommentDraft {
  id: string;
  /** Null for comments written before login existed. */
  authorId: string | null;
  author: string;
  bearId: string;
  createdAt: string;
}
