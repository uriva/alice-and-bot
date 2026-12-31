import { describe, expect, it, vi } from "vitest";
import { chunkText } from "../src/chunk.js";
import { createLruMap } from "../src/lru.js";
import {
  buildEmbedInfo,
  buildEmbedSnippet,
  buildWidgetDemoUrl,
} from "../src/snippet.js";

describe("snippet generation", () => {
  it("delegates to alice-and-bot embedScript and chatWithMeLink and builds a shareable widget demo URL", async () => {
    const embedScript = vi.fn(
      ({ participants, buttonText }) =>
        `\n<script>load(${JSON.stringify({ participants, buttonText })})</script>\n`,
    );
    const chatWithMeLink = vi.fn(async (pk: string) => `https://aliceandbot.com/chat?chatWith=${pk.slice(0, 8)}`);

    const snippet = buildEmbedSnippet({
      publicSignKey: "syn_pk_123456789",
      buttonText: "Ask AI",
      sdk: { embedScript },
    });
    expect(embedScript).toHaveBeenCalledWith({
      participants: ["syn_pk_123456789"],
      buttonText: "Ask AI",
    });
    expect(snippet).toBe(
      '<script>load({"participants":["syn_pk_123456789"],"buttonText":"Ask AI"})</script>',
    );

    expect(buildWidgetDemoUrl({ publicSignKey: "syn_pk_123+456==" })).toBe(
      "https://aliceandbot.com/widget?key=syn_pk_123%2B456%3D%3D",
    );
    expect(
      buildWidgetDemoUrl({
        publicSignKey: "syn_pk_123456789",
        buttonText: "Ask AI",
      }),
    ).toBe("https://aliceandbot.com/widget?key=syn_pk_123456789&button=Ask+AI");

    const info = await buildEmbedInfo({
      publicSignKey: "syn_pk_123456789",
      buttonText: "Ask AI",
      sdk: { embedScript, chatWithMeLink },
    });
    expect(info.chatUrl).toBe("https://aliceandbot.com/chat?chatWith=syn_pk_1");
    expect(info.embedSnippet).toBe(snippet);
    expect(info.widgetDemoUrl).toBe(
      "https://aliceandbot.com/widget?key=syn_pk_123456789&button=Ask+AI",
    );
  });
});

describe("chunkText", () => {
  it("splits long text cleanly without exceeding chunk limit", () => {
    expect(chunkText("", 100)).toEqual([]);
    expect(chunkText("short reply", 100)).toEqual(["short reply"]);

    const paraA = "a".repeat(60);
    const paraB = "b".repeat(60);
    const chunks = chunkText(`${paraA}\n\n${paraB}`, 80);
    expect(chunks).toEqual([paraA, paraB]);

    const hugeUnbroken = "x".repeat(12_000);
    const parts = chunkText(hugeUnbroken, 3_500);
    expect(parts.length).toBe(4);
    expect(parts.every((p) => p.length <= 3_500)).toBe(true);
    expect(parts.join("")).toBe(hugeUnbroken);
  });
});

describe("createLruMap", () => {
  it("evicts least recently used entry when capacity is exceeded", () => {
    const lru = createLruMap<string, string>(2);
    lru.set("a", "1");
    lru.set("b", "2");
    expect(lru.get("a")).toBe("1");
    lru.set("c", "3");
    expect(lru.has("b")).toBe(false);
    expect(lru.get("a")).toBe("1");
    expect(lru.get("c")).toBe("3");
    expect(lru.size()).toBe(2);
  });
});
