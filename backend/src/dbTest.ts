import { hasInstantAdminToken } from "./db.ts";

export const dbTest = (name: string, fn: () => Promise<void>) => {
  const configured = hasInstantAdminToken();
  Deno.test({
    name: configured ? name : `${name} (requires a live InstantDB admin token)`,
    ignore: !configured,
    fn,
  });
};
