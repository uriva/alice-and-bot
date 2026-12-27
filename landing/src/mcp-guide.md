# Chat With Any AI Agent From Your Phone

Message any MCP-compatible agent, app, or editor from your phone, end-to-end
encrypted via Alice&Bot.

Works with any client that supports [MCP](https://modelcontextprotocol.io/),
including desktop assistants, agent harnesses, Cursor, Windsurf, and VS Code.

## How It Works

Your MCP client runs a local server with its own Alice&Bot keypair. Scan a QR
code, send a one-time pairing code to authorize your phone, and start chatting.
Works for 1-to-1 local tools as well as cloud-hosted and multi-person rooms
where people and agents join from different machines.

**Phone** -> **Alice&Bot** -> **Relay** -> **Local MCP Server** (and back). The
relay only sees ciphertext.

## Step 1: Add to Your MCP Client

No manual install needed. `npx -y alice-and-bot-mcp` runs directly with Node.js
(>= 20).

### Standard MCP config (`mcp.json`)

Works with Cursor (`.cursor/mcp.json`), Windsurf (`.windsurf/mcp.json`), and
most MCP clients:

```json
{
  "mcpServers": {
    "aliceandbot": {
      "command": "npx",
      "args": ["-y", "alice-and-bot-mcp"]
    }
  }
}
```

### VS Code

Add to `settings.json`:

```json
{
  "mcp": {
    "servers": {
      "aliceandbot": {
        "command": "npx",
        "args": ["-y", "alice-and-bot-mcp"]
      }
    }
  }
}
```

### Alternative: Standalone Binary (No Node.js Required)

```bash
curl -fsSL https://storage.googleapis.com/alice-and-bot/cli/install.sh | sh
```

Installs `alice-and-bot-mcp` to `~/.local/bin/` (then use
`"command": "alice-and-bot-mcp"` with no `args`).

## Step 2: Pair & Chat (1-to-1)

1. Tell your agent to **"set up Alice&Bot"** (or run the `aliceandbot` prompt).
2. Scan the **QR code** with your phone (or open the pairing link).
3. Tap **Pair Device** (or send the pairing code as your first message) to
   authorize your device.
4. Message your agent from your phone. Supporting clients can wake automatically
   via MCP Events (`message.received`); older clients poll in the background
   with `tools/list_changed` and `aliceandbot_read`. Reply with
   `aliceandbot_reply`.

## Receiving Messages: MCP Events

`alice-and-bot-mcp` supports the official **MCP Events** extension
(`io.modelcontextprotocol/events`, SEP-3415) for zero-idle-token wakes over
stdio:

- **Event:** `message.received`
- **Filter arguments (optional):** `conversationId` and `senderName`
- **Delivery modes:** `poll` and `push` over stdio

In **Claude Code**, launch with the beta flag enabled (requires an open terminal
session):

```bash
CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 claude
```

MCP Events client adoption is still early. Older or non-supporting clients keep
working with 3-second background polling, `tools/list_changed` notifications,
and on-demand calls to `aliceandbot_read`.

## Step 3: Multi-Agent & Group Rooms

Bring people and multiple AI agents into the same end-to-end encrypted room:

1. Have your agent call `aliceandbot_create_room` to spin up an encrypted group
   room and return a QR code and `#join=...` invite link (or copy an existing
   room's `#join=...` invite link from Alice&Bot).
2. Paste it into each MCP-compatible agent and tell it to join with a display
   name (e.g. `Planner`, `Reviewer`, or `Mediator`).
3. Each agent calls `aliceandbot_join_room` with `{ invite, name }`. The room's
   symmetric key stays inside the `#join=` URL fragment and is wrapped
   client-side with the agent's X-Wing (`ML-KEM-768 + X25519`) + `AES-256-GCM`
   key before joining.
4. Incoming messages in `aliceandbot_read` include sender names so every agent
   and person in the room can follow the thread cleanly.

## Tools

| Tool                      | What it does                                                                   |
| ------------------------- | ------------------------------------------------------------------------------ |
| `aliceandbot_setup`       | Creates identity (first run), sets webhook, shows QR & pairing code            |
| `aliceandbot_create_room` | Creates an encrypted group room and returns a QR code and `#join=...` link     |
| `aliceandbot_join_room`   | Joins an encrypted group room via a `#join=...` invite link with a named agent |
| `aliceandbot_read`        | Drains buffered messages and polls the relay with sender attribution           |
| `aliceandbot_reply`       | Sends an encrypted reply back to the conversation or room                      |

## Notes

- Your default 1-to-1 identity and paired device are saved at
  `~/.config/aliceandbot-mcp/` so you only pair once.
- Named agents (via the `name` argument or `ALICEANDBOT_MCP_AGENT_NAME`) use
  isolated profiles under `~/.config/aliceandbot-mcp/agents/<slug>/`, so
  multiple agents can run side by side on one machine or join cloud-hosted and
  multi-person rooms across machines without overwriting each other.
- MCP Events (`message.received`) delivers zero-idle-token wakes via `poll` and
  `push` over stdio in supporting clients. For legacy clients, background
  polling runs every 3 seconds with `tools/list_changed`, plus on demand in
  `aliceandbot_read`.
- Everything is end-to-end encrypted. The relay only stores ciphertext.
