import { chatWithMeLink, embedScript } from "alice-and-bot";
import { DEFAULT_BUTTON_TEXT } from "./config.js";

export type SnippetSdk = {
  embedScript: typeof embedScript;
  chatWithMeLink: typeof chatWithMeLink;
};

export const defaultSnippetSdk: SnippetSdk = {
  embedScript,
  chatWithMeLink,
};

export type EmbedInfo = {
  publicSignKey: string;
  buttonText: string;
  embedSnippet: string;
  chatUrl: string;
  widgetDemoUrl: string;
};

export const buildWidgetDemoUrl = ({
  publicSignKey,
  buttonText,
}: {
  publicSignKey: string;
  buttonText?: string;
}): string => {
  const url = new URL("https://aliceandbot.com/widget");
  url.searchParams.set("key", publicSignKey);
  const trimmed = buttonText?.trim();
  if (trimmed && trimmed !== DEFAULT_BUTTON_TEXT) {
    url.searchParams.set("button", trimmed);
  }
  return url.toString();
};

export const buildEmbedSnippet = ({
  publicSignKey,
  buttonText = DEFAULT_BUTTON_TEXT,
  sdk = defaultSnippetSdk,
}: {
  publicSignKey: string;
  buttonText?: string;
  sdk?: Pick<SnippetSdk, "embedScript">;
}): string =>
  sdk
    .embedScript({
      participants: [publicSignKey],
      buttonText,
    })
    .trim();

export const buildEmbedInfo = async ({
  publicSignKey,
  buttonText = DEFAULT_BUTTON_TEXT,
  sdk = defaultSnippetSdk,
}: {
  publicSignKey: string;
  buttonText?: string;
  sdk?: SnippetSdk;
}): Promise<EmbedInfo> => {
  const resolvedButtonText = buttonText.trim() || DEFAULT_BUTTON_TEXT;
  const [embedSnippet, chatUrl] = await Promise.all([
    Promise.resolve(
      buildEmbedSnippet({
        publicSignKey,
        buttonText: resolvedButtonText,
        sdk,
      }),
    ),
    sdk.chatWithMeLink(publicSignKey),
  ]);
  return {
    publicSignKey,
    buttonText: resolvedButtonText,
    embedSnippet,
    chatUrl,
    widgetDemoUrl: buildWidgetDemoUrl({
      publicSignKey,
      buttonText: resolvedButtonText,
    }),
  };
};
