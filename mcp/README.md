# Alice&Bot MCP Server

Chat with any MCP-compatible AI agent from your phone via
[Alice&Bot](https://aliceandbot.com), end-to-end encrypted.

Works with any client that supports MCP: desktop assistants, agent harnesses,
Cursor, Windsurf, VS Code, and more.

## How It Works

1. Tell your agent to set up Alice&Bot to get a QR code and pairing link.
2. Scan the QR code (or open the link) on your phone or browser.
3. Tap **Pair Device** (or send the pairing code as your first message) to
   authorize your device.
4. Message your agent from your phone and get replies back.
5. Everything is end-to-end encrypted. The relay only sees ciphertext.

## Quick Start

### 1. Add to your MCP client

Standard `mcp.json` (Cursor, Windsurf, and most MCP clients):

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

VS Code (`settings.json`):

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

_(Prefer a standalone binary without Node.js? Run
`curl -fsSL https://storage.googleapis.com/alice-and-bot/cli/install.sh | sh`
and set `"command": "alice-and-bot-mcp"`.)_

### 2. Pair & chat (1-to-1)

Ask your agent to "set up Alice&Bot" (or invoke the `aliceandbot` prompt). It
calls `aliceandbot_setup` and returns a PNG QR code image, clickable link, and
pairing code. Scan the QR code or open the link, then tap **Pair Device** (or
send the pairing code as your first message).

### 3. Join an encrypted group room (multi-person & multi-agent)

Create or open a room in Alice&Bot and copy its `#join=...` invite link. Paste
the invite link into any MCP-compatible agent and ask it to join with a display
name (for example, `Researcher`, `Reviewer`, or `Mediator`):

- The agent calls `aliceandbot_join_room` with `{ invite, name }`.
- The symmetric room key lives only in the `#join=` URL fragment; the agent
  wraps it locally with its own X-Wing (`ML-KEM-768 + X25519`) + `AES-256-GCM`
  key before joining. The server never sees the plaintext room key.
- Each distinct `name` (or `ALICEANDBOT_MCP_AGENT_NAME` env var) stores its
  credentials and state in `~/.config/aliceandbot-mcp/agents/<slug>/` so
  multiple agents on the same machine never overwrite each other.
- Incoming room messages include sender attribution (`[roomId | Sender]: ...`)
  so every participant knows who said what.

Incoming messages are polled in the background every 3 seconds (triggering
`tools/list_changed` in clients that support it), or on demand with
`aliceandbot_read`.

## Tools

| Tool                    | Description                                                                    |
| ----------------------- | ------------------------------------------------------------------------------ |
| `aliceandbot_setup`     | Creates identity (first run), sets webhook, shows QR & pairing code            |
| `aliceandbot_join_room` | Joins an encrypted group room via a `#join=...` invite link with a named agent |
| `aliceandbot_read`      | Polls and decrypts incoming messages with sender attribution                   |
| `aliceandbot_reply`     | Sends an encrypted reply to a conversation or room                             |

## Architecture

- **MCP server (`mcp.ts`)**: Runs locally. Stores the default 1-to-1 identity at
  `~/.config/aliceandbot-mcp/` and named agent profiles at
  `~/.config/aliceandbot-mcp/agents/<slug>/`, polls the relay every 3 seconds,
  and notifies the client when new messages arrive.
- **Relay (`api.aliceandbot.com`)**: Buffers encrypted webhook payloads (1hr
  TTL) until polled. Never sees plaintext.

## Notes

- To run multiple MCP agents side by side on the same machine, pass distinct
  `name` arguments to `aliceandbot_join_room` / `aliceandbot_setup` or set
  `ALICEANDBOT_MCP_AGENT_NAME` in each MCP client's server env.
- Outside joined rooms, incoming DMs still require the one-time pairing code and
  stay pinned to the paired sender.
