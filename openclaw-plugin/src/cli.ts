import {
  DEFAULT_ACCOUNT_ID,
  type OpenClawPluginApi,
} from "openclaw/plugin-sdk/core";
import { CHANNEL_ID, resolveAliceAndBotAccount } from "./config.js";
import {
  defaultCredentialsSdk,
  ensureCredentials,
  readPublicSignKeyIfPresent,
  type CredentialsSdk,
} from "./credentials.js";
import { resolvePluginStateDir } from "./runtime.js";
import {
  buildEmbedInfo,
  defaultSnippetSdk,
  type SnippetSdk,
} from "./snippet.js";

export type CliDependencies = {
  credentialsSdk?: CredentialsSdk;
  snippetSdk?: SnippetSdk;
  getStateDir?: () => string | undefined;
  writeLine?: (line: string) => void;
};

export type SnippetCommandOptions = {
  account?: string;
  init?: boolean;
  buttonText?: string;
  json?: boolean;
};

export const createRegisterAliceAndBotCli =
  ({
    credentialsSdk = defaultCredentialsSdk,
    snippetSdk = defaultSnippetSdk,
    getStateDir = resolvePluginStateDir,
    writeLine = (line) => console.log(line),
  }: CliDependencies = {}) =>
  (api: OpenClawPluginApi): void => {
    api.registerCli(
      ({ program, config, logger }) => {
        const root = program
          .command(CHANNEL_ID)
          .description("Alice&Bot end-to-end encrypted website chat widget tools");

        root
          .command("snippet")
          .description(
            "Print the ready-to-paste website chat widget <script> snippet and direct chat link",
          )
          .option(
            "--account <id>",
            "Configured Alice&Bot account ID",
            DEFAULT_ACCOUNT_ID,
          )
          .option(
            "--init",
            "Create a new local E2E identity (0600 permissions) if none exists yet",
            false,
          )
          .option(
            "--button-text <label>",
            "Override the launcher button text in the generated snippet",
          )
          .option("--json", "Output snippet metadata as JSON", false)
          .action(async (options: SnippetCommandOptions) => {
            const account = resolveAliceAndBotAccount(
              config,
              options.account,
              getStateDir(),
            );

            let publicSignKey: string | null = null;
            if (options.init) {
              const { credentials } = await ensureCredentials({
                account,
                sdk: credentialsSdk,
                logger,
              });
              publicSignKey = credentials.publicSignKey;
            } else {
              publicSignKey = await readPublicSignKeyIfPresent(
                account.credentialsPath,
              );
            }

            if (!publicSignKey) {
              writeLine(
                `No Alice&Bot identity found for account "${account.accountId}" at ${account.credentialsPath}.`,
              );
              writeLine(
                `Run "openclaw ${CHANNEL_ID} snippet --account ${account.accountId} --init" or start the OpenClaw gateway to generate one automatically.`,
              );
              return;
            }

            const buttonText = options.buttonText?.trim() || account.buttonText;
            const info = await buildEmbedInfo({
              publicSignKey,
              buttonText,
              sdk: snippetSdk,
            });

            if (options.json) {
              writeLine(
                JSON.stringify(
                  {
                    accountId: account.accountId,
                    publicSignKey: info.publicSignKey,
                    alias: account.alias ?? null,
                    buttonText: info.buttonText,
                    chatUrl: info.chatUrl,
                    widgetDemoUrl: info.widgetDemoUrl,
                    embedSnippet: info.embedSnippet,
                    credentialsPath: account.credentialsPath,
                  },
                  null,
                  2,
                ),
              );
              return;
            }

            writeLine(`Account: ${account.accountId}`);
            writeLine(`Public Sign Key: ${info.publicSignKey}`);
            if (account.alias) writeLine(`Alias: @${account.alias}`);
            writeLine(`Direct Chat Link: ${info.chatUrl}`);
            writeLine("");
            writeLine("Paste this snippet into your website HTML:");
            writeLine(info.embedSnippet);
            writeLine("");
            writeLine(`Live Widget Demo URL: ${info.widgetDemoUrl}`);
          });
      },
      { commands: [CHANNEL_ID] },
    );
  };

export const registerAliceAndBotCli = createRegisterAliceAndBotCli();
