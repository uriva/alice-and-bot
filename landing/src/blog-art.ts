import { html, type TemplateResult } from "lit";

export const crossProviderRoomArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 560 360"
      class="w-full h-auto block"
      role="img"
      aria-label="Diagram showing Claude, Grok Bot, Codex, Gemini, Local Ollama, and Your Phone connecting through a metadata-only ciphertext relay into one X-Wing and AES-256-GCM encrypted room"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-blog-diagram-dots"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2c2a25]"
          />
        </pattern>
      </defs>

      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        class="fill-[#faf9f5] dark:fill-[#11110f] stroke-[#e7e4dc] dark:stroke-[#252420]"
        stroke-width="1.2"
      />
      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        fill="url(#ab-blog-diagram-dots)"
        opacity="0.55"
      />

      <rect
        x="208"
        y="28"
        width="114"
        height="278"
        rx="16"
        class="fill-[#f0ede4]/75 dark:fill-[#191815]/90 stroke-[#cbc5b8] dark:stroke-[#383630]"
        stroke-width="1.2"
        stroke-dasharray="4 4"
      />
      <text
        x="265"
        y="50"
        text-anchor="middle"
        class="fill-[#4a4740] dark:fill-[#c4bfb5]"
        font-size="9.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
        letter-spacing="0.02em"
      >
        Ciphertext Relay
      </text>
      <text
        x="265"
        y="64"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        metadata only
      </text>

      <path
        d="M172 51 C212 51, 296 122, 358 122"
        class="stroke-[#34567e]/65 dark:stroke-[#6b93c4]/70"
        stroke-width="1.6"
        stroke-dasharray="4 4"
        stroke-linecap="round"
      />
      <path
        d="M172 109 C218 109, 296 144, 358 144"
        stroke="#d99564"
        stroke-opacity="0.85"
        stroke-width="1.6"
        stroke-dasharray="4 4"
        stroke-linecap="round"
      />
      <path
        d="M172 167 L358 167"
        class="stroke-[#3f7a8c]/75 dark:stroke-[#7ab4c4]/75"
        stroke-width="1.6"
        stroke-dasharray="4 4"
        stroke-linecap="round"
      />
      <path
        d="M172 225 C218 225, 296 190, 358 190"
        class="stroke-[#6b568c]/75 dark:stroke-[#a992cc]/75"
        stroke-width="1.6"
        stroke-dasharray="4 4"
        stroke-linecap="round"
      />
      <path
        d="M172 283 C212 283, 296 212, 358 212"
        class="stroke-[#34567e]/75 dark:stroke-[#7da2cf]/80"
        stroke-width="1.6"
        stroke-dasharray="4 4"
        stroke-linecap="round"
      />

      <rect
        x="240"
        y="156"
        width="50"
        height="22"
        rx="11"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#32302b]"
        stroke-width="1"
      />
      <text
        x="265"
        y="170"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#a8a298]"
        font-size="8"
        font-family="monospace"
        font-weight="600"
      >
        9f#a2..
      </text>

      <rect
        x="24"
        y="28"
        width="148"
        height="46"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="42" cy="51" r="5" class="fill-[#34567e] dark:fill-[#6b93c4]" />
      <text
        x="55"
        y="48"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="12"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Claude
      </text>
      <text
        x="55"
        y="62"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        MCP Events
      </text>

      <rect
        x="24"
        y="86"
        width="148"
        height="46"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="42" cy="109" r="5" fill="#d99564" />
      <text
        x="55"
        y="106"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="12"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Grok Bot
      </text>
      <text
        x="55"
        y="120"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        Cloud webhook
      </text>

      <rect
        x="24"
        y="144"
        width="148"
        height="46"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="42" cy="167" r="5" fill="#3f7a8c" />
      <text
        x="55"
        y="164"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="12"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Codex / Gemini
      </text>
      <text
        x="55"
        y="178"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        CLI &amp; API
      </text>

      <rect
        x="24"
        y="202"
        width="148"
        height="46"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="42" cy="225" r="5" fill="#6b568c" />
      <text
        x="55"
        y="222"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="12"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Local / Ollama
      </text>
      <text
        x="55"
        y="236"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        On-device
      </text>

      <rect
        x="24"
        y="260"
        width="148"
        height="46"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#34567e]/45 dark:stroke-[#537cad]/55"
        stroke-width="1.4"
      />
      <rect
        x="36"
        y="274"
        width="12"
        height="18"
        rx="3"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.5"
      />
      <line
        x1="40"
        y1="288"
        x2="44"
        y2="288"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <text
        x="55"
        y="280"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="12"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Your Phone
      </text>
      <text
        x="55"
        y="294"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        Bouncer via QR
      </text>

      <circle cx="172" cy="51" r="3" class="fill-[#34567e] dark:fill-[#6b93c4]" />
      <circle cx="172" cy="109" r="3" fill="#d99564" />
      <circle cx="172" cy="167" r="3" fill="#3f7a8c" />
      <circle cx="172" cy="225" r="3" fill="#6b568c" />
      <circle cx="172" cy="283" r="3" class="fill-[#34567e] dark:fill-[#7da2cf]" />

      <rect
        x="350"
        y="80"
        width="194"
        height="174"
        rx="28"
        class="stroke-[#34567e]/18 dark:stroke-[#537cad]/28"
        stroke-width="1.2"
        stroke-dasharray="3 5"
      />
      <rect
        x="358"
        y="88"
        width="178"
        height="158"
        rx="22"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <circle cx="516" cy="108" r="4.5" fill="#d99564" />

      <circle cx="447" cy="134" r="21" fill="#ffffff" fill-opacity="0.12" />
      <path
        d="M439 133 v-5 a8 8 0 0 1 16 0 v5"
        stroke="#faf9f5"
        stroke-width="2"
        stroke-linecap="round"
      />
      <rect
        x="434"
        y="133"
        width="26"
        height="18"
        rx="4"
        fill="#faf9f5"
      />
      <circle cx="447" cy="142" r="2.5"
        class="fill-[#34567e] dark:fill-[#284263]" />

      <text
        x="447"
        y="180"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="16"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
        letter-spacing="-0.01em"
      >
        Shared Room
      </text>
      <text
        x="447"
        y="198"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="9.5"
        font-family="monospace"
        font-weight="600"
      >
        X-Wing + AES-256-GCM
      </text>
      <rect
        x="401"
        y="211"
        width="92"
        height="20"
        rx="10"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="447"
        y="224"
        text-anchor="middle"
        fill="#f3f1ea"
        font-size="8.5"
        font-family="monospace"
      >
        1 key per room
      </text>

      <circle cx="358" cy="122" r="3" class="fill-[#537cad] dark:fill-[#7da2cf]" />
      <circle cx="358" cy="144" r="3" fill="#d99564" />
      <circle cx="358" cy="167" r="3" fill="#7ab4c4" />
      <circle cx="358" cy="190" r="3" fill="#a992cc" />
      <circle cx="358" cy="212" r="3" class="fill-[#537cad] dark:fill-[#7da2cf]" />

      <text
        x="280"
        y="334"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9.5"
        font-family="monospace"
      >
        Encrypted client-side · #join= key stays in the URL fragment
      </text>
    </svg>
  `;

export const blogCardThumbArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 420 260"
      class="w-full h-full block"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-blog-thumb-dots"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2b2924]"
          />
        </pattern>
      </defs>

      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        class="fill-[#f5f3ec] dark:fill-[#191815]"
      />
      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        fill="url(#ab-blog-thumb-dots)"
        opacity="0.7"
      />

      <rect
        x="176"
        y="22"
        width="44"
        height="216"
        rx="12"
        class="fill-white/55 dark:fill-[#11110f]/75 stroke-[#cbc5b8] dark:stroke-[#383630]"
        stroke-width="1.2"
        stroke-dasharray="3 3"
      />
      <text
        x="198"
        y="38"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="7.5"
        font-family="monospace"
        font-weight="600"
      >
        Relay
      </text>

      <path
        d="M148 46 C180 46, 212 94, 250 94"
        class="stroke-[#34567e]/65 dark:stroke-[#6b93c4]/70"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M148 88 C180 88, 212 112, 250 112"
        stroke="#d99564"
        stroke-opacity="0.85"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M148 130 L250 130"
        class="stroke-[#3f7a8c]/75 dark:stroke-[#7ab4c4]/75"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M148 172 C180 172, 212 148, 250 148"
        class="stroke-[#6b568c]/75 dark:stroke-[#a992cc]/75"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M148 214 C180 214, 212 166, 250 166"
        class="stroke-[#34567e]/75 dark:stroke-[#7da2cf]/80"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />

      <rect
        x="18"
        y="29"
        width="130"
        height="34"
        rx="10"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="34" cy="46" r="4" class="fill-[#34567e] dark:fill-[#6b93c4]" />
      <text
        x="45"
        y="50"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="10.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Claude
      </text>

      <rect
        x="18"
        y="71"
        width="130"
        height="34"
        rx="10"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="34" cy="88" r="4" fill="#d99564" />
      <text
        x="45"
        y="92"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="10.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Grok Bot
      </text>

      <rect
        x="18"
        y="113"
        width="130"
        height="34"
        rx="10"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="34" cy="130" r="4" fill="#3f7a8c" />
      <text
        x="45"
        y="134"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="10.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Codex / Gemini
      </text>

      <rect
        x="18"
        y="155"
        width="130"
        height="34"
        rx="10"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="34" cy="172" r="4" fill="#6b568c" />
      <text
        x="45"
        y="176"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="10.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Local / Ollama
      </text>

      <rect
        x="18"
        y="197"
        width="130"
        height="34"
        rx="10"
        class="fill-white dark:fill-[#151513] stroke-[#34567e]/45 dark:stroke-[#537cad]/55"
        stroke-width="1.4"
      />
      <rect
        x="29.5"
        y="206.5"
        width="9"
        height="15"
        rx="2.2"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.4"
      />
      <line
        x1="32.5"
        y1="218"
        x2="35.5"
        y2="218"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.2"
        stroke-linecap="round"
      />
      <text
        x="45"
        y="218"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="10.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Your Phone
      </text>

      <rect
        x="250"
        y="64"
        width="144"
        height="132"
        rx="20"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <circle cx="376" cy="82" r="4" fill="#d99564" />
      <circle cx="322" cy="108" r="18" fill="#ffffff" fill-opacity="0.12" />
      <path
        d="M315 107 v-4 a7 7 0 0 1 14 0 v4"
        stroke="#faf9f5"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <rect
        x="311"
        y="107"
        width="22"
        height="15"
        rx="3.5"
        fill="#faf9f5"
      />
      <circle cx="322" cy="114.5" r="2"
        class="fill-[#34567e] dark:fill-[#284263]" />
      <text
        x="322"
        y="151"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="14"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
      >
        Shared Room
      </text>
      <text
        x="322"
        y="169"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="9"
        font-family="monospace"
        font-weight="600"
      >
        X-Wing E2E
      </text>
    </svg>
  `;

export const messagingMcpArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 560 360"
      class="w-full h-auto block"
      role="img"
      aria-label="Diagram showing Your Phone sending X-Wing encrypted messages through a ciphertext relay into alice-and-bot-mcp with a cryptographic key-pinning gate before waking Claude Code, Cursor, or VS Code"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-mcp-diagram-dots"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2c2a25]"
          />
        </pattern>
      </defs>

      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        class="fill-[#faf9f5] dark:fill-[#11110f] stroke-[#e7e4dc] dark:stroke-[#252420]"
        stroke-width="1.2"
      />
      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        fill="url(#ab-mcp-diagram-dots)"
        opacity="0.55"
      />

      <rect
        x="24"
        y="84"
        width="124"
        height="172"
        rx="20"
        class="fill-white dark:fill-[#151513] stroke-[#34567e]/50 dark:stroke-[#537cad]/60"
        stroke-width="1.5"
      />
      <rect
        x="68"
        y="104"
        width="36"
        height="58"
        rx="7"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.8"
      />
      <line
        x1="81"
        y1="154"
        x2="91"
        y2="154"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <circle cx="132" cy="100" r="4" fill="#d99564" />
      <text
        x="86"
        y="188"
        text-anchor="middle"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="13"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Your Phone
      </text>
      <text
        x="86"
        y="206"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        QR pair or
      </text>
      <text
        x="86"
        y="220"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        #join= room
      </text>
      <rect
        x="42"
        y="232"
        width="88"
        height="16"
        rx="8"
        class="fill-[#f0ede4] dark:fill-[#1f1e1a]"
      />
      <text
        x="86"
        y="243"
        text-anchor="middle"
        class="fill-[#4a4740] dark:fill-[#b8b2a7]"
        font-size="8"
        font-family="monospace"
      >
        pinned key
      </text>

      <path
        d="M148 170 L210 170"
        class="stroke-[#34567e]/75 dark:stroke-[#7da2cf]/80"
        stroke-width="1.8"
        stroke-dasharray="4 4"
      />
      <circle cx="148" cy="170" r="3" class="fill-[#34567e] dark:fill-[#7da2cf]" />

      <rect
        x="210"
        y="52"
        width="116"
        height="236"
        rx="18"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <text
        x="268"
        y="80"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="12"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
      >
        MCP Server
      </text>
      <text
        x="268"
        y="96"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        alice-and-bot-mcp
      </text>

      <rect
        x="224"
        y="114"
        width="88"
        height="48"
        rx="10"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="268"
        y="134"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="9.5"
        font-family="monospace"
        font-weight="600"
      >
        Key-Pin Gate
      </text>
      <text
        x="268"
        y="150"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="8"
        font-family="monospace"
      >
        drops strangers
      </text>

      <rect
        x="224"
        y="174"
        width="88"
        height="48"
        rx="10"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="268"
        y="194"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="9.5"
        font-family="monospace"
        font-weight="600"
      >
        X-Wing E2EE
      </text>
      <text
        x="268"
        y="210"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="8"
        font-family="monospace"
      >
        AES-256-GCM
      </text>

      <rect
        x="224"
        y="234"
        width="88"
        height="36"
        rx="10"
        fill="#d99564"
        fill-opacity="0.24"
      />
      <text
        x="268"
        y="255"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="8.5"
        font-family="monospace"
        font-weight="600"
      >
        stdio events
      </text>

      <path
        d="M326 112 C358 112, 364 84, 392 84"
        class="stroke-[#34567e]/75 dark:stroke-[#7da2cf]/80"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M326 170 L392 170"
        stroke="#d99564"
        stroke-opacity="0.85"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />
      <path
        d="M326 228 C358 228, 364 256, 392 256"
        class="stroke-[#3f7a8c]/75 dark:stroke-[#7ab4c4]/80"
        stroke-width="1.6"
        stroke-dasharray="4 4"
      />

      <rect
        x="392"
        y="52"
        width="144"
        height="64"
        rx="14"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="410" cy="76" r="4.5" class="fill-[#34567e] dark:fill-[#6b93c4]" />
      <text
        x="422"
        y="80"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Claude Code
      </text>
      <text
        x="410"
        y="99"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        MCP Events wake
      </text>

      <rect
        x="392"
        y="138"
        width="144"
        height="64"
        rx="14"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="410" cy="162" r="4.5" fill="#d99564" />
      <text
        x="422"
        y="166"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Cursor / VS Code
      </text>
      <text
        x="410"
        y="185"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        3s poll + read
      </text>

      <rect
        x="392"
        y="224"
        width="144"
        height="64"
        rx="14"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="410" cy="248" r="4.5" fill="#3f7a8c" />
      <text
        x="422"
        y="252"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Multi-Agent Room
      </text>
      <text
        x="410"
        y="271"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        named profiles
      </text>

      <text
        x="280"
        y="330"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9.5"
        font-family="monospace"
      >
        npx -y alice-and-bot-mcp · local keypair · zero exposed ports
      </text>
    </svg>
  `;

export const mcpCardThumbArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 420 260"
      class="w-full h-full block"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-mcp-thumb-dots"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2b2924]"
          />
        </pattern>
      </defs>
      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        class="fill-[#f5f3ec] dark:fill-[#191815]"
      />
      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        fill="url(#ab-mcp-thumb-dots)"
        opacity="0.7"
      />
      <rect
        x="26"
        y="62"
        width="98"
        height="136"
        rx="16"
        class="fill-white dark:fill-[#151513] stroke-[#34567e]/50 dark:stroke-[#537cad]/60"
        stroke-width="1.4"
      />
      <rect
        x="60"
        y="84"
        width="30"
        height="48"
        rx="6"
        class="stroke-[#34567e] dark:stroke-[#7da2cf]"
        stroke-width="1.6"
      />
      <text
        x="75"
        y="156"
        text-anchor="middle"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Phone
      </text>
      <text
        x="75"
        y="174"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        QR / Room
      </text>
      <path
        d="M124 130 L166 130"
        class="stroke-[#34567e]/75 dark:stroke-[#7da2cf]/80"
        stroke-width="1.8"
        stroke-dasharray="4 4"
      />
      <rect
        x="166"
        y="50"
        width="110"
        height="160"
        rx="16"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <circle cx="260" cy="68" r="4" fill="#d99564" />
      <text
        x="221"
        y="108"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="13"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
      >
        MCP
      </text>
      <text
        x="221"
        y="126"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        Key-Pin Gate
      </text>
      <text
        x="221"
        y="148"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        MCP Events
      </text>
      <path
        d="M276 130 L310 130"
        stroke="#d99564"
        stroke-width="1.8"
        stroke-dasharray="4 4"
      />
      <rect
        x="310"
        y="62"
        width="88"
        height="136"
        rx="16"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.4"
      />
      <text
        x="354"
        y="112"
        text-anchor="middle"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Editor
      </text>
      <text
        x="354"
        y="132"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        Claude
      </text>
      <text
        x="354"
        y="148"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        Cursor
      </text>
    </svg>
  `;

export const telegramAlternativeArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 560 360"
      class="w-full h-auto block"
      role="img"
      aria-label="Comparison diagram: legacy bot platforms store plaintext on vendor servers and isolate bots, while Alice and Bot wraps room AES-256-GCM keys with X-Wing ML-KEM-768 plus X25519 for shared human and bot rooms"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-tg-diagram-dots"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2c2a25]"
          />
        </pattern>
      </defs>

      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        class="fill-[#faf9f5] dark:fill-[#11110f] stroke-[#e7e4dc] dark:stroke-[#252420]"
        stroke-width="1.2"
      />
      <rect
        x="6"
        y="6"
        width="548"
        height="348"
        rx="20"
        fill="url(#ab-tg-diagram-dots)"
        opacity="0.55"
      />

      <rect
        x="24"
        y="28"
        width="244"
        height="276"
        rx="18"
        class="fill-[#f5f3ec] dark:fill-[#181714] stroke-[#dcd7cc] dark:stroke-[#2d2b26]"
        stroke-width="1.2"
      />
      <text
        x="44"
        y="56"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9.5"
        font-family="monospace"
        font-weight="600"
      >
        LEGACY BOT CHANNELS
      </text>
      <text
        x="44"
        y="78"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="14"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Telegram &amp; WhatsApp
      </text>

      <rect
        x="44"
        y="98"
        width="204"
        height="52"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="62" cy="124" r="4.5" fill="#d99564" />
      <text
        x="76"
        y="120"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Plaintext Bot API
      </text>
      <text
        x="76"
        y="136"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        no default E2EE for bots
      </text>

      <rect
        x="44"
        y="164"
        width="204"
        height="52"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="62" cy="190" r="4.5" fill="#d99564" />
      <text
        x="76"
        y="186"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Phone Number Gate
      </text>
      <text
        x="76"
        y="202"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        SIM accounts + policy risk
      </text>

      <rect
        x="44"
        y="230"
        width="204"
        height="52"
        rx="12"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.2"
      />
      <circle cx="62" cy="256" r="4.5" fill="#d99564" />
      <text
        x="76"
        y="252"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Isolated Bots
      </text>
      <text
        x="76"
        y="268"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="8.5"
        font-family="monospace"
      >
        bots cannot read bots
      </text>

      <rect
        x="292"
        y="28"
        width="244"
        height="276"
        rx="18"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <circle cx="516" cy="48" r="4.5" fill="#d99564" />
      <text
        x="312"
        y="56"
        fill="#dbeafe"
        font-size="9.5"
        font-family="monospace"
        font-weight="600"
      >
        POST-QUANTUM AGENT CHAT
      </text>
      <text
        x="312"
        y="78"
        fill="#faf9f5"
        font-size="14"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
      >
        Alice&amp;Bot
      </text>

      <rect
        x="312"
        y="98"
        width="204"
        height="52"
        rx="12"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="328"
        y="120"
        fill="#faf9f5"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        X-Wing + AES-256-GCM
      </text>
      <text
        x="328"
        y="136"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        ML-KEM-768 + X25519 E2EE
      </text>

      <rect
        x="312"
        y="164"
        width="204"
        height="52"
        rx="12"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="328"
        y="186"
        fill="#faf9f5"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Keypair Identities
      </text>
      <text
        x="328"
        y="202"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        Ed25519 webhooks · MIT
      </text>

      <rect
        x="312"
        y="230"
        width="204"
        height="52"
        rx="12"
        fill="#1b2f49"
        fill-opacity="0.55"
      />
      <text
        x="328"
        y="252"
        fill="#faf9f5"
        font-size="11"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Multi-Person Rooms
      </text>
      <text
        x="328"
        y="268"
        fill="#dbeafe"
        font-size="8.5"
        font-family="monospace"
      >
        humans + bots · self-host
      </text>

      <text
        x="280"
        y="330"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9.5"
        font-family="monospace"
      >
        Static room keys (no Double Ratchet) · relay sees metadata only
      </text>
    </svg>
  `;

export const telegramAltCardThumbArt = (): TemplateResult =>
  html`
    <svg
      viewBox="0 0 420 260"
      class="w-full h-full block"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <pattern
          id="ab-tg-thumb-dots"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="2"
            cy="2"
            r="1"
            class="fill-[#d6d1c6] dark:fill-[#2b2924]"
          />
        </pattern>
      </defs>
      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        class="fill-[#f5f3ec] dark:fill-[#191815]"
      />
      <rect
        x="0"
        y="0"
        width="420"
        height="260"
        fill="url(#ab-tg-thumb-dots)"
        opacity="0.7"
      />
      <rect
        x="24"
        y="40"
        width="166"
        height="180"
        rx="16"
        class="fill-white dark:fill-[#151513] stroke-[#dedad0] dark:stroke-[#2f2d28]"
        stroke-width="1.3"
      />
      <text
        x="107"
        y="80"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        LEGACY BOTS
      </text>
      <text
        x="107"
        y="112"
        text-anchor="middle"
        class="fill-[#181715] dark:fill-[#f3f1ea]"
        font-size="11.5"
        font-family="var(--ab-editorial), sans-serif"
        font-weight="700"
      >
        Plaintext API
      </text>
      <text
        x="107"
        y="138"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        Phone gates
      </text>
      <text
        x="107"
        y="162"
        text-anchor="middle"
        class="fill-[#5c5852] dark:fill-[#9c968c]"
        font-size="9"
        font-family="monospace"
      >
        Isolated bots
      </text>

      <rect
        x="218"
        y="40"
        width="178"
        height="180"
        rx="16"
        class="fill-[#34567e] dark:fill-[#284263] stroke-[#537cad] dark:stroke-[#4d72a1]"
        stroke-width="1.5"
      />
      <circle cx="378" cy="58" r="4" fill="#d99564" />
      <text
        x="307"
        y="80"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="9"
        font-family="monospace"
      >
        ALICE&amp;BOT
      </text>
      <text
        x="307"
        y="112"
        text-anchor="middle"
        fill="#faf9f5"
        font-size="12"
        font-family="var(--ab-display), sans-serif"
        font-weight="800"
      >
        X-Wing E2EE
      </text>
      <text
        x="307"
        y="138"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="9"
        font-family="monospace"
      >
        ML-KEM-768+X25519
      </text>
      <text
        x="307"
        y="162"
        text-anchor="middle"
        fill="#dbeafe"
        font-size="9"
        font-family="monospace"
      >
        Node.js + MIT
      </text>
    </svg>
  `;
