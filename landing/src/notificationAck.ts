export const recentMessageDismissWindowMs = 5_000;
export const clockSkewToleranceMs = 60_000;
export const recentMessageDismissDelayMs = 1_500;
export const recentMessageDismissFollowUpMs = 4_500;
export const recentMessageFocusFollowUpMs = 2_500;

export type RemoteDismissPlan =
  | { shouldDismiss: false; ackKey: string; delaysMs: readonly [] }
  | { shouldDismiss: true; ackKey: string; delaysMs: readonly number[] };

const isRecentMessageTimestamp = (latestTimestamp: number, now: number) => {
  if (latestTimestamp <= 0) return false;
  const ageMs = now - latestTimestamp;
  return ageMs > -clockSkewToleranceMs && ageMs < recentMessageDismissWindowMs;
};

export const planRemoteNotificationDismiss = ({
  conversationId,
  latestTimestamp,
  now,
  lastRemoteAckKey,
  forceRemote,
}: {
  conversationId: string;
  latestTimestamp: number;
  now: number;
  lastRemoteAckKey: string;
  forceRemote: boolean;
}): RemoteDismissPlan => {
  const ackKey = `${conversationId}:${latestTimestamp}`;
  if (!forceRemote && lastRemoteAckKey === ackKey) {
    return { shouldDismiss: false, ackKey, delaysMs: [] };
  }
  const isFresh = isRecentMessageTimestamp(latestTimestamp, now);
  if (forceRemote) {
    return {
      shouldDismiss: true,
      ackKey,
      delaysMs: isFresh ? [0, recentMessageFocusFollowUpMs] : [0],
    };
  }
  return {
    shouldDismiss: true,
    ackKey,
    delaysMs: isFresh
      ? [recentMessageDismissDelayMs, recentMessageDismissFollowUpMs]
      : [0],
  };
};
