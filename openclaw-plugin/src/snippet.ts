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
  };
};
