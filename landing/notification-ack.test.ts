import { assertEquals, assertFalse, assertMatch } from "@std/assert";
import {
  planRemoteNotificationDismiss,
  recentMessageDismissDelayMs,
  recentMessageDismissFollowUpMs,
  recentMessageFocusFollowUpMs,
} from "./src/notificationAck.ts";

Deno.test(
  "planRemoteNotificationDismiss triggers immediately when opening a thread with older messages even without desktop push permission",
  () => {
    const plan = planRemoteNotificationDismiss({
      conversationId: "conv-1",
      latestTimestamp: 100_000,
      now: 200_000,
      lastRemoteAckKey: "",
      forceRemote: false,
    });
    assertEquals(plan, {
      shouldDismiss: true,
      ackKey: "conv-1:100000",
      delaysMs: [0],
    });
  },
);

Deno.test(
  "planRemoteNotificationDismiss delays and schedules a follow-up for brand-new messages so slow backend push delivery still dismisses",
  () => {
    const plan = planRemoteNotificationDismiss({
      conversationId: "conv-1",
      latestTimestamp: 199_500,
      now: 200_000,
      lastRemoteAckKey: "conv-1:100000",
      forceRemote: false,
    });
    assertEquals(plan, {
      shouldDismiss: true,
      ackKey: "conv-1:199500",
      delaysMs: [recentMessageDismissDelayMs, recentMessageDismissFollowUpMs],
    });
  },
);

Deno.test(
  "planRemoteNotificationDismiss still treats slightly future server timestamps (desktop clock skew) as fresh arrivals",
  () => {
    const plan = planRemoteNotificationDismiss({
      conversationId: "conv-1",
      latestTimestamp: 200_400,
      now: 200_000,
      lastRemoteAckKey: "conv-1:100000",
      forceRemote: false,
    });
    assertEquals(plan, {
      shouldDismiss: true,
      ackKey: "conv-1:200400",
      delaysMs: [recentMessageDismissDelayMs, recentMessageDismissFollowUpMs],
    });
  },
);

Deno.test(
  "planRemoteNotificationDismiss keeps a follow-up dismiss when forceRemote fires on focus right as a fresh message arrives",
  () => {
    const plan = planRemoteNotificationDismiss({
      conversationId: "conv-1",
      latestTimestamp: 199_700,
      now: 200_000,
      lastRemoteAckKey: "conv-1:199700",
      forceRemote: true,
    });
    assertEquals(plan, {
      shouldDismiss: true,
      ackKey: "conv-1:199700",
      delaysMs: [0, recentMessageFocusFollowUpMs],
    });
  },
);

Deno.test(
  "planRemoteNotificationDismiss deduplicates identical ackKey unless forceRemote is set on focus",
  () => {
    assertEquals(
      planRemoteNotificationDismiss({
        conversationId: "conv-1",
        latestTimestamp: 100_000,
        now: 200_000,
        lastRemoteAckKey: "conv-1:100000",
        forceRemote: false,
      }).shouldDismiss,
      false,
    );
    assertEquals(
      planRemoteNotificationDismiss({
        conversationId: "conv-1",
        latestTimestamp: 100_000,
        now: 200_000,
        lastRemoteAckKey: "conv-1:100000",
        forceRemote: true,
      }),
      {
        shouldDismiss: true,
        ackKey: "conv-1:100000",
        delaysMs: [0],
      },
    );
  },
);

Deno.test(
  "landing/src/chat.ts dismisses remote notifications on active thread without requiring local desktop Notification permission or push subscription",
  async () => {
    const code = await Deno.readTextFile(
      new URL("./src/chat.ts", import.meta.url),
    );
    assertFalse(
      code.includes("hasRegisteredPushSubscription"),
      "remote cross-device dismiss must not require local device to have a push subscription",
    );
    assertMatch(
      code,
      /const acknowledgeActiveConversation[\s\S]*?planRemoteNotificationDismiss\(/,
    );
    assertMatch(
      code,
      /const acknowledgeActiveConversation[\s\S]*?latestKnownConversationTimestamp\(/,
    );
  },
);
