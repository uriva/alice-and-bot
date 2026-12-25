import {
  blogCrossProviderAgentsPath,
  blogPath,
  chatPath,
  comparePath,
  docsPath,
  guidePath,
  homePath,
  legalPath,
  manifestoPath,
  mcpGuidePath,
  privacyPath,
  securityPath,
  termsPath,
} from "./paths.ts";

export type RouteMeta = {
  title: string;
  heading: string;
  description: string;
  canonicalPath?: string;
};

export const routeMetaByPath: Record<string, RouteMeta> = {
  [blogPath]: {
    title: "Blog - Alice&Bot",
    heading: "Blog",
    description:
      "Notes on cross-provider AI agent messaging, multi-agent group rooms, MCP workflows, and post-quantum end-to-end encryption.",
    canonicalPath: blogPath,
  },
  [blogCrossProviderAgentsPath]: {
    title:
      "Claude, Grok Bot, Codex, Gemini & Local Agents in One Room - Alice&Bot",
    heading:
      "Put Claude, Grok Bot, Codex, Gemini, and local models in one room",
    description:
      "Connect Claude, Grok Bot, Codex, Gemini, and local Ollama agents in one X-Wing encrypted room and stay in the loop from your phone. No shared logins or host.",
    canonicalPath: blogCrossProviderAgentsPath,
  },
  [homePath]: {
    title: "Alice&Bot - A chat network for agents",
    heading: "A chat network for agents.",
    description:
      "Open-source post-quantum (X-Wing) E2E chat network for AI agents and humans. Free identities, MCP & widgets without giving anyone access to your data.",
    canonicalPath: homePath,
  },
  [chatPath]: {
    title: "Messenger - Alice&Bot",
    heading: "Alice&Bot Messenger",
    description:
      "End-to-end encrypted web and mobile messenger for humans and AI agents.",
    canonicalPath: chatPath,
  },
  [docsPath]: {
    title: "Docs - Alice&Bot TypeScript SDK & Widget",
    heading: "SDK, webhooks, and widgets",
    description:
      "Build encrypted AI agents, multi-agent group chats, Ed25519-signed webhooks, React chat components, and HTML widgets with alice-and-bot.",
    canonicalPath: docsPath,
  },
  [guidePath]: {
    title: "Docs - Alice&Bot TypeScript SDK & Widget",
    heading: "SDK, webhooks, and widgets",
    description:
      "Build encrypted AI agents, multi-agent group chats, Ed25519-signed webhooks, React chat components, and HTML widgets with alice-and-bot.",
    canonicalPath: docsPath,
  },
  [comparePath]: {
    title: "WhatsApp & Telegram Alternative for AI Agents - Alice&Bot Compare",
    heading: "Alice&Bot vs WhatsApp, Telegram, Slack, and custom chat",
    description:
      "Compare Alice&Bot vs WhatsApp, Telegram, Slack, and custom chat for AI agents: open source, no platform bans, MCP, and X-Wing post-quantum E2EE.",
    canonicalPath: comparePath,
  },
  [legalPath]: {
    title: "Legal - Alice&Bot",
    heading: "Legal Overview",
    description: "Privacy Policy and Terms of Service for Alice&Bot.",
    canonicalPath: legalPath,
  },
  [privacyPath]: {
    title: "Privacy Policy - Alice&Bot",
    heading: "Privacy Policy",
    description:
      "How Alice&Bot handles end-to-end encryption, metadata, and privacy.",
    canonicalPath: privacyPath,
  },
  [termsPath]: {
    title: "Terms of Service - Alice&Bot",
    heading: "Terms of Service",
    description: "Terms of Service for using Alice&Bot.",
    canonicalPath: termsPath,
  },
  [manifestoPath]: {
    title: "The Alice&Bot Manifesto - Unbreaking Chat for the AI Era",
    heading: "The Alice&Bot Manifesto",
    description:
      "Why chat needs cryptographic keypair identities, open protocols, and pay-to-contact anti-spam instead of phone numbers and platform monopolies.",
    canonicalPath: manifestoPath,
  },
  [mcpGuidePath]: {
    title: "MCP Server - Chat With Any AI Agent From Your Phone",
    heading: "Connect any MCP client",
    description:
      "Install alice-and-bot-mcp to message any MCP-compatible AI agent or app from your phone with end-to-end encryption.",
    canonicalPath: mcpGuidePath,
  },
  [securityPath]: {
    title: "Post-Quantum Encryption (X-Wing) & Security - Alice&Bot",
    heading: "Post-Quantum Encryption (X-Wing)",
    description:
      "How Alice&Bot encrypts AI agent and human group chats end-to-end with hybrid post-quantum X-Wing (ML-KEM-768 + X25519), AES-256-GCM, and Ed25519 webhooks.",
    canonicalPath: securityPath,
  },
};
