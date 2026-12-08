import { html, LitElement } from "lit";

const typingFadeInKeyframes =
  `@keyframes typingFadeIn{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}`;

const typingIndicatorStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;max-width:100%;box-sizing:border-box;padding:2px 10px;border-radius:999px;font-size:12px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${
    isDark ? "#b8b2a6" : "#57534a"
  };background:${
    isDark ? "rgba(20,20,18,0.88)" : "rgba(246,244,238,0.9)"
  };border:1px solid ${
    isDark ? "rgba(255,255,255,0.08)" : "rgba(24,23,21,0.08)"
  };backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:typingFadeIn 140ms ease-out`;

const typingDotsStyle =
  "display:inline-block;width:18px;letter-spacing:2px;flex-shrink:0";

const typingLabel = (names: string[]) =>
  names.length === 1
    ? `${names[0]} is typing`
    : `${names.slice(0, 2).join(", ")}${
      names.length > 2 ? " and others" : ""
    } are typing`;

export class ChatTypingIndicator extends LitElement {
  static override properties = {
    names: { type: Array },
    isDark: { type: Boolean },
    _dots: { state: true },
  };

  declare names: string[];
  declare isDark: boolean;
  declare private _dots: number;
  private _interval = 0;

  constructor() {
    super();
    this.names = [];
    this.isDark = false;
    this._dots = 0;
  }

  override createRenderRoot() {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.style.display = "inline-flex";
    this.style.maxWidth = "100%";
    this._interval = globalThis.setInterval(() => {
      this._dots = (this._dots + 1) % 4;
    }, 400) as unknown as number;
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._interval);
  }

  override render() {
    return html`
      <style>
      ${typingFadeInKeyframes}
      </style>
      <div style="${typingIndicatorStyle(this.isDark)}">
        ${typingLabel(
          this.names,
        )}<span style="${typingDotsStyle}">${".".repeat(this._dots)}</span>
      </div>
    `;
  }
}

if (!customElements.get("chat-typing-indicator")) {
  customElements.define("chat-typing-indicator", ChatTypingIndicator);
}
