import { assertEquals } from "@std/assert";
import { withTestEnv } from "../../backend/src/testDb.ts";
import { createIdentity } from "./clientApi.ts";
import {
  disablePush,
  getPushSubscriptionStatus,
  registerPush,
  sendTestNotification,
  unregisterPush,
} from "./pushClient.ts";
import {
  defaultNotificationPreferences,
  defaultPushKeyStore,
} from "./pushKeyStore.ts";

Deno.test(
  "registerPush requests Notification permission synchronously before network fetch, awaits ready SW, and normalizes missing expirationTime",
  () =>
    withTestEnv(async () => {
      const creds = await createIdentity("Push Test User");
      const events: string[] = [];
      const origNav = globalThis.navigator;
      const origNotification = globalThis.Notification;
      const origPushManager = "PushManager" in globalThis
        ? globalThis.PushManager
        : undefined;

      const fakeSub = {
        endpoint:
          `https://fcm.googleapis.com/fcm/send/test-${crypto.randomUUID()}`,
        toJSON: () => ({
          endpoint: fakeSub.endpoint,
          keys: { p256dh: "key-p256dh", auth: "key-auth" },
        }),
        unsubscribe: () => Promise.resolve(true),
      };

      const installingReg = {
        active: null,
        pushManager: {
          getSubscription: () => Promise.resolve(null),
          subscribe: () =>
            Promise.reject(
              new DOMException(
                "Subscription failed - no active Service Worker",
                "InvalidStateError",
              ),
            ),
        },
      };

      const readyReg = {
        active: {},
        pushManager: {
          getSubscription: () => Promise.resolve(fakeSub),
          subscribe: () => {
            events.push("subscribeReady");
            return Promise.resolve(fakeSub);
          },
        },
      };

      Object.defineProperty(globalThis, "PushManager", {
        value: () => {},
        configurable: true,
      });
      Object.defineProperty(globalThis, "Notification", {
        value: {
          permission: "default",
          requestPermission: () => {
            events.push("requestPermission");
            return Promise.resolve("granted");
          },
        },
        configurable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: {
          ...origNav,
          serviceWorker: {
            register: () => {
              events.push("registerSw");
              return Promise.resolve(installingReg);
            },
            ready: Promise.resolve().then(() => {
              events.push("swReady");
              return readyReg;
            }),
            getRegistration: () => Promise.resolve(readyReg),
          },
        },
        configurable: true,
      });

      const restoreGlobals = () => {
        Object.defineProperty(globalThis, "navigator", {
          value: origNav,
          configurable: true,
        });
        Object.defineProperty(globalThis, "Notification", {
          value: origNotification,
          configurable: true,
        });
        Object.defineProperty(globalThis, "PushManager", {
          value: origPushManager,
          configurable: true,
        });
      };

      const result = await registerPush(creds).finally(() => {});
      await unregisterPush(creds);
      restoreGlobals();

      assertEquals(result, { supported: true });
      assertEquals(events[0], "requestPermission");
      assertEquals(events.includes("subscribeReady"), true);
    }),
);

Deno.test(
  "disablePush preserves credentials and custom preferences while sendTestNotification uses native OS notification options",
  () =>
    withTestEnv(async () => {
      const creds = await createIdentity("Push Prefs User");
      const origNav = globalThis.navigator;
      const origNotification = globalThis.Notification;
      const origPushManager = "PushManager" in globalThis
        ? globalThis.PushManager
        : undefined;

      const shown: { title: string; options: Record<string, unknown> }[] = [];
      const state = { subscribed: true };

      const fakeSub = {
        endpoint:
          `https://fcm.googleapis.com/fcm/send/prefs-${crypto.randomUUID()}`,
        toJSON: () => ({
          endpoint: fakeSub.endpoint,
          keys: { p256dh: "key-p256dh", auth: "key-auth" },
        }),
        unsubscribe: () => {
          state.subscribed = false;
          return Promise.resolve(true);
        },
      };

      const readyReg = {
        active: {},
        pushManager: {
          getSubscription: () =>
            Promise.resolve(state.subscribed ? fakeSub : null),
          subscribe: () => {
            state.subscribed = true;
            return Promise.resolve(fakeSub);
          },
        },
        showNotification: (title: string, options: Record<string, unknown>) => {
          shown.push({ title, options });
          return Promise.resolve();
        },
        getNotifications: () => Promise.resolve([]),
      };

      Object.defineProperty(globalThis, "PushManager", {
        value: () => {},
        configurable: true,
      });
      Object.defineProperty(globalThis, "Notification", {
        value: {
          permission: "granted",
          requestPermission: () => Promise.resolve("granted"),
        },
        configurable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: {
          ...origNav,
          serviceWorker: {
            register: () => Promise.resolve(readyReg),
            ready: Promise.resolve(readyReg),
            getRegistration: () => Promise.resolve(readyReg),
          },
        },
        configurable: true,
      });

      await defaultPushKeyStore.setNotificationPreferences({
        ...defaultNotificationPreferences,
        sound: true,
        vibrate: false,
        showPreview: false,
        mutedConversations: ["conv-noisy"],
      });
      await registerPush(creds);

      const statusEnabled = await getPushSubscriptionStatus();
      await sendTestNotification({ sound: true, vibrate: false });
      await disablePush(creds);
      const statusDisabled = await getPushSubscriptionStatus();
      const prefsAfterDisable = await defaultPushKeyStore
        .getNotificationPreferences();
      const credsAfterDisable = await defaultPushKeyStore.getCredentials();
      await defaultPushKeyStore.clear();

      Object.defineProperty(globalThis, "navigator", {
        value: origNav,
        configurable: true,
      });
      Object.defineProperty(globalThis, "Notification", {
        value: origNotification,
        configurable: true,
      });
      Object.defineProperty(globalThis, "PushManager", {
        value: origPushManager,
        configurable: true,
      });

      assertEquals(statusEnabled, {
        supported: true,
        permission: "granted",
        subscribed: true,
      });
      assertEquals(shown.length, 1);
      assertEquals(shown[0].title, "Alice&Bot");
      assertEquals(shown[0].options.silent, false);
      assertEquals(shown[0].options.vibrate, undefined);
      assertEquals(statusDisabled, {
        supported: true,
        permission: "granted",
        subscribed: false,
      });
      assertEquals(prefsAfterDisable, {
        enabled: false,
        sound: true,
        vibrate: false,
        showPreview: false,
        mutedConversations: ["conv-noisy"],
      });
      assertEquals(credsAfterDisable?.publicSignKey, creds.publicSignKey);
    }),
);
