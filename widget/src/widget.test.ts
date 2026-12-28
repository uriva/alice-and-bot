if (
  typeof (globalThis as unknown as { Element: unknown }).Element === "undefined"
) {
  class DummyElement {}
  (DummyElement.prototype as unknown as Record<string, unknown>)
    .replaceChildren = () => {};
  (globalThis as unknown as { Element: unknown }).Element = DummyElement;
  (globalThis as unknown as { HTMLElement: unknown }).HTMLElement =
    DummyElement;
  (globalThis as unknown as { customElements: unknown }).customElements = {
    get: () => {},
    define: () => {},
  };
}
if (
  typeof (globalThis as unknown as { requestAnimationFrame: unknown })
    .requestAnimationFrame === "undefined"
) {
  (globalThis as unknown as { requestAnimationFrame: unknown })
    .requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(cb, 16);
}

import { assertEquals, assertMatch, assertNotMatch } from "@std/assert";
import { closeButtonCss, dialogBoxCss } from "./styles.ts";

const dummyColors = {
  background: "#fff",
  text: "#000",
  surface: "#fff",
  border: "#e5e7eb",
  overlay: "rgba(0,0,0,0.5)",
  primary: "#3b82f6",
  primaryText: "#fff",
  neutralBg: "#f3f4f6",
  neutralText: "#374151",
  startButton: "#3b82f6",
  startButtonText: "#fff",
  startShadow: "rgba(0,0,0,0.2)",
  inputBackground: "#fff",
  inputText: "#000",
  inputBorder: "#e5e7eb",
} as const;

Deno.test("widget container has smooth open animation when opened on desktop", async () => {
  const { containerCss } = await import("./widget.ts");
  const css = containerCss({
    isMobile: false,
    isDark: false,
    isOpen: true,
  });
  assertMatch(css, /animation:\s*widget-open/);
  assertMatch(css, /transform-origin:\s*bottom right/);
});

Deno.test("widget container has slide open animation when opened on mobile", async () => {
  const { containerCss } = await import("./widget.ts");
  const css = containerCss({
    isMobile: true,
    isDark: false,
    isOpen: true,
  });
  assertMatch(css, /animation:\s*widget-mobile-open/);
});

Deno.test("widgetBaseCss contains keyframe animations for widget open", async () => {
  const { widgetBaseCss } = await import("./widget.ts");
  const css = widgetBaseCss({
    colorScheme: "light",
    headerColor: "#000",
    hoverBg: "rgba(0,0,0,0.1)",
  });
  assertMatch(css, /@keyframes widget-open/);
  assertMatch(css, /@keyframes widget-mobile-open/);
  assertMatch(css, /@keyframes widget-dialog-open/);
});

Deno.test("widget close button is flat — no box-shadow", () => {
  const css = closeButtonCss({ colors: dummyColors });
  assertNotMatch(css, /box-shadow/);
});

Deno.test("widget close button top position is 8px for vertical alignment", () => {
  const css = closeButtonCss({ colors: dummyColors });
  assertMatch(css, /top:8px/);
});

Deno.test("widget name dialog uses rounded centered popup style", () => {
  const css = dialogBoxCss({ colors: dummyColors, mode: "light" });
  assertMatch(css, /border-radius:16px/);
  assertMatch(css, /min-width:260px/);
  assertMatch(css, /max-width:320px/);
  assertMatch(css, /align-items:center/);
  assertMatch(css, /padding:24px/);
});

Deno.test("chat-box title-bar inner padding-right is beautiful and dynamic to avoid overlap and align perfectly with absolute close button", () => {
  const code = Deno.readTextFileSync(
    new URL("../../lit/components/chat-box.ts", import.meta.url),
  );
  const match = code.match(
    /padding:0\s+\$\{\s*this\s*\.\s*onClose(?:\s*\|\|\s*this\s*\.\s*onBack)?\s+\?\s*"16px"\s*:\s*"44px"\s*\}\s+0\s+16px/,
  );
  if (!match) {
    throw new Error(
      "Could not find beautiful dynamic title-bar padding in chat-box.ts",
    );
  }
});

Deno.test("resolveAppearance elevates dark input surface and adapts inputText for custom light inputBackground", async () => {
  const { containerCss, resolveAppearance } = await import("./widget.ts");
  const darkDefault = resolveAppearance(undefined, true);
  assertMatch(darkDefault.colors.inputBackground, /^#1c1b19$/);
  assertMatch(darkDefault.colors.inputText, /^#f3f1ea$/);

  const darkWithLightInput = resolveAppearance(
    { dark: { inputBackground: "#e5e6eb" } },
    true,
  );
  assertMatch(darkWithLightInput.colors.inputBackground, /^#e5e6eb$/);
  assertMatch(darkWithLightInput.colors.inputText, /^#181715$/);

  const darkDesktopContainer = containerCss({
    isMobile: false,
    isDark: true,
    isOpen: true,
  });
  assertMatch(darkDesktopContainer, /border:1px solid rgba\(255,255,255,/);
  assertMatch(darkDesktopContainer, /border-radius:16px/);
});

Deno.test("bootstrapWidgetIdentity loads or creates credentials only once when defaultName and startOpen are both set", async () => {
  const { bootstrapWidgetIdentity } = await import("./widget.ts");
  const fakeCreds = {
    publicSignKey: "pub-1",
    privateSignKey: "priv-1",
    privateEncryptKey: "enc-1",
  };
  const counts = { loadOrCreate: 0, open: 0 };
  const receivedCreds: string[] = [];
  const errors: unknown[] = [];
  const deferred: { resolve?: (creds: typeof fakeCreds) => void } = {};

  bootstrapWidgetIdentity({
    defaultName: "Visitor",
    startOpen: true,
    loadExisting: () => null,
    loadOrCreate: () => {
      counts.loadOrCreate += 1;
      return new Promise((resolve) => {
        deferred.resolve = resolve;
      });
    },
    onCredentials: (c) => receivedCreds.push(c.publicSignKey),
    onOpenChat: () => {
      counts.open += 1;
    },
    onOpenNameDialog: () => {
      throw new Error("should not open name dialog when defaultName is set");
    },
    onError: (err) => errors.push(err),
  });

  assertEquals(counts.loadOrCreate, 1);
  deferred.resolve?.(fakeCreds);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assertEquals(counts.loadOrCreate, 1);
  assertEquals(receivedCreds, ["pub-1"]);
  assertEquals(counts.open, 1);
  assertEquals(errors, []);
});

Deno.test("bootstrapWidgetIdentity skips loadOrCreate when existing credentials are already stored", async () => {
  const { bootstrapWidgetIdentity } = await import("./widget.ts");
  const existing = {
    publicSignKey: "existing-pub",
    privateSignKey: "existing-priv",
    privateEncryptKey: "existing-enc",
  };
  const counts = { loadOrCreate: 0, open: 0 };
  const receivedCreds: string[] = [];

  bootstrapWidgetIdentity({
    defaultName: "Visitor",
    startOpen: true,
    loadExisting: () => existing,
    loadOrCreate: () => {
      counts.loadOrCreate += 1;
      return Promise.resolve(existing);
    },
    onCredentials: (c) => receivedCreds.push(c.publicSignKey),
    onOpenChat: () => {
      counts.open += 1;
    },
    onOpenNameDialog: () => {
      throw new Error("should not open name dialog");
    },
    onError: () => {
      throw new Error("should not error");
    },
  });

  assertEquals(counts.loadOrCreate, 0);
  assertEquals(receivedCreds, ["existing-pub"]);
  assertEquals(counts.open, 1);
});

Deno.test("bootstrapWidgetIdentity reports error and opens widget when credential creation fails with startOpen", async () => {
  const { bootstrapWidgetIdentity } = await import("./widget.ts");
  const failure = new Error("network down");
  const errors: unknown[] = [];
  const counts = { open: 0 };

  bootstrapWidgetIdentity({
    defaultName: "Visitor",
    startOpen: true,
    loadExisting: () => null,
    loadOrCreate: () => Promise.reject(failure),
    onCredentials: () => {
      throw new Error("should not emit credentials on failure");
    },
    onOpenChat: () => {
      counts.open += 1;
    },
    onOpenNameDialog: () => {
      throw new Error("should not open name dialog");
    },
    onError: (err) => errors.push(err),
  });

  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(errors, [failure]);
  assertEquals(counts.open, 1);
});

Deno.test("bootstrapWidgetIdentity ignores late resolution after cancellation", async () => {
  const { bootstrapWidgetIdentity } = await import("./widget.ts");
  const fakeCreds = {
    publicSignKey: "pub-late",
    privateSignKey: "priv-late",
    privateEncryptKey: "enc-late",
  };
  const deferred: { resolve?: (creds: typeof fakeCreds) => void } = {};
  const counts = { calls: 0 };

  const cancel = bootstrapWidgetIdentity({
    defaultName: "Visitor",
    startOpen: true,
    loadExisting: () => null,
    loadOrCreate: () =>
      new Promise((resolve) => {
        deferred.resolve = resolve;
      }),
    onCredentials: () => {
      counts.calls += 1;
    },
    onOpenChat: () => {
      counts.calls += 1;
    },
    onOpenNameDialog: () => {
      counts.calls += 1;
    },
    onError: () => {
      counts.calls += 1;
    },
  });

  cancel();
  deferred.resolve?.(fakeCreds);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(counts.calls, 0);
});

Deno.test("formatWidgetError maps incoming-conversations-disabled and other errors to user-friendly messages", async () => {
  const { formatWidgetError } = await import("./widget.ts");
  assertMatch(
    formatWidgetError("incoming-conversations-disabled"),
    /not currently accepting new conversations/i,
  );
  assertMatch(
    formatWidgetError({ error: "incoming-conversations-disabled" }),
    /not currently accepting new conversations/i,
  );
  assertMatch(
    formatWidgetError("invalid-participants"),
    /could not be found/i,
  );
  assertMatch(
    formatWidgetError(new TypeError("Failed to fetch")),
    /please try again/i,
  );
});

Deno.test("widget.ts does not duplicate loadOrCreateCredentials on defaultName + startOpen", () => {
  const code = Deno.readTextFileSync(
    new URL("./widget.ts", import.meta.url),
  );
  assertNotMatch(code, /waitForCreds/);
  assertMatch(code, /bootstrapWidgetIdentity\(/);
  assertMatch(code, /sendInitialMessageWhenEmpty\(/);
});
