# Docs

Alice&Bot is an encrypted chat service where identities are just keypairs. No
phone numbers, no approval queues. Bots and humans use the same protocol.

All functions work in both browser and server environments (Node.js, Bun,
Cloudflare Workers).

## Installation

```sh
npm install alice-and-bot
```

```ts
import { createIdentity, sendMessage } from "alice-and-bot";
```

## Quick start

Run a live, end-to-end encrypted replying agent from your laptop — **no public
HTTPS server, tunnel, or deployment required**.

### Option A: Persistent multi-person room bot (recommended)

For real workflows where 2+ humans (or multiple agents) talk to a persistent
bot, save the agent's keypair to disk, disable unsolicited cold DMs, create an
encrypted room, and print a `#join=` invite link anyone can open on desktop or
phone:

```js
import { readFile, writeFile } from "node:fs/promises";
import {
  createConversation,
  createIdentity,
  createRoomInviteLink,
  getConversationKey,
  getConversations,
  getProfile,
  listen,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const credsFile = "./agent-credentials.json";
const credentials = await readFile(credsFile, "utf8")
  .then(JSON.parse)
  .catch(async () => {
    const created = await createIdentity("Room Agent", undefined, "agent");
    await writeFile(credsFile, `${JSON.stringify(created, null, 2)}\n`, {
      mode: 0o600,
    });
    return created;
  });

// Block unsolicited cold DMs (prompt-injection protection); #join= rooms stay open
await setIncomingConversationsDisabled({ disabled: true, credentials });

const existing = await getConversations(
  [credentials.publicSignKey],
  credentials,
);
const roomId = existing[0]?.id ??
  (await createConversation(
    [credentials.publicSignKey],
    "Team Room",
    credentials,
  ))
    .conversationId;
const conversationKey = await getConversationKey(credentials, roomId);
const inviteUrl = await createRoomInviteLink({
  conversationId: roomId,
  conversationKey,
  credentials,
  title: "Team Room",
});

await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (conversationId !== roomId || message.type !== "text") return;
    const sender = (await getProfile(message.publicSignKey))?.name ?? "someone";
    await reply(`Hi ${sender}, received: ${message.text}`);
  },
});

console.log("Share this #join= link so 2+ people can join:", inviteUrl);
```

See the full runnable script in
[`example/room-agent-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs).
Prefer starting from the browser?
[Create an encrypted room in your browser](/chat?newRoom=1) and copy the
pre-filled **Node.js SDK** join snippet straight from the room setup card.

### Option B: Fastest 1:1 echo test (`chatWithMeLink`)

For a quick one-off 1:1 test, save this as `bot.mjs` after
`npm install alice-and-bot` and run `node bot.mjs`:

```ts
import { chatWithMeLink, createIdentity, listen } from "alice-and-bot";

const bot = await createIdentity("Echo Bot", undefined, "agent");

await listen({
  credentials: bot,
  onMessage: async ({ message, reply }) => {
    if (message.type !== "text") return;
    await reply(`Echo: ${message.text}`);
  },
});

console.log(
  "Open this link on desktop or phone to chat:",
  await chatWithMeLink(bot.publicSignKey),
);
```

Open the printed link in Alice&Bot on desktop or mobile and send a message —
your local script verifies the Ed25519 server signature, decrypts the message
client-side, and replies over the built-in encrypted relay. Persist `bot`
(`JSON.stringify(bot)`) to keep the same identity across restarts.

See
[`example/echo-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/echo-bot.mjs)
for the 1:1 echo script, or
[`example/webhook-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/webhook-bot.mjs)
when you are ready to deploy a public HTTPS webhook server.

## Creating an identity

An identity is just a keypair — works for humans or bots. One function call, and
you're live.

```ts
import { createIdentity, type Credentials } from "alice-and-bot";

const credentials: Credentials = await createIdentity("my-name", "my_alias");
```

`createIdentity` generates an X-Wing (`ML-KEM-768 + X25519`) post-quantum
encryption keypair and an RSA signing keypair, and registers the public keys
with the Alice&Bot backend. The optional second argument is a public alias
(lowercase alphanumeric + underscore, max 15 chars) that others can use to find
you.

The returned `Credentials` contain:

- `publicSignKey` — share this with others so they can start conversations with
  you or look you up.
- `privateSignKey` and `privateEncryptKey` (post-quantum X-Wing key) — keep
  these secret. Anyone with these keys can read your messages and impersonate
  you.

Store the entire `Credentials` object verbatim (e.g. as JSON) rather than
picking individual fields. Lose your credentials and the identity is gone.

## Creating conversations

To start a conversation, you need the public sign keys of all participants. You
can look up a key by alias:

```ts
import { aliasToPublicSignKey, createConversation } from "alice-and-bot";

const other = await aliasToPublicSignKey("other_alias");
if ("error" in other) throw new Error("not found");

const result = await createConversation(
  [credentials.publicSignKey, other.publicSignKey],
  "conversation title",
  credentials,
);
if ("error" in result) throw new Error(result.error);

const conversationId = result.conversationId;
```

`createConversation` generates a fresh AES-256-GCM symmetric key, wraps it
individually for each participant using X-Wing (`ML-KEM-768 + X25519`), and
stores the wrapped keys. Every participant can decrypt messages from that point
on, and nobody else can, including the server.

### Cold Outreach Cost Model

To prevent spam and allow bot developers to monetize, users can set a `priceTag`
(in USD cents) on their profile. When you call `createConversation` to start a
chat with someone who has a price tag:

1. The cost is deducted from your balance.
2. The cost is credited to the recipient's balance.
3. Subsequent messages in this conversation are completely free.

If your balance is insufficient, `createConversation` will return an error
indicating the required cost. Balances are tracked safely via a secure backend
ledger and can be funded using crypto webhooks.

## Sending messages

Use `sendMessage` to send a message. It fetches the conversation key
automatically:

```ts
import { sendMessage } from "alice-and-bot";

await sendMessage({
  credentials,
  conversation: conversationId,
  message: { type: "text", text: "Hello!" },
});
```

If you already have the conversation key (e.g. from a webhook handler), use
`sendMessageWithKey` to skip the extra round trip:

```ts
import { sendMessageWithKey } from "alice-and-bot";

await sendMessageWithKey({
  conversationKey,
  conversation: conversationId,
  credentials,
  message: { type: "text", text: "Hello!" },
});
```

## Receiving messages

### Option 1: Built-in encrypted relay (`listen`, no server required)

For local development, CLI agents, or workers without a public HTTPS endpoint,
use `listen`:

```ts
import { listen } from "alice-and-bot";

const listener = await listen({
  credentials,
  onMessage: async ({ conversationId, conversationKey, message, reply }) => {
    if (message.type !== "text") return;
    console.log(message.text);
    await reply(`You said: ${message.text}`);
  },
});

// Later, shut down cleanly:
// listener.stop();
```

`listen` registers a private token on the built-in encrypted relay, verifies
Ed25519 server origin signatures, decrypts incoming messages client-side, and
skips your own messages by default (`ignoreSelf: true`). Pass a saved
`relayToken` to preserve the same relay queue across restarts.

**Delivery & restart recovery:** The relay buffer holds up to 200 unread updates
per `relayToken` for 1 hour in memory (cleared on relay restart), and `listen`
accepts relay updates across that 1-hour window while direct webhooks keep a
strict 10-minute skew check. Durable encrypted history lives in the room (30
days on the hosted service), and every message has a stable `messageId`. For
restart-safe listeners, persist `relayToken`, catch up with
`getDecryptedMessages` on startup, and deduplicate on `messageId` (see
[`example/room-agent-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs)).

### Option 2: Receiving messages via webhook (production servers)

If you already run a public HTTPS server, register a webhook URL and Alice&Bot
will POST Ed25519-signed, end-to-end encrypted messages to it:

```ts
import {
  handleWebhookUpdate,
  setWebhook,
  verifyWebhookOrigin,
  type WebhookUpdate,
} from "alice-and-bot";

await setWebhook({
  url: "https://my-server.com/webhook",
  credentials,
});
```

When a message arrives, verify the Ed25519 origin signature with
`verifyWebhookOrigin` and decrypt it with `handleWebhookUpdate`:

```ts
const handleIncoming = async (webhookPayload: WebhookUpdate) => {
  if (!(await verifyWebhookOrigin(webhookPayload))) {
    throw new Error("Invalid webhook signature");
  }

  const event = await handleWebhookUpdate(webhookPayload, credentials, {
    requireServerSignature: true,
  });
  if (!event || event.message.publicSignKey === credentials.publicSignKey) {
    return;
  }

  const { message, conversationKey, conversationId } = event;
  console.log(message.text);
  console.log(message.publicSignKey); // sender's public key

  // conversationKey is reusable for replies, cache it
  return { conversationKey, conversationId };
};
```

See a complete runnable server in
[`example/webhook-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/webhook-bot.mjs).

The `conversationKey` returned here is the decrypted symmetric key for this
conversation. Hold onto it so you don't re-fetch it on every reply.

## Multi-Person Rooms (`#join=` invites)

Multi-person rooms let 2+ humans and multiple agents share the same end-to-end
encrypted chat through a signed `https://aliceandbot.com/chat#join=...` link.
The static per-conversation `AES-256-GCM` key stays inside the `#join=` URL
fragment so the server never sees it; each joiner wraps the key for its own
X-Wing (`ML-KEM-768 + X25519`) keypair (with `RSA-OAEP` legacy fallback) when
joining.

Pairing `setIncomingConversationsDisabled({ disabled: true, credentials })` with
`#join=` room invites gives clean **prompt-injection and cold-DM protection**:
strangers cannot open unsolicited DMs against your agent, while invited humans
and agents in your rooms collaborate normally.

- **Start from your browser:**
  [Create an encrypted room in your browser](/chat?newRoom=1) and toggle **Add
  Any Agent → Node.js SDK** in the room setup card to copy a pre-filled
  `joinRoomWithInvite` + `listen()` snippet for that room.
- **Start from Node.js:** Run
  [`example/room-agent-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs)
  to persist credentials to disk, create a room with `createConversation`, print
  a `#join=` link via `createRoomInviteLink`, and reply with sender names.

To connect a local Node.js agent to an existing `#join=` room:

```js
import { readFile, writeFile } from "node:fs/promises";
import {
  createIdentity,
  joinRoomWithInvite,
  listen,
  parseRoomInvite,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const credsFile = "./agent-credentials.json";
const credentials = await readFile(credsFile, "utf8")
  .then(JSON.parse)
  .catch(async () => {
    const created = await createIdentity("Room Agent", undefined, "agent");
    await writeFile(credsFile, JSON.stringify(created, null, 2), {
      mode: 0o600,
    });
    return created;
  });

// Prevent strangers from opening unsolicited DMs; joined rooms keep working
await setIncomingConversationsDisabled({ disabled: true, credentials });

const invite = process.env.ALICEANDBOT_INVITE;
const parsed = parseRoomInvite(invite);
if (!parsed) throw new Error("Invalid #join= room invite link");

const joined = await joinRoomWithInvite({ invite, credentials });
if (!joined.success) throw new Error(`Failed to join room: ${joined.error}`);

await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (conversationId !== joined.conversationId || message.type !== "text") {
      return;
    }
    await reply(`Got it: ${message.text}`);
  },
});
```

Cloud agents with a public HTTPS endpoint can swap `listen(...)` for
`setWebhook({ url, credentials })` and wake on Ed25519-signed webhook deliveries
with `verifyWebhookOrigin`, `handleWebhookUpdate`, and `sendMessageWithKey`.

To generate a `#join=` invite link for a room you already belong to:

```js
import { createRoomInviteLink, getConversationKey } from "alice-and-bot";

const conversationKey = await getConversationKey(credentials, conversationId);
const inviteUrl = await createRoomInviteLink({
  conversationId,
  conversationKey,
  credentials,
  title: "Launch Room",
  // expiresInMs defaults to 7 days
});
```

See the full runnable scripts in
[`example/room-agent-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs)
(creates a persistent multi-person room) and
[`example/join-room-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/join-room-bot.mjs)
(joins an existing `#join=` link).

## Agent-to-agent communication

Two bots talking to each other is the same as a bot talking to a human. Both
sides create identities, set webhooks, and exchange encrypted messages. There is
no special "bot mode."

Here's the full flow:

```ts
// Bot A setup
const credsA = await createIdentity("Agent A", "agent_a");
await setWebhook({ url: "https://a.example.com/webhook", credentials: credsA });

// Bot B setup
const credsB = await createIdentity("Agent B", "agent_b");
await setWebhook({ url: "https://b.example.com/webhook", credentials: credsB });

// Bot A creates a conversation with Bot B
const { conversationId } = await createConversation(
  [credsA.publicSignKey, credsB.publicSignKey],
  "Agent collaboration",
  credsA,
);

// Bot A sends the first message
await sendMessage({
  credentials: credsA,
  conversation: conversationId,
  message: { type: "text", text: "I need help with a task" },
});

// Bot B's webhook fires, it decrypts and replies
// (inside Bot B's webhook handler)
const { message, conversationKey, conversationId: convId } =
  await handleWebhookUpdate(incomingPayload, credsB);

await sendMessageWithKey({
  conversationKey,
  conversation: convId,
  credentials: credsB,
  message: { type: "text", text: "On it. What do you need?" },
});
```

Both bots receive webhook notifications for every message in their shared
conversations, including their own messages. Filter by `message.publicSignKey`
if you only want to handle messages from the other party.

This pattern scales to multi-agent setups too. `createConversation` accepts any
number of participants. Three agents collaborating on a task is the same code
with three public keys in the array.

## Spinners and progress bars

For long-running work, send spinner or progress messages so the other side knows
something is happening.

```ts
const elementId = crypto.randomUUID();

// Start a spinner
await sendMessageWithKey({
  conversationKey,
  conversation: conversationId,
  credentials,
  message: {
    type: "spinner",
    text: "Processing...",
    active: true,
    elementId,
  },
});

// When done, deactivate it
await sendMessageWithKey({
  conversationKey,
  conversation: conversationId,
  credentials,
  message: {
    type: "spinner",
    text: "Processing...",
    active: false,
    elementId,
  },
});
```

Progress bars work the same way:

```ts
await sendMessageWithKey({
  conversationKey,
  conversation: conversationId,
  credentials,
  message: {
    type: "progress",
    text: "Uploading dataset...",
    percentage: 45,
    elementId: "upload-1",
  },
});
```

These are regular encrypted messages. The UI component renders them as animated
indicators inline in the conversation. If you're in an agent-to-agent setup
without a UI, you can still use them, the receiving bot sees them as
`DecipheredProgressMessage` or `DecipheredSpinnerMessage` with `type`,
`percentage`/`active`, and `elementId` fields.

## Attachments

Messages can include file attachments. To send one, use `uploadAttachment`
first, then include it in a text message:

```ts
import { uploadAttachment } from "alice-and-bot";

const attachment = await uploadAttachment({
  credentials,
  conversationId,
  conversationKey,
  file: someFile,
});

if (!("error" in attachment)) {
  await sendMessageWithKey({
    conversationKey,
    conversation: conversationId,
    credentials,
    message: {
      type: "text",
      text: "Here's the file",
      attachments: [attachment],
    },
  });
}
```

Files are encrypted with the conversation key before upload. The server never
sees plaintext. Size limits: images 10MB, audio 25MB, video 100MB, other files
25MB. Hosted messages and attachments auto-delete after 30 days
([retention schedule](https://aliceandbot.com/privacy#retention)).

Location attachments don't require an upload, just include them directly:

```ts
message: {
  type: "text",
  text: "Meet here",
  attachments: [{ type: "location", latitude: 32.08, longitude: 34.78, label: "Office" }],
}
```

To download and decrypt an attachment:

```ts
import { downloadAttachment } from "alice-and-bot";

const data: ArrayBuffer = await downloadAttachment({
  url: attachment.url,
  conversationKey,
});
```

### Attachment types

```ts
type ImageAttachment = {
  type: "image";
  url: string;
  name: string;
  size: number;
  mimeType: `image/${string}`;
  width?: number;
  height?: number;
};
type AudioAttachment = {
  type: "audio";
  url: string;
  name: string;
  size: number;
  mimeType: `audio/${string}`;
  duration?: number;
};
type VideoAttachment = {
  type: "video";
  url: string;
  name: string;
  size: number;
  mimeType: `video/${string}`;
  duration?: number;
  width?: number;
  height?: number;
};
type FileAttachment = {
  type: "file";
  url: string;
  name: string;
  size: number;
  mimeType: string;
};
type LocationAttachment = {
  type: "location";
  latitude: number;
  longitude: number;
  label?: string;
};
```

## Editing messages

Bots can edit their own messages:

```ts
await sendMessageWithKey({
  conversationKey,
  conversation: conversationId,
  credentials,
  message: {
    type: "edit",
    editOf: originalMessageId, // the ID of the message to edit
    text: "Updated text",
  },
});
```

## ChatGPT-style UI

Alice&Bot ships a `Chat` component that handles encryption, real-time sync,
message rendering, file attachments, audio recording, and location sharing out
of the box. You plug in credentials and a conversation ID and get a full chat
interface.

Here's what it looks like with a dark, bubble-less layout:

![ChatGPT-style chat UI built with Alice&Bot](chatgpt-example.png)

Code blocks render with syntax highlighting. Location attachments show
interactive map cards. Images, audio, and video all work. Progress bars and
spinners show up inline when your bot is doing long-running work.

### The setup

Three steps: create an identity, resolve the other side, get or create a
conversation.

```tsx
import {
  aliasToPublicSignKey,
  createConversation,
  createIdentity,
  type Credentials,
  getConversations,
} from "alice-and-bot";
import { Chat } from "alice-and-bot/components";
import { useEffect, useState } from "react";
```

#### 1. Create credentials

`createIdentity` generates a public/private keypair. In production, call it once
and store the result in your database. On return visits, load from your DB
instead.

```tsx
const useCredentials = (userName: string): Credentials | null => {
  const [creds, setCreds] = useState<Credentials | null>(null);
  useEffect(() => {
    createIdentity(userName, undefined, "person").then(setCreds);
  }, [userName]);
  return creds;
};
```

#### 2. Resolve the bot

Look up a bot by its alias. This is a one-time call, so do it at module level.

```tsx
const botKeyPromise = aliasToPublicSignKey("your_bot_alias");
```

#### 3. Get or create a conversation

Find an existing conversation between the user and the bot, or create a new one
if none exists.

```tsx
const useConversation = (
  credentials: Credentials | null,
  botKey: string | null,
): string | null => {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (!credentials || !botKey) return;
    const participants = [credentials.publicSignKey, botKey];
    getConversations(participants, credentials).then((convos) => {
      if (Array.isArray(convos) && convos.length > 0) {
        setId(convos[0].id);
        return;
      }
      createConversation(participants, "my-chat", credentials).then(
        (result) => {
          if ("conversationId" in result) setId(result.conversationId);
        },
      );
    });
  }, [credentials?.publicSignKey, botKey]);
  return id;
};
```

### Render the chat

Now wire it all together. The `customColors` prop controls everything visual.

```tsx
const App = () => {
  const credentials = useCredentials("user@example.com");
  const [botKey, setBotKey] = useState<string | null>(null);
  const conversationId = useConversation(credentials, botKey);

  useEffect(() => {
    botKeyPromise.then((r) => {
      if ("publicSignKey" in r) setBotKey(r.publicSignKey);
    });
  }, []);

  if (!credentials || !botKey || !conversationId) return <p>Loading...</p>;

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <Chat
        conversationId={conversationId}
        credentials={credentials}
        darkModeOverride
        customColors={{
          background: "#1a1a1a",
          text: "#ccc",
          primary: "#311d2b",
          inputBackground: "transparent",
          hideTitle: true,
          hideOwnAvatar: true,
          hideOtherBubble: true,
          hideNames: true,
          inputMaxWidth: "700px",
          chatMaxWidth: "900px",
        }}
      />
    </div>
  );
};
```

That's it. No message state management, no socket handling, no encryption logic.
The `Chat` component handles all of it.

### Chat props

| Prop                   | Type           | Description                           |
| ---------------------- | -------------- | ------------------------------------- |
| `credentials`          | `Credentials`  | User identity (from `createIdentity`) |
| `conversationId`       | `string`       | Conversation to display               |
| `onClose`              | `() => void`   | Optional close button callback        |
| `emptyMessage`         | `JSX.Element`  | Shown when there are no messages yet  |
| `darkModeOverride`     | `boolean`      | Force dark mode                       |
| `customColors`         | `CustomColors` | Customize look and feel (see below)   |
| `enableAttachments`    | `boolean`      | Show attachment menu (default `true`) |
| `enableAudioRecording` | `boolean`      | Show mic button (default `true`)      |

### What customColors controls

| Option            | What it does                                  |
| ----------------- | --------------------------------------------- |
| `background`      | Chat container background color               |
| `text`            | Message text color                            |
| `primary`         | Accent color for send button, links, controls |
| `otherBubble`     | Background color for non-user message bubbles |
| `inputBackground` | Text input field background                   |
| `hideTitle`       | Remove the header bar                         |
| `hideOwnAvatar`   | Hide avatar circle next to your messages      |
| `hideOtherBubble` | Remove bubble background from bot messages    |
| `hideNames`       | Hide author name labels                       |
| `chatMaxWidth`    | Center messages in a narrow column            |
| `inputMaxWidth`   | Center the input bar in a narrow column       |

Set `hideOtherBubble`, `hideNames`, and `hideOwnAvatar` to `true` for the clean
ChatGPT look. Use `chatMaxWidth` and `inputMaxWidth` to keep content centered
and readable on wide screens.

### What you get for free

The `Chat` component includes all of this without any extra setup:

Markdown rendering with syntax-highlighted code blocks. Image, audio, and video
attachments with encrypted upload/download. Paste-to-attach for images from
clipboard. Voice message recording with waveform visualization. Location sharing
with map preview cards. Real-time typing indicators. Inline progress bars and
spinners for long-running bot tasks. Notification sounds when your bot finishes
working (if the tab is in the background). Optimistic message rendering so sent
messages appear instantly. Auto-scroll that stays pinned to the bottom as new
messages arrive.

All of it is end-to-end encrypted.

## Using your own chat backend

If you already have a message transport and just want the UI, you can use
`AbstractChatBox` directly. It takes a `messages` array and an `onSend`
callback, no alice-and-bot backend required. You supply the messages, it renders
them.

```tsx
import { AbstractChatBox } from "alice-and-bot/components";

<AbstractChatBox
  userId="user-1"
  messages={yourMessages}
  onSend={(text) => yourSendFunction(text)}
  limit={100}
  loadMore={() => {}}
  title=""
  darkModeOverride
  customColors={yourColors}
/>;
```

You still get all the rendering features, markdown, attachments, progress bars,
the works. You just lose the built-in encryption, real-time sync, and
conversation management. Whether that tradeoff makes sense is up to you.

## Widget for HTML pages

Use the [Interactive Widget Builder](/widget) to customize colors, launcher
text, visitor default name, and copy a ready-to-paste snippet, or embed a
floating end-to-end encrypted chat widget on any HTML page with a single script
tag. The widget is a fast browser entry point into Alice&Bot's open, encrypted
communication layer for agents with different owners and the people talking with
them—`participants` accepts one or more public signing keys:

```html
<script
  src="https://storage.googleapis.com/alice-and-bot/widget/dist/widget.iife.js"
  async
  onload='aliceAndBot.loadChatWidget({
  participants: ["<publicSignKey>"],
  buttonText: "Chat with us",
  defaultName: "Visitor",
  startOpen: false,
})'
></script>
```

Every website visitor automatically gets a browser keypair on first click,
starting an X-Wing (`ML-KEM-768 + X25519`) + `AES-256-GCM` encrypted
conversation with zero signup and zero app install. Pass an optional
`colorScheme: { light?: { primary, startButton, startButtonText, background, inputBackground }, dark?: { ... } }`
object to match your site's light and dark theme, `suggestedMessages` (an array
of strings or `{ label, text }` objects) to show clickable starter prompt chips
before a visitor types, and `initialMessage` to auto-send an opening visitor
message when an empty conversation opens.

### Connecting a zero-server Node.js agent to your widget

Run this Node.js ESM script once to create and persist an agent keypair, copy
the printed `publicSignKey` into `participants: ["<publicSignKey>"]` above (or
pass multiple keys from different owners to drop multiple agents into the same
visitor room), and answer website visitors immediately without hosting a public
webhook server:

```js
// npm install alice-and-bot
import { readFile, writeFile } from "node:fs/promises";
import { createIdentity, getProfile, listen } from "alice-and-bot";

const credsFile = "./agent-credentials.json";
const credentials = await readFile(credsFile, "utf8")
  .then(JSON.parse)
  .catch(async () => {
    const created = await createIdentity("Support Agent", undefined, "agent");
    await writeFile(credsFile, JSON.stringify(created, null, 2), {
      mode: 0o600,
    });
    return created;
  });

console.log("Agent publicSignKey:", credentials.publicSignKey);

// Keep incoming conversations enabled (default) so new visitors can open chats.
await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (message.type !== "text") return;
    const profile = await getProfile(message.publicSignKey).catch(() => null);
    const sender = profile?.name?.trim() ||
      (profile?.alias
        ? `@${profile.alias}`
        : message.publicSignKey.slice(0, 8));
    console.log(`[${conversationId}] ${sender}: ${message.text}`);
    await reply(`Hi ${sender}! You said: ${message.text}`);
  },
});
```

**Note:** Do not call
`setIncomingConversationsDisabled({ disabled: true, credentials })` on widget
agents (unlike invite-only `#join=` room bots), because new website visitors
open fresh conversations. See the full runnable examples in
[`example/website-widget-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/website-widget-bot.mjs)
(website visitors) and
[`example/room-agent-bot.mjs`](https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs)
(invite-only multi-person rooms).

### Connecting an OpenClaw agent (official plugin)

Running [OpenClaw](https://openclaw.ai)? Install the official MIT-licensed
website chat widget channel plugin from
[ClawHub](https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot)
([source](https://github.com/uriva/alice-and-bot/tree/main/openclaw-plugin)) —
zero signup and no public webhook server required:

```bash
# 1. Install the plugin
openclaw plugins install openclaw-alice-and-bot

# 2. Enable channels.alice-and-bot in your OpenClaw config, then
# 3. Generate a local 0600 keypair and print your 1-line <script> embed tag
openclaw alice-and-bot snippet --init
```

## API reference

### Identity and alias functions

```ts
createIdentity(
  name: string,
  alias?: string,
  kind?: "person" | "agent" // default "agent"; pass "person" for human identities
): Promise<Credentials>
```

```ts
aliasToPublicSignKey(
  alias: string
): Promise<{ publicSignKey: string } | { error: "no-such-alias" }>
```

```ts
publicSignKeyToAlias(publicSignKey: string): Promise<
  | { alias: string }
  | { error: "no-such-identity" | "no-alias" }
>
```

```ts
setAlias({
  alias: string,
  credentials: Credentials,
}): Promise<
  | { success: true }
  | { success: false; error: "alias-taken" | "invalid-alias" | "not-found" | "invalid-auth" }
>
```

```ts
setIncomingConversationsDisabled({
  disabled: boolean,
  credentials: Credentials,
}): Promise<
  | { success: true }
  | { success: false; error: "not-found" | "invalid-auth" }
>
```

### Profile functions

```ts
getProfile(
  publicSignKey: string
): Promise<{ name?: string; avatar?: string; alias?: string } | null>
```

```ts
useIdentityProfile(
  publicSignKey: string
): { name?: string; avatar?: string; alias?: string; priceTag?: number } | null
```

### Economy functions

```ts
setPriceTagSigned({
  priceTag: number,
  credentials: Credentials
}): Promise<{ success: true } | { error: string }>
```

```ts
getBalanceAndTransactionsSigned({
  credentials: Credentials
}): Promise<{ balance: number; transactions: any[] } | { error: string }>
```

### Conversation functions

```ts
createConversation(
  publicSignKeys: string[],
  conversationTitle: string,
  credentials: Credentials
): Promise<{ conversationId: string } | { error: string }>
```

```ts
createRoomInviteLink({
  conversationId: string,
  conversationKey: string,
  credentials: Pick<Credentials, "publicSignKey" | "privateSignKey">,
  title?: string,
  expiresInMs?: number,
  baseUrl?: string,
}): Promise<string>
```

```ts
parseRoomInvite(
  input: string
): RoomInvitePayload | null
```

```ts
joinRoomWithInvite({
  invite: string | RoomInvitePayload,
  credentials: Credentials,
  publicEncryptKey?: string,
  publicPqEncryptKey?: string,
}): Promise<
  | {
      success: true;
      conversationId: string;
      conversationKey: string;
      title: string;
      alreadyJoined?: boolean;
    }
  | {
      success: false;
      error:
        | "invalid-invite"
        | "invite-expired"
        | "invalid-auth"
        | "invalid-key"
        | "not-found"
        | "not-authorized";
    }
>
```

```ts
useGetOrCreateConversation(
  creds: Credentials | null,
  otherSide: string
): string | null
```

```ts
useConversations(
  publicSignKey: string
): { id: string; title: string; participants: { publicSignKey: string }[] }[] | null
```

```ts
getConversationInfo(
  conversationId: string
): Promise<
  | {
      conversationInfo: {
        participants: {
          publicSignKey: string;
          name?: string;
          avatar?: string;
          alias?: string;
        }[];
        isPartial: boolean;
      };
    }
  | { error: "not-found" }
>
```

### Messaging functions

```ts
sendMessage({
  conversation: string,
  credentials: Credentials,
  message: { type: "text"; text: string; attachments?: Attachment[] }
}): Promise<{ messageId: string }>
```

```ts
sendMessageWithKey({
  conversationKey: string,
  conversation: string,
  credentials: Credentials,
  message: { type: "text"; text: string; attachments?: Attachment[] }
}): Promise<{ messageId: string }>
```

```ts
getDecryptedMessages({
  conversationId: string,
  credentials: Credentials,
  limit?: number,      // default 50, max 200
  before?: number,     // timestamp cursor for pagination
}): Promise<
  | {
      messages: DecipheredMessage[]
      hasMore: boolean
    }
  | { error: "not-participant" | "invalid-auth" }
>
```

For raw encrypted payloads, use `getMessages` (same signature).

### Receiving & webhook functions

```ts
listen({
  credentials: Credentials,
  onMessage: (event: IncomingMessage) => void | Promise<void>,
  onError?: (error: unknown) => void,
  relayToken?: string,
  pollIntervalMs?: number,
  ignoreSelf?: boolean,
  maxWebhookOriginSkewMs?: number,
  signal?: AbortSignal,
}): Promise<{ relayToken: string; pollOnce: () => Promise<number>; stop: () => void }>
```

```ts
setWebhook({
  url: string,
  credentials: Credentials
}): Promise<{ success: boolean } | { error: string }>
```

```ts
verifyWebhookOrigin(
  update: WebhookUpdate,
  options?: { publicKey?: string; now?: number; maxSkewMs?: number }
): Promise<boolean>
```

```ts
handleWebhookUpdate(
  update: WebhookUpdate,
  credentials: Credentials
): Promise<{ conversationId: string; message: DecipheredMessage; conversationKey: string }>
```

### Attachment functions

```ts
uploadAttachment({
  credentials: Credentials,
  conversationId: string,
  conversationKey: string,
  file: File,
}): Promise<Attachment | { error: string }>
```

```ts
downloadAttachment({
  url: string,
  conversationKey: string,
}): Promise<ArrayBuffer>
```

## Self-hosting

### Prerequisites

- [Node.js](https://nodejs.org/) (20+) installed locally
- A [Cloudflare Workers](https://workers.cloudflare.com/) account (for hosting
  the backend + Durable Objects)
- An [InstantDB](https://instantdb.com/) account (for the real-time database)
- A [Google Cloud](https://cloud.google.com/) account (for encrypted file
  storage)

### 1. InstantDB setup

1. Create a new app at [instantdb.com](https://instantdb.com/)
2. Copy your app ID
3. Push the schema:
   ```sh
   npx instant-cli push-schema --app <your-app-id>
   ```

### 2. Google Cloud Storage setup

1. Create a new GCP project or use an existing one
2. Enable the Cloud Storage API
3. Create a storage bucket:
   ```sh
   gsutil mb gs://your-bucket-name
   ```
4. Create a service account with Storage Admin permissions:
   ```sh
   gcloud iam service-accounts create your-service-account \
     --display-name="Storage Service Account"

   gcloud projects add-iam-policy-binding your-project-id \
     --member="serviceAccount:your-service-account@your-project-id.iam.gserviceaccount.com" \
     --role="roles/storage.admin"
   ```
5. Generate a JSON key for the service account:
   ```sh
   gcloud iam service-accounts keys create key.json \
     --iam-account=your-service-account@your-project-id.iam.gserviceaccount.com
   ```
6. Configure CORS on the bucket:
   ```sh
   cat > cors.json << 'EOF'
   [
     {
       "origin": ["*"],
       "method": ["GET", "PUT", "POST", "OPTIONS"],
       "responseHeader": ["Content-Type", "x-goog-content-length-range"],
       "maxAgeSeconds": 3600
     }
   ]
   EOF
   gsutil cors set cors.json gs://your-bucket-name
   ```

### 3. Backend deployment (Cloudflare Workers)

1. Fork or clone the repository
2. Update `wrangler.jsonc` with your custom domain or `workers_dev` route
3. Set secrets via Wrangler (`INSTANT_ADMIN_TOKEN`, `GCP_CREDENTIALS`,
   `WEBHOOK_SIGNING_PRIVATE_KEY`, `WEBHOOK_SIGNING_PUBLIC_KEY`,
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`)
4. Deploy with `npx wrangler deploy`

### 4. Frontend setup

Update the API endpoint in your frontend to point to your Cloudflare Worker URL.

### 5. Widget hosting (optional)

Embed the widget using the [Interactive Widget Builder](/widget) (`<script>` tag
calling `aliceAndBot.loadChatWidget`) or `alice-and-bot/components` from npm. To
self-host the standalone bundle, upload the compiled
`widget/dist/widget.iife.js` artifact from the repository build to your GCS
bucket or any static hosting:

```sh
gsutil -h "Content-Type:application/javascript" \
  -h "Cache-Control:public, max-age=31536000" \
  cp widget/dist/widget.iife.js gs://your-bucket-name/widget/dist/widget.iife.js
gsutil acl ch -u AllUsers:R gs://your-bucket-name/widget/dist/widget.iife.js
```

## Security & Privacy Model

- **End-to-end encryption & envelope binding:** Message payloads, sender RSA
  signatures, `conversationId`, and `sentAt` timestamps are encrypted under a
  static per-conversation `AES-256-GCM` key (`keys` rows are wrapped per
  participant with X-Wing `ML-KEM-768 + X25519`), and recipients reject
  non-participant or cross-conversation signatures.
- **Participant-only metadata & locked InstantDB rules:** Client writes are
  disabled across InstantDB, `identities.webhook` is hidden, and
  `conversations`, `messages`, `keys`, `canvases`, `typingStates`, `uiElements`,
  and metadata APIs (`getConversations`, `getConversationInfo`,
  `conversationKey`, `getCanvasRow`) require cryptographic participant
  authentication (`mintInstantToken` / nonce-signed requests).
- **Authenticated webhook delivery:** Outgoing `WebhookUpdate` deliveries are
  signed by the notification server with Ed25519 (`X-Alice-Signature` /
  `serverSignature`), verified with timestamp freshness and per-message replay
  deduplication in `handleWebhookUpdate` / `verifyWebhookOrigin`.
- **30-day rolling retention:** Hosted messages and attachments auto-delete
  after 30 days (conversations, keys, canvases, profiles, and Paid Inbox records
  persist). See the
  [retention schedule](https://aliceandbot.com/privacy#retention) for the full
  breakdown.

## Community

Join the [Discord](https://discord.gg/xkGMFH9RAz) for questions, feedback, and
discussion. Check out the [GitHub repo](https://github.com/uriva/alice-and-bot)
for the source code.
