import { context as devvitContext } from '@devvit/web/client';

/**
 * One guarded read of the Devvit client context. Inside the Reddit host the
 * platform populates `globalThis.devvit.context`; outside it (local
 * previews, plain browsers) the object is undefined — anonymous defaults
 * keep play working (FR-44) and previews render.
 */
export function safeContext(): {
  userId: string | undefined;
  username: string | undefined;
  postId: string | undefined;
  postData: Record<string, unknown> | undefined;
} {
  try {
    const c = devvitContext as
      | { userId?: string; username?: string; postId?: string; postData?: Record<string, unknown> }
      | undefined;
    return {
      userId: c?.userId,
      username: c?.username,
      postId: c?.postId,
      postData: c?.postData,
    };
  } catch {
    return { userId: undefined, username: undefined, postId: undefined, postData: undefined };
  }
}
