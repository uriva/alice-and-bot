import { hasInstantAdminToken } from "./db.ts";

const missingTokenNote = "(requires a live InstantDB admin token)";

const onRunner = () => Boolean(Deno.env.get("GITHUB_ACTIONS"));

export const dbTest = (name: string, fn: () => Promise<void>) => {
  const configured = hasInstantAdminToken();
  if (!configured && onRunner()) {
    Deno.test({
      name: `${name} ${missingTokenNote}`,
      fn: () => {
        throw new Error(
          "INSTANT_ADMIN_TOKEN is missing on the runner, so this database test cannot run. Add the Actions secret instead of letting the test skip.",
        );
      },
    });
    return;
  }
  Deno.test({
    name: configured ? name : `${name} ${missingTokenNote}`,
    ignore: !configured,
    fn,
  });
};
