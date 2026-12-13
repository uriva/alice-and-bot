import { html, LitElement } from "lit";
import {
  typingAccentColor,
  typingHaloColor,
  typingTextColor,
} from "./design.ts";

const typingIndicatorCss = `
@keyframes typingFadeIn {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes typingDotWave {
  0%, 60%, 100% { opacity: 0.42; transform: translateY(0) scale(0.88); }
  30% { opacity: 1; transform: translateY(-2.5px) scale(1.06); }
}
chat-typing-indicator .typing-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
  animation: typingDotWave 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
chat-typing-indicator .typing-dot:nth-child(2) { animation-delay: 0.16s; }
chat-typing-indicator .typing-dot:nth-child(3) { animation-delay: 0.32s; }
@media (prefers-reduced-motion: reduce) {
  chat-typing-indicator .typing-root { animation: none !important; }
  chat-typing-indicator .typing-dot {
    animation: none !important;
    opacity: 0.75;
    transform: none;
  }
}
`;

const typingRootStyle = (color: string, halo: string) =>
  `display:inline-flex;align-items:center;gap:7px;max-width:100%;min-width:0;box-sizing:border-box;padding:1px 0;font-size:12.5px;line-height:18px;letter-spacing:-0.005em;color:${color};${
    halo ? `text-shadow:0 1px 6px ${halo},0 0 10px ${halo};` : ""
  }animation:typingFadeIn 160ms cubic-bezier(0.16, 1, 0.3, 1)`;

const typingDotsRowStyle =
  "display:inline-flex;align-items:center;gap:3.5px;height:14px;flex-shrink:0";

const typingLabelStyle =
  "min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";

const typingNamesText = (names: string[]) =>
  names.length === 1
    ? names[0]
    : `${names.slice(0, 2).join(", ")}${names.length > 2 ? " and others" : ""}`;

const typingVerbText = (names: string[]) =>
  names.length === 1 ? " is typing" : " are typing";

export class ChatTypingIndicator extends LitElement {
  static override properties = {
    names: { type: Array },
    isDark: { type: Boolean },
    accentColor: { type: String },
    textColor: { type: String },
    haloColor: { type: String },
  };

  declare names: string[];
  declare isDark: boolean;
  declare accentColor: string;
  declare textColor: string;
  declare haloColor: string | undefined;

  constructor() {
    super();
    this.names = [];
    this.isDark = false;
    this.accentColor = "";
    this.textColor = "";
    this.haloColor = undefined;
  }

  override createRenderRoot() {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.style.display = "inline-flex";
    this.style.maxWidth = "100%";
  }

  override render() {
    const dotColor = this.accentColor || typingAccentColor(this.isDark);
    const fgColor = this.textColor || typingTextColor(this.isDark);
    const halo = this.haloColor ?? typingHaloColor(this.isDark);
    const dotStyle = `background:${dotColor}`;
    return html`
      <style>
      ${typingIndicatorCss}
      </style>
      <div
        class="typing-root"
        role="status"
        aria-live="polite"
        style="${typingRootStyle(fgColor, halo)}"
      >
        <span style="${typingDotsRowStyle}" aria-hidden="true">
          <span class="typing-dot" style="${dotStyle}"></span>
          <span class="typing-dot" style="${dotStyle}"></span>
          <span class="typing-dot" style="${dotStyle}"></span>
        </span>
        <span
          style="${typingLabelStyle}"><span style="font-weight:500">${typingNamesText(
            this.names,
          )}</span><span style="opacity:0.82">${typingVerbText(
            this.names,
          )}</span></span>
      </div>
    `;
  }
}

if (!customElements.get("chat-typing-indicator")) {
  customElements.define("chat-typing-indicator", ChatTypingIndicator);
}
