export const recentMessageDismissWindowMs = 5_000;
export const recentMessageDismissDelayMs = 1_500;

export type RemoteDismissPlan =
  | { shouldDismiss: false; ackKey: string; delayMs: 0 }
  | { shouldDismiss: true; ackKey: string; delayMs: number };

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
    return { shouldDismiss: false, ackKey, delayMs: 0 };
  }
  const messageAgeMs = latestTimestamp > 0 ? now - latestTimestamp : Infinity;
  const isFreshArrival = !forceRemote &&
    messageAgeMs >= 0 &&
    messageAgeMs < recentMessageDismissWindowMs;
  return {
    shouldDismiss: true,
    ackKey,
    delayMs: isFreshArrival ? recentMessageDismissDelayMs : 0,
  };
};
