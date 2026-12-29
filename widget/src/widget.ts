import {
  type Credentials,
  generateTransferUrl,
} from "../../protocol/src/clientApi.ts";
import {
  importIdentity,
  loadCredentials,
  loadOrCreateCredentials,
  saveCredentials,
} from "../../lit/core/credentials.ts";
import {
  type DarkModeOverride,
  setDarkModeOverride,
  subscribeDarkMode,
} from "../../lit/core/dark-mode.ts";
import { subscribeIsMobile } from "../../lit/core/responsive.ts";
import {
  getOrCreateConversation,
  sendInitialMessageWhenEmpty,
} from "../../lit/core/subscriptions.ts";
import "../../lit/components/connected-chat.ts";
import { isLightColor } from "../../lit/components/design.ts";
import type { SuggestedMessage } from "../../lit/components/types.ts";
import { copyToClipboard } from "../../lit/components/utils.ts";

const fontStack = [
  "Inter",
  "ui-sans-serif",
  "system-ui",
  "-apple-system",
  "Segoe UI",
  "Roboto",
  "Ubuntu",
  "Cantarell",
  "Noto Sans",
  "Helvetica Neue",
  "Arial",
  "Apple Color Emoji",
  "Segoe UI Emoji",
].join(", ");

export type WidgetMode = "light" | "dark";

export type ExportedWidgetModeColors = {
  primary: string;
  background: string;
  startButton: string;
  startButtonText: string;
  inputBackground: string;
};

export type WidgetModeColors = {
  background: string;
  text: string;
  surface: string;
  border: string;
  overlay: string;
  primary: string;
  primaryText: string;
  neutralBg: string;
  neutralText: string;
  startButton: string;
  startButtonText: string;
  startShadow: string;
  inputBackground: string;
  inputBorder: string;
  inputText: string;
};

export type WidgetColorScheme = {
  light?: Partial<ExportedWidgetModeColors>;
  dark?: Partial<ExportedWidgetModeColors>;
};

const defaultColors: Record<WidgetMode, WidgetModeColors> = {
  light: {
    background: "#f6f4ee",
    text: "#181715",
    surface: "#ffffff",
    border: "#e7e4dc",
    overlay: "rgba(24,23,21,0.4)",
    primary: "hsl(215,38%,36%)",
    primaryText: "#ffffff",
    neutralBg: "#efede6",
    neutralText: "#181715",
    startButton: "hsl(215,38%,36%)",
    startButtonText: "#ffffff",
    startShadow: "0 4px 14px rgba(35, 55, 85, 0.22)",
    inputBackground: "#ffffff",
    inputBorder: "#e7e4dc",
    inputText: "#181715",
  },
  dark: {
    background: "#0c0c0b",
    text: "#f3f1ea",
    surface: "#171614",
    border: "#292824",
    overlay: "rgba(0,0,0,0.5)",
    primary: "hsl(215,34%,28%)",
    primaryText: "#ffffff",
    neutralBg: "#262521",
    neutralText: "#f3f1ea",
    startButton: "hsl(215,34%,28%)",
    startButtonText: "#ffffff",
    startShadow: "0 4px 14px rgba(0, 0, 0, 0.45)",
    inputBackground: "#1c1b19",
    inputBorder: "#2e2d29",
    inputText: "#f3f1ea",
  },
};

type ResolvedAppearance = {
  mode: WidgetMode;
  colors: WidgetModeColors;
  colorSchemeValue: "light" | "dark" | "light dark";
};

export const resolveAppearance = (
  colorScheme: WidgetColorScheme | undefined,
  prefersDark: boolean,
): ResolvedAppearance => {
  const hasLight = !!colorScheme?.light;
  const hasDark = !!colorScheme?.dark;
  const mode: WidgetMode = hasLight && hasDark
    ? prefersDark ? "dark" : "light"
    : hasDark
    ? "dark"
    : hasLight
    ? "light"
    : prefersDark
    ? "dark"
    : "light";
  const modeColorScheme = colorScheme?.[mode];
  const inputBg = modeColorScheme?.inputBackground;
  const inputIsLight = inputBg
    ? isLightColor(inputBg, mode === "dark")
    : mode === "light";
  const colors = {
    ...defaultColors[mode],
    ...modeColorScheme,
    ...(modeColorScheme?.primary && !modeColorScheme.startButton &&
      { startButton: modeColorScheme.primary }),
    ...(inputBg && {
      inputText: inputIsLight ? "#181715" : "#f3f1ea",
      inputBorder: inputIsLight ? "#e7e4dc" : "#2e2d29",
    }),
  };
  const colorSchemeValue: "light" | "dark" | "light dark" = hasLight && hasDark
    ? "light dark"
    : mode;
  return { mode, colors, colorSchemeValue };
};

export const widgetBaseCss = ({
  colorScheme,
  headerColor,
  hoverBg,
}: {
  colorScheme: "light" | "dark" | "light dark";
  headerColor: string;
  hoverBg: string;
}) => `
:host, *, *::before, *::after { font-family: ${fontStack}; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; }
:host { color-scheme: ${colorScheme}; }

@keyframes widget-open {
  0% { opacity: 0; transform: scale(0.88) translateY(16px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}

@keyframes widget-mobile-open {
  0% { opacity: 0; transform: translateY(100%); }
  100% { opacity: 1; transform: translateY(0); }
}

@keyframes widget-fade-in {
  0% { opacity: 0; }
  100% { opacity: 1; }
}

@keyframes widget-dialog-open {
  0% { opacity: 0; transform: scale(0.9) translateY(12px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}

[data-testid="widget-start-button"] {
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease !important;
}

[data-testid="widget-start-button"]:hover {
  transform: scale(1.05) !important;
}

[data-testid="widget-start-button"]:active {
  transform: scale(0.95) !important;
}

[data-testid="widget-close-button"] {
  color: ${headerColor} !important;
  font-size: 16px !important;
  line-height: 1 !important;
  transition: background 0.2s, color 0.2s !important;
}

[data-testid="widget-close-button"]:hover {
  background: ${hoverBg} !important;
}

[data-testid="widget-powered-by"] a:hover {
  opacity: 1 !important;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

import {
  buttonNeutralCss,
  buttonPrimaryCss,
  closeButtonCss,
  dialogBoxCss,
  fieldCss,
} from "./styles.ts";

const startButtonCss = (colors: WidgetModeColors, hasText: boolean) =>
  hasText
    ? `padding:10px 20px;border-radius:8px;border:none;background:${colors.startButton};color:${colors.startButtonText};cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:500;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 2px 8px ${colors.startShadow}`
    : `width:48px;height:48px;border-radius:50%;border:none;background:${colors.startButton};color:${colors.startButtonText};cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 2px 8px ${colors.startShadow}`;

export const containerCss = (
  { isMobile, isDark, isOpen, viewportHeight }: {
    isMobile: boolean;
    isDark: boolean;
    isOpen: boolean;
    viewportHeight?: number;
  },
) =>
  isOpen
    ? isMobile
      ? `position:absolute;top:0;left:0;width:100%;height:${
        viewportHeight ? `${viewportHeight}px` : "100%"
      };display:flex;flex-direction:column;overflow:hidden;background:#fff;animation:widget-mobile-open 0.28s cubic-bezier(0.16, 1, 0.3, 1)`
      : `position:absolute;right:24px;bottom:24px;flex-direction:column;width:min(400px, 90vw);height:min(80dvh, 720px);max-width:calc(100vw - 48px);max-height:calc(100dvh - 48px);border:1px solid ${
        isDark ? "rgba(255,255,255,0.11)" : "rgba(24,23,21,0.09)"
      };box-shadow:${
        isDark
          ? "0 20px 50px rgba(0,0,0,0.72)"
          : "0 18px 44px rgba(24,23,21,0.12),0 2px 8px rgba(24,23,21,0.05)"
      };display:flex;border-radius:16px;overflow:hidden;transform-origin:bottom right;animation:widget-open 0.28s cubic-bezier(0.16, 1, 0.3, 1)`
    : "position:absolute;right:24px;bottom:24px;display:flex;flex-direction:column";

const chatWrapperCss =
  "display:flex;flex-direction:column;width:100%;height:100%;min-height:0;overflow:hidden";

const overlayCss = (colors: WidgetModeColors) =>
  `position:fixed;inset:0;z-index:10002;background:${colors.overlay};display:flex;align-items:center;justify-content:center;padding:16px;font-family:${fontStack};animation:widget-fade-in 0.2s ease-out`;

const toastCss =
  "position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:10003;background:#ef4444;color:#fff;padding:10px 20px;border-radius:8px;font-size:14px;font-family:sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.15);pointer-events:none;transition:opacity 0.3s";

const spinnerKeyframes =
  `@keyframes widget-spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}`;
const spinnerCss =
  "width:24px;height:24px;border:3px solid #e5e7eb;border-top-color:#6366f1;border-radius:50%;animation:widget-spin 0.8s linear infinite";
const closeIconSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 352 512" fill="currentColor" style="width:1em;height:1em"><path d="M242.72 256l100.07-100.07c12.28-12.28 12.28-32.19 0-44.48l-22.24-22.24c-12.28-12.28-32.19-12.28-44.48 0L176 189.28 75.93 89.21c-12.28-12.28-32.19-12.28-44.48 0L9.21 111.45c-12.28 12.28-12.28 32.19 0 44.48L109.28 256 9.21 356.07c-12.28 12.28-12.28 32.19 0 44.48l22.24 22.24c12.28 12.28 32.2 12.28 44.48 0L176 322.72l100.07 100.07c12.28 12.28 32.2 12.28 44.48 0l22.24-22.24c12.28-12.28 12.28-32.19 0-44.48L242.72 256z"/></svg>`;

export type WidgetParams = {
  participants: string[];
  initialMessage?: string;
  startOpen?: boolean;
  buttonText?: string;
  defaultName?: string;
  colorScheme?: WidgetColorScheme;
  enableVoiceCall?: boolean;
  suggestedMessages?: SuggestedMessage[];
};

const showToast = (text: string) => {
  const el = document.createElement("div");
  el.style.cssText = toastCss;
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, 2500);
};

const setHostStyles = (
  host: HTMLDivElement,
  isOpen: boolean,
  isMobile: boolean,
) => {
  if (isOpen && isMobile) {
    host.style.setProperty("inset", "0", "important");
    host.style.setProperty("width", "100%", "important");
    host.style.setProperty("height", "100%", "important");
    host.style.setProperty("overflow", "hidden", "important");
  } else {
    host.style.setProperty("top", "", "important");
    host.style.setProperty("inset", "auto 0 0 auto", "important");
    host.style.setProperty("width", "0", "important");
    host.style.setProperty("height", "0", "important");
    host.style.setProperty("overflow", "visible", "important");
  }
};

const lockBodyScroll = () => {
  const original = {
    overflow: document.body.style.overflow,
    position: document.body.style.position,
    height: document.body.style.height,
  };
  document.body.style.overflow = "hidden";
  document.body.style.position = "fixed";
  document.body.style.height = "100%";
  return () => {
    document.body.style.overflow = original.overflow;
    document.body.style.position = original.position;
    document.body.style.height = original.height;
  };
};

const darkModeOverrideForScheme = (
  colorScheme: WidgetColorScheme | undefined,
): DarkModeOverride => {
  const hasLight = !!colorScheme?.light;
  const hasDark = !!colorScheme?.dark;
  if (hasLight && hasDark) return null;
  if (hasDark) return "dark";
  if (hasLight) return "light";
  return null;
};

export const widgetPoweredByLinks: readonly {
  readonly label: string;
  readonly href: string;
  readonly testId: string;
}[] = [
  {
    label: "Powered by Alice&Bot",
    href: "https://aliceandbot.com/widget",
    testId: "widget-powered-by-link",
  },
  {
    label: "Privacy",
    href: "https://aliceandbot.com/privacy",
    testId: "widget-privacy-link",
  },
];

const poweredByRowCss = (colors: WidgetModeColors) =>
  `display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:11px;line-height:1.2;color:${colors.text};margin-top:2px`;

const poweredByLinkCss =
  "color:inherit;opacity:0.65;text-decoration:underline;text-underline-offset:2px;transition:opacity 0.15s";

export const widgetFooterCss = (colors: WidgetModeColors) =>
  `flex-shrink:0;display:flex;align-items:center;justify-content:center;padding:5px 12px;border-top:1px solid ${colors.border};background:${colors.surface}`;

const createExternalLink = (
  { label, href, testId }: { label: string; href: string; testId: string },
) => {
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("data-testid", testId);
  link.style.cssText = poweredByLinkCss;
  link.textContent = label;
  return link;
};

export const createPoweredByNotice = (colors: WidgetModeColors) => {
  const row = document.createElement("div");
  row.setAttribute("data-testid", "widget-powered-by");
  row.style.cssText = poweredByRowCss(colors);
  const separator = document.createElement("span");
  separator.setAttribute("aria-hidden", "true");
  separator.style.cssText = "opacity:0.45";
  separator.textContent = "·";
  const [poweredLink, privacyLink] = widgetPoweredByLinks.map(
    createExternalLink,
  );
  row.append(poweredLink, separator, privacyLink);
  return row;
};

export const createWidgetFooter = (colors: WidgetModeColors) => {
  const footer = document.createElement("div");
  footer.setAttribute("data-testid", "widget-footer");
  footer.style.cssText = widgetFooterCss(colors);
  const notice = createPoweredByNotice(colors);
  notice.style.marginTop = "0";
  footer.appendChild(notice);
  return footer;
};

const renderNameDialog = (
  { colors, mode, onClose, onSubmit, onImportRequested }: {
    colors: WidgetModeColors;
    mode: WidgetMode;
    onClose: () => void;
    onSubmit: (name: string) => void;
    onImportRequested: () => void;
  },
) => {
  const overlay = document.createElement("div");
  overlay.style.cssText = overlayCss(colors);
  overlay.addEventListener("click", onClose);

  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.style.cssText = dialogBoxCss({ colors, mode });
  dialog.addEventListener("click", (e) => e.stopPropagation());

  const title = document.createElement("div");
  title.setAttribute("data-testid", "name-dialog-title");
  title.style.cssText = "font-size:18px;font-weight:700;text-align:center";
  title.textContent = "Enter your display name";

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:13px;opacity:0.9;text-align:center";
  hint.textContent = "This will be shown to others.";

  const input = document.createElement("input");
  input.placeholder = "Your name";
  input.setAttribute("autocomplete", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("autocapitalize", "off");
  input.style.cssText = fieldCss(colors) + ";text-align:center";

  const actions = document.createElement("div");
  actions.style.cssText =
    "display:flex;gap:8px;justify-content:center;width:100%;margin-top:4px";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.style.cssText = buttonNeutralCss(colors);
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", onClose);

  const continueBtn = document.createElement("button");
  continueBtn.type = "button";
  continueBtn.style.cssText = buttonPrimaryCss(colors);
  continueBtn.textContent = "Continue";

  const submit = () => {
    const v = input.value.trim();
    if (!v) {
      showToast("Please enter your name");
      return;
    }
    onSubmit(v);
  };

  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    submit();
  });
  continueBtn.addEventListener("click", submit);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
  };
  globalThis.addEventListener("keydown", onKey);

  const importLink = document.createElement("a");
  importLink.href = "#";
  importLink.style.cssText =
    `font-size:12px;color:${colors.primary};text-decoration:underline;cursor:pointer;margin-top:8px`;
  importLink.textContent = "Import an existing identity";
  importLink.addEventListener("click", (e) => {
    e.preventDefault();
    onImportRequested();
  });

  actions.append(cancelBtn, continueBtn);
  dialog.append(
    title,
    hint,
    input,
    actions,
    importLink,
    createPoweredByNotice(colors),
  );
  overlay.append(dialog);
  document.body.appendChild(overlay);
  input.focus();

  return () => {
    globalThis.removeEventListener("keydown", onKey);
    overlay.remove();
  };
};

export const renderImportIdentityDialog = (
  { colors, mode, onClose, onSubmit }: {
    colors: WidgetModeColors;
    mode: WidgetMode;
    onClose: () => void;
    onSubmit: (credentials: Credentials) => void;
  },
) => {
  const overlay = document.createElement("div");
  overlay.style.cssText = overlayCss(colors);
  overlay.addEventListener("click", onClose);

  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.style.cssText = dialogBoxCss({ colors, mode });
  dialog.addEventListener("click", (e) => e.stopPropagation());

  const title = document.createElement("div");
  title.style.cssText = "font-size:18px;font-weight:700;text-align:center";
  title.textContent = "Import Identity";

  const hint = document.createElement("div");
  hint.style.cssText =
    "font-size:13px;opacity:0.9;text-align:center;max-width:240px;line-height:1.4";
  hint.textContent =
    "Paste your secret key, credentials JSON, or transfer URL to import your identity.";

  const input = document.createElement("input");
  input.placeholder = "Paste secret key or URL here";
  input.setAttribute("autocomplete", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("autocapitalize", "off");
  input.style.cssText = fieldCss(colors);

  const actions = document.createElement("div");
  actions.style.cssText =
    "display:flex;gap:8px;justify-content:center;width:100%;margin-top:4px";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.style.cssText = buttonNeutralCss(colors) + ";flex:1";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", onClose);

  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.style.cssText = buttonPrimaryCss(colors) + ";flex:1";
  importBtn.textContent = "Import";

  const submit = async () => {
    const v = input.value.trim();
    if (!v) {
      showToast("Please paste your secret key or transfer URL");
      return;
    }
    importBtn.disabled = true;
    importBtn.textContent = "Importing...";
    try {
      const creds = await importIdentity(v);
      if (creds) {
        onSubmit(creds);
      } else {
        showToast("Invalid secret key or transfer URL");
        importBtn.disabled = false;
        importBtn.textContent = "Import";
      }
    } catch (_err) {
      showToast("Failed to import identity");
      importBtn.disabled = false;
      importBtn.textContent = "Import";
    }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    submit();
  });
  importBtn.addEventListener("click", submit);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
  };
  globalThis.addEventListener("keydown", onKey);

  actions.append(cancelBtn, importBtn);
  dialog.append(title, hint, input, actions);
  overlay.append(dialog);
  document.body.appendChild(overlay);
  input.focus();

  return () => {
    globalThis.removeEventListener("keydown", onKey);
    overlay.remove();
  };
};

export const renderSecretIdentityDialog = (
  { colors, mode, credentials, onClose }: {
    colors: WidgetModeColors;
    mode: WidgetMode;
    credentials: Credentials;
    onClose: () => void;
  },
) => {
  const overlay = document.createElement("div");
  overlay.style.cssText = overlayCss(colors);
  overlay.addEventListener("click", onClose);

  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.style.cssText = dialogBoxCss({ colors, mode });
  dialog.addEventListener("click", (e) => e.stopPropagation());

  const title = document.createElement("div");
  title.style.cssText = "font-size:18px;font-weight:700;text-align:center";
  title.textContent = "Export Identity";

  const hint = document.createElement("div");
  hint.style.cssText =
    "font-size:13px;opacity:0.9;text-align:center;max-width:240px;line-height:1.4";
  hint.textContent =
    "Scan this QR code with your mobile device to open Alice&Bot with your export identity.";

  const qrContainer = document.createElement("div");
  qrContainer.style.cssText =
    "display:flex;justify-content:center;align-items:center;width:200px;height:200px;background:#ffffff;border-radius:8px;padding:8px";

  const style = document.createElement("style");
  style.textContent = spinnerKeyframes;
  const spinner = document.createElement("div");
  spinner.style.cssText = spinnerCss;
  qrContainer.append(style, spinner);

  const actions = document.createElement("div");
  actions.style.cssText =
    "display:flex;flex-direction:column;gap:8px;width:100%;align-items:center";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.style.cssText = buttonPrimaryCss(colors) + ";width:100%";
  copyBtn.textContent = "Continue on another device";
  copyBtn.disabled = true;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.style.cssText = buttonNeutralCss(colors) + ";width:100%";
  closeBtn.textContent = "Close";
  closeBtn.addEventListener("click", onClose);

  actions.append(copyBtn, closeBtn);
  dialog.append(
    title,
    hint,
    qrContainer,
    actions,
    createPoweredByNotice(colors),
  );
  overlay.append(dialog);
  document.body.appendChild(overlay);

  let transferUrl = "";

  generateTransferUrl(credentials)
    .then(async (url) => {
      transferUrl = url;
      try {
        const QRCode = (await import("qrcode")).default;
        const dataUrl = await QRCode.toDataURL(url, { width: 184, margin: 1 });
        qrContainer.innerHTML = "";
        const img = document.createElement("img");
        img.src = dataUrl;
        img.alt = "Export Identity QR Code";
        img.style.width = "100%";
        img.style.height = "100%";
        qrContainer.append(img);
        copyBtn.disabled = false;
      } catch (_err) {
        qrContainer.textContent = "Failed to generate QR code";
      }
    })
    .catch((err) => {
      console.error("Failed to generate transfer URL", err);
      qrContainer.textContent = "Failed to generate QR code";
    });

  const handleCopy = async () => {
    try {
      if (!transferUrl || !(await copyToClipboard(transferUrl))) return;
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Continue on another device";
      }, 2000);
    } catch (err) {
      console.error("Failed to copy transfer URL", err);
    }
  };

  copyBtn.addEventListener("click", handleCopy);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
  };
  globalThis.addEventListener("keydown", onKey);

  return () => {
    globalThis.removeEventListener("keydown", onKey);
    overlay.remove();
  };
};

const errorContainerCss = (colors: WidgetModeColors) =>
  `height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:32px 24px;box-sizing:border-box;text-align:center;color:${colors.text};background:${colors.surface}`;

const errorTitleCss = "font-size:15px;font-weight:600;line-height:1.4";

const errorMessageCss =
  "font-size:13px;opacity:0.8;line-height:1.5;max-width:260px";

export const formatWidgetError = (error: unknown): string => {
  const code = typeof error === "string"
    ? error
    : error && typeof error === "object" && "error" in error &&
        typeof error.error === "string"
    ? error.error
    : null;
  if (code === "incoming-conversations-disabled") {
    return "This agent is not currently accepting new conversations.";
  }
  if (code === "invalid-participants") {
    return "This chat agent could not be found.";
  }
  if (code === "insufficient-balance" || code === "price-changed") {
    return "Unable to start this conversation right now.";
  }
  return "Unable to connect to chat. Please try again.";
};

export type WidgetBootstrapDeps = {
  defaultName?: string;
  startOpen?: boolean;
  loadExisting: () => Credentials | null;
  loadOrCreate: (name: string) => Promise<Credentials | null>;
  onCredentials: (creds: Credentials) => void;
  onOpenChat: () => void;
  onOpenNameDialog: () => void;
  onError: (error: unknown) => void;
};

export const bootstrapWidgetIdentity = ({
  defaultName,
  startOpen,
  loadExisting,
  loadOrCreate,
  onCredentials,
  onOpenChat,
  onOpenNameDialog,
  onError,
}: WidgetBootstrapDeps): () => void => {
  const state = { cancelled: false };
  const cancel = () => {
    state.cancelled = true;
  };
  const existing = loadExisting();
  if (existing) {
    onCredentials(existing);
    if (startOpen) onOpenChat();
    return cancel;
  }
  if (defaultName) {
    loadOrCreate(defaultName)
      .then((creds) => {
        if (state.cancelled || !creds) return;
        onCredentials(creds);
        if (startOpen) onOpenChat();
      })
      .catch((err) => {
        if (state.cancelled) return;
        onError(err);
        if (startOpen) onOpenChat();
      });
    return cancel;
  }
  if (startOpen) onOpenNameDialog();
  return cancel;
};

const renderLoading = (_shadow: ShadowRoot) => {
  const wrapper = document.createElement("div");
  wrapper.setAttribute("data-testid", "widget-loading");
  wrapper.style.cssText =
    "height:100%;display:flex;align-items:center;justify-content:center";
  const style = document.createElement("style");
  style.textContent = spinnerKeyframes;
  const spinner = document.createElement("div");
  spinner.style.cssText = spinnerCss;
  wrapper.append(style, spinner);
  return wrapper;
};

const renderError = (
  { colors, message, onRetry }: {
    colors: WidgetModeColors;
    message: string;
    onRetry: () => void;
  },
) => {
  const wrapper = document.createElement("div");
  wrapper.setAttribute("data-testid", "widget-error");
  wrapper.setAttribute("role", "alert");
  wrapper.style.cssText = errorContainerCss(colors);

  const title = document.createElement("div");
  title.style.cssText = errorTitleCss;
  title.textContent = "Could not start chat";

  const body = document.createElement("div");
  body.style.cssText = errorMessageCss;
  body.textContent = message;

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.setAttribute("data-testid", "widget-retry-button");
  retryBtn.style.cssText = buttonPrimaryCss(colors);
  retryBtn.textContent = "Try again";
  retryBtn.addEventListener("click", onRetry);

  wrapper.append(title, body, retryBtn);
  return wrapper;
};

const createCloseButton = (colors: WidgetModeColors, onClose: () => void) => {
  const closeBtn = document.createElement("span");
  closeBtn.setAttribute("data-testid", "widget-close-button");
  closeBtn.setAttribute("role", "button");
  closeBtn.setAttribute("aria-label", "Close chat");
  closeBtn.style.cssText = closeButtonCss({ colors });
  closeBtn.innerHTML = closeIconSvg;
  closeBtn.addEventListener("click", onClose);
  return closeBtn;
};

export const createWidget = (
  params: WidgetParams,
): { element: HTMLDivElement; destroy: () => void } => {
  const {
    participants,
    initialMessage,
    startOpen,
    buttonText,
    defaultName,
    colorScheme,
  } = params;

  let isOpen = false;
  let isMobile = false;
  let isDark = false;
  let destroyed = false;
  let loadingCredentials = false;
  let lastRequestedName: string | null = defaultName ?? null;
  let credentials: Credentials | null = null;
  let conversationId: string | null = null;
  let widgetError: string | null = null;
  let initialMessageSentFor: string | null = null;
  let viewportHeight: number | undefined;
  let nameDialogCleanup: (() => void) | null = null;
  let secretIdentityCleanup: (() => void) | null = null;
  let importIdentityCleanup: (() => void) | null = null;
  let contextMenuCleanup: (() => void) | null = null;
  let bodyScrollUnlock: (() => void) | null = null;
  let conversationUnsub: (() => void) | null = null;
  let initialMessageUnsub: (() => void) | null = null;

  const host = document.createElement("div");
  host.setAttribute("dir", "ltr");
  host.style.setProperty("display", "block", "important");
  host.style.setProperty("position", "fixed", "important");
  host.style.setProperty("z-index", "999999", "important");
  host.style.setProperty("pointer-events", "none", "important");
  const shadow = host.attachShadow({ mode: "open" });

  const styleEl = document.createElement("style");
  const containerEl = document.createElement("div");
  containerEl.style.cssText = "pointer-events:auto";
  shadow.append(styleEl, containerEl);

  setHostStyles(host, false, false);

  const appearance = () => resolveAppearance(colorScheme, isDark);

  const updateShadowContent = () => {
    const app = appearance();
    const headerIsLight = app.mode === "light";
    const headerColor = headerIsLight ? "#181715" : "#f3f1ea";
    const hoverBg = headerIsLight
      ? "rgba(24,23,21,0.06)"
      : "rgba(255,255,255,0.1)";
    styleEl.textContent = widgetBaseCss({
      colorScheme: app.colorSchemeValue,
      headerColor,
      hoverBg,
    });
    containerEl.style.cssText = containerCss({
      isMobile,
      isDark: app.mode === "dark",
      isOpen,
      viewportHeight: isMobile && isOpen ? viewportHeight : undefined,
    }) + ";pointer-events:auto" +
      (isOpen ? `;background:${app.colors.surface}` : "");

    if (isOpen) {
      if (credentials && conversationId) {
        if (initialMessage && initialMessageSentFor !== conversationId) {
          initialMessageSentFor = conversationId;
          initialMessageUnsub?.();
          initialMessageUnsub = sendInitialMessageWhenEmpty(
            conversationId,
            credentials,
            initialMessage,
          );
        }
        let chat = containerEl.querySelector(
          "alice-connected-chat",
        ) as HTMLElement & Record<string, unknown> | null;
        if (chat) {
          chat.credentials = credentials;
          chat.conversationId = conversationId;
          chat.darkModeOverride = app.mode === "dark";
          chat.isDark = app.mode === "dark";
          chat.enableVoiceCall = params.enableVoiceCall ?? false;
          chat.suggestedMessages = params.suggestedMessages;
          chat.customColors = {
            background: app.colors.background,
            text: app.colors.text,
            primary: app.colors.primary,
            otherBubble: app.colors.surface,
            inputBackground: app.colors.inputBackground,
          };
          const footer = containerEl.querySelector<HTMLElement>(
            '[data-testid="widget-footer"]',
          );
          if (footer) {
            footer.style.cssText = widgetFooterCss(app.colors);
            const notice = footer.querySelector<HTMLElement>(
              '[data-testid="widget-powered-by"]',
            );
            if (notice) {
              notice.style.cssText = poweredByRowCss(app.colors);
              notice.style.marginTop = "0";
            }
          }
        } else {
          containerEl.innerHTML = "";
          const chatWrapper = document.createElement("div");
          chatWrapper.style.cssText = chatWrapperCss;
          chat = document.createElement(
            "alice-connected-chat",
          ) as HTMLElement & Record<string, unknown>;
          chat.credentials = credentials;
          chat.conversationId = conversationId;
          chat.onClose = () => setChatOpen(false);
          chat.addEventListener("secret-identity", () => {
            openSecretIdentityDialog();
          });
          chat.addEventListener("import-identity", () => {
            openImportIdentityDialog();
          });
          chat.addEventListener("new-thread", (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (chat && detail?.conversationId) {
              chat.conversationId = detail.conversationId;
            }
          });
          chat.darkModeOverride = app.mode === "dark";
          chat.isDark = app.mode === "dark";
          chat.enableVoiceCall = params.enableVoiceCall ?? false;
          chat.suggestedMessages = params.suggestedMessages;
          chat.customColors = {
            background: app.colors.background,
            text: app.colors.text,
            primary: app.colors.primary,
            otherBubble: app.colors.surface,
            inputBackground: app.colors.inputBackground,
          };
          chatWrapper.append(chat, createWidgetFooter(app.colors));
          containerEl.appendChild(chatWrapper);
        }
      } else if (widgetError) {
        containerEl.innerHTML = "";
        containerEl.appendChild(
          createCloseButton(app.colors, () => setChatOpen(false)),
        );
        containerEl.appendChild(
          renderError({
            colors: app.colors,
            message: widgetError,
            onRetry: retryConnection,
          }),
        );
      } else {
        const isLoading =
          containerEl.querySelector("[data-testid='widget-loading']") !== null;
        if (!isLoading) {
          containerEl.innerHTML = "";
          containerEl.appendChild(
            createCloseButton(app.colors, () => setChatOpen(false)),
          );
          containerEl.appendChild(renderLoading(shadow));
        }
      }
    } else {
      containerEl.innerHTML = "";
      const startBtn = document.createElement("button");
      startBtn.setAttribute("data-testid", "widget-start-button");
      startBtn.type = "button";
      startBtn.style.cssText = startButtonCss(app.colors, !!buttonText);
      if (buttonText !== undefined) {
        startBtn.textContent = buttonText;
      } else {
        startBtn.innerHTML =
          `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
      }
      startBtn.addEventListener("click", () => {
        if (credentials || loadingCredentials || widgetError) {
          return setChatOpen(true);
        }
        openNameDialog();
      });
      containerEl.appendChild(startBtn);
    }
  };

  const setChatOpen = (open: boolean) => {
    isOpen = open;
    setHostStyles(host, isOpen, isMobile);
    if (bodyScrollUnlock) {
      bodyScrollUnlock();
      bodyScrollUnlock = null;
    }
    if (isOpen && isMobile) bodyScrollUnlock = lockBodyScroll();
    updateShadowContent();
  };

  const closeNameDialog = () => {
    if (!nameDialogCleanup) return;
    nameDialogCleanup();
    nameDialogCleanup = null;
  };

  const closeSecretIdentityDialog = () => {
    if (!secretIdentityCleanup) return;
    secretIdentityCleanup();
    secretIdentityCleanup = null;
  };

  const openSecretIdentityDialog = () => {
    if (secretIdentityCleanup) return;
    const app = appearance();
    if (!credentials) return;
    secretIdentityCleanup = renderSecretIdentityDialog({
      colors: app.colors,
      mode: app.mode,
      credentials,
      onClose: closeSecretIdentityDialog,
    });
  };

  const closeContextMenu = () => {
    if (!contextMenuCleanup) return;
    contextMenuCleanup();
    contextMenuCleanup = null;
  };

  const onCredentialsImported = (creds: Credentials) => {
    closeImportIdentityDialog();
    saveCredentials("aliceAndBotCredentials", creds);
    credentials = creds;
    conversationId = null;
    subscribeConversation();
    setChatOpen(true);
    showToast("Identity imported successfully");
  };

  const onNameSubmitted = (name: string) => {
    closeNameDialog();
    loadCredentialsForName(name);
    setChatOpen(true);
  };

  const closeImportIdentityDialog = () => {
    if (!importIdentityCleanup) return;
    importIdentityCleanup();
    importIdentityCleanup = null;
  };

  const openImportIdentityDialog = () => {
    if (importIdentityCleanup) return;
    const app = appearance();
    importIdentityCleanup = renderImportIdentityDialog({
      colors: app.colors,
      mode: app.mode,
      onClose: closeImportIdentityDialog,
      onSubmit: onCredentialsImported,
    });
  };

  const openNameDialog = () => {
    if (nameDialogCleanup) return;
    const app = appearance();
    nameDialogCleanup = renderNameDialog({
      colors: app.colors,
      mode: app.mode,
      onClose: closeNameDialog,
      onSubmit: onNameSubmitted,
      onImportRequested: () => {
        closeNameDialog();
        openImportIdentityDialog();
      },
    });
  };

  const subscribeConversation = () => {
    conversationUnsub?.();
    conversationUnsub = null;
    widgetError = null;
    if (!credentials) return;
    conversationUnsub = getOrCreateConversation(
      credentials,
      participants,
      (id) => {
        if (destroyed) return;
        widgetError = null;
        conversationId = id;
        updateShadowContent();
      },
      "",
      (err) => {
        if (destroyed) return;
        widgetError = formatWidgetError(err);
        updateShadowContent();
      },
    );
  };

  const loadCredentialsForName = (name: string) => {
    lastRequestedName = name;
    loadingCredentials = true;
    widgetError = null;
    loadOrCreateCredentials(name, "aliceAndBotCredentials")
      .then((creds) => {
        if (destroyed) return;
        loadingCredentials = false;
        if (!creds) return;
        credentials = creds;
        subscribeConversation();
        updateShadowContent();
      })
      .catch((err) => {
        console.error("Failed to load credentials for name", err);
        if (destroyed) return;
        loadingCredentials = false;
        widgetError = formatWidgetError(err);
        updateShadowContent();
      });
  };

  const retryConnection = () => {
    widgetError = null;
    if (credentials) {
      subscribeConversation();
      updateShadowContent();
      return;
    }
    if (lastRequestedName) {
      loadCredentialsForName(lastRequestedName);
      updateShadowContent();
      return;
    }
    setChatOpen(false);
    openNameDialog();
  };

  const escapeHandler = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (isOpen) setChatOpen(false);
  };
  globalThis.addEventListener("keydown", escapeHandler);

  setDarkModeOverride(darkModeOverrideForScheme(colorScheme));
  const unsubDark = subscribeDarkMode((dark) => {
    isDark = dark;
    updateShadowContent();
  });

  const unsubMobile = subscribeIsMobile((mobile) => {
    if (mobile === isMobile) return;
    isMobile = mobile;
    setHostStyles(host, isOpen, isMobile);
    if (bodyScrollUnlock) {
      bodyScrollUnlock();
      bodyScrollUnlock = null;
    }
    if (isOpen && isMobile) bodyScrollUnlock = lockBodyScroll();
    updateShadowContent();
  });

  const setupViewport = () => {
    const vv = globalThis.visualViewport;
    if (!vv) return () => {};
    const update = () => {
      viewportHeight = vv.height;
      if (isMobile && isOpen) {
        containerEl.style.cssText = containerCss({
          isMobile,
          isDark: appearance().mode === "dark",
          isOpen,
          viewportHeight,
        }) + ";pointer-events:auto";
      }
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  };
  const unsubViewport = setupViewport();

  const cancelBootstrap = bootstrapWidgetIdentity({
    defaultName,
    startOpen,
    loadExisting: () => loadCredentials("aliceAndBotCredentials"),
    loadOrCreate: (name) => {
      loadingCredentials = true;
      return loadOrCreateCredentials(name, "aliceAndBotCredentials").finally(
        () => {
          loadingCredentials = false;
        },
      );
    },
    onCredentials: (creds) => {
      credentials = creds;
      subscribeConversation();
      updateShadowContent();
    },
    onOpenChat: () => setChatOpen(true),
    onOpenNameDialog: openNameDialog,
    onError: (err) => {
      console.error("Failed to load credentials", err);
      widgetError = formatWidgetError(err);
      updateShadowContent();
    },
  });

  updateShadowContent();

  return {
    element: host,
    destroy: () => {
      destroyed = true;
      cancelBootstrap();
      globalThis.removeEventListener("keydown", escapeHandler);
      unsubDark();
      unsubMobile();
      unsubViewport();
      conversationUnsub?.();
      initialMessageUnsub?.();
      closeNameDialog();
      closeSecretIdentityDialog();
      closeImportIdentityDialog();
      closeContextMenu();
      if (bodyScrollUnlock) bodyScrollUnlock();
      setDarkModeOverride(null);
    },
  };
};
