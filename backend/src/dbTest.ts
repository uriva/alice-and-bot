import { withTestEnv } from "./testDb.ts";

export const dbTest = (name: string, fn: () => Promise<void>) => {
  Deno.test(name, () => withTestEnv(fn));
};
