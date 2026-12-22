import type { InstantAdminDatabase } from "@instantdb/admin";
import { context } from "@uri/inject";
import { createPermissionedMockDb } from "@uri/instantdb-mock";
import { apiClient as apiClientMaker } from "typed-api";
import webpush from "web-push";
import rules from "../../instant.perms.ts";
import schema from "../../instant.schema.ts";
import { backendApiSchema, injectApiClient } from "./api.ts";
import { clearBackendCaches } from "./cache.ts";
import { injectDb } from "./db.ts";
import { handleRequest } from "./main.ts";
import { injectVapidPublicKey } from "./notificationService.ts";
import { injectPublishStreamTopic } from "./uiUpdate.ts";

type Db = InstantAdminDatabase<typeof schema>;

export type TestDbCounts = {
  queries: number;
  transacts: number;
  queryBodies: string[];
  transactBodies: string[];
};

export type TestDb = {
  admin: Db;
  counts: TestDbCounts;
  asUser: (params: { token: string }) => ReturnType<
    ReturnType<typeof createPermissionedMockDb<typeof schema>>["asUser"]
  >;
};

const noOp = () => {};

const testVapidPublicKey = webpush.generateVAPIDKeys().publicKey;

const localComm = async <T, O>(params: T): Promise<O> => {
  const response = await handleRequest(
    new Request("http://local.test", {
      method: "POST",
      body: JSON.stringify(params),
    }),
  );
  if (response.status === 200) return response.json();
  throw new Error(`HTTP ${response.status}: ${await response.text()}`);
};

const localApiClient = apiClientMaker(localComm, backendApiSchema);

const serializeOps = (ops: unknown) => {
  try {
    return JSON.stringify(ops);
  } catch {
    return "";
  }
};

export const createTestDb = (): TestDb => {
  const permDb = createPermissionedMockDb(schema, rules);
  const counts: TestDbCounts = {
    queries: 0,
    transacts: 0,
    queryBodies: [],
    transactBodies: [],
  };
  const tokenUsers = new Map<string, { id: string; email: string }>();

  const createToken = async (
    input: string | { email: string } | { id: string },
  ) => {
    const email = typeof input === "string"
      ? input
      : "email" in input
      ? input.email
      : undefined;
    const requestedId = typeof input !== "string" && "id" in input
      ? input.id
      : undefined;
    await (typeof input === "string"
      ? permDb.admin.auth.createToken(input)
      : permDb.admin.auth.createToken(input));
    const where = email !== undefined ? { email } : { id: requestedId };
    const { $users } = await permDb.admin.query({
      $users: { $: { where } },
    });
    const user = $users[0];
    if (!user) throw new Error("Failed to create mock auth user");
    const token = crypto.randomUUID();
    tokenUsers.set(token, {
      id: user.id,
      email: typeof user.email === "string" ? user.email : "",
    });
    return token;
  };

  const verifyToken = (token: string) => {
    const user = tokenUsers.get(token);
    if (!user) return Promise.reject(new Error("Invalid mock auth token"));
    return Promise.resolve({
      id: user.id,
      email: user.email,
      refresh_token: token,
      isGuest: false,
    });
  };

  const auth = new Proxy(permDb.admin.auth, {
    get: (target, prop) => {
      if (prop === "createToken") return createToken;
      if (prop === "verifyToken") return verifyToken;
      return Reflect.get(target, prop);
    },
  });

  // @uri/instantdb-mock@0.1.1 pins @instantdb/admin@1.0.41 while this repo uses
  // 1.0.65, so their private-field brands differ even though the runtime API matches.
  const admin = new Proxy(permDb.admin, {
    get: (target, prop) => {
      if (prop === "auth") return auth;
      if (prop === "query") {
        return (q: unknown) => {
          counts.queries += 1;
          counts.queryBodies.push(JSON.stringify({ query: q }));
          return Reflect.apply(Reflect.get(target, "query"), target, [q]);
        };
      }
      if (prop === "transact") {
        return (chunks: unknown) => {
          counts.transacts += 1;
          counts.transactBodies.push(serializeOps(chunks));
          return Reflect.apply(
            Reflect.get(target, "transact"),
            target,
            [chunks],
          );
        };
      }
      return Reflect.get(target, prop);
    },
  }) as unknown as Db;

  const asUser: TestDb["asUser"] = ({ token }) => {
    const user = tokenUsers.get(token);
    if (!user) throw new Error("Invalid mock auth token");
    return permDb.asUser({ id: user.id, email: user.email });
  };

  return { admin, counts, asUser };
};

const activeTestDbContext = context<() => TestDb>(() => {
  throw new Error("No active test DB; run inside dbTest or withTestEnv");
});

export const getActiveTestDb = (): TestDb => activeTestDbContext.access();

export const withTestEnv = async <T>(fn: () => Promise<T>): Promise<T> => {
  const testDb = createTestDb();
  clearBackendCaches();
  return await activeTestDbContext.inject(() => testDb)(
    injectDb(testDb.admin)(
      injectPublishStreamTopic(noOp)(
        injectApiClient(localApiClient)(
          injectVapidPublicKey(() => testVapidPublicKey)(fn),
        ),
      ),
    ),
  )();
};
