import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

const distRoot = path.resolve(__dirname, "..");

test("connectToDatabase caches connection, reuses global cache, and resets promise on failure", async () => {
  const mongooseId = require.resolve("mongoose");
  const mongodbId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const prevMongoCache = require.cache[mongodbId];
  const prevMongoose = require.cache[mongooseId];
  const prevGlobalCache = global.mongooseCache;
  const prevUri = process.env.MONGODB_URI;

  let connectCalls = 0;
  let shouldFail = true;

  require.cache[mongooseId] = {
    id: mongooseId,
    filename: mongooseId,
    loaded: true,
    exports: {
      __esModule: true,
      default: {
        connect: async () => {
          connectCalls += 1;
          if (shouldFail) throw new Error("Mongo connect refused");
          return { connection: { readyState: 1 } };
        },
      },
    },
  } as unknown as NodeModule;

  try {
    delete require.cache[mongodbId];
    (global as { mongooseCache?: unknown }).mongooseCache = undefined;
    delete process.env.MONGODB_URI;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod1 = require(mongodbId) as typeof import("../lib/mongodb");
    await assert.rejects(() => mod1.connectToDatabase(), /Mongo connect refused/);
    assert.equal(connectCalls, 1);
    assert.equal(global.mongooseCache.promise, null);

    shouldFail = false;
    const conn1 = await mod1.connectToDatabase();
    const conn2 = await mod1.connectToDatabase();
    assert.equal(conn1, conn2);
    assert.equal(connectCalls, 2);
  } finally {
    if (prevMongoCache) require.cache[mongodbId] = prevMongoCache;
    else delete require.cache[mongodbId];
    if (prevMongoose) require.cache[mongooseId] = prevMongoose;
    else delete require.cache[mongooseId];
    (global as { mongooseCache?: unknown }).mongooseCache = prevGlobalCache;
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }
});

test("authOptions callbacks handle signIn, jwt, session, and missing env vars", async () => {
  const mongoId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const userId = require.resolve(path.join(distRoot, "models", "User"));
  const authId = require.resolve(path.join(distRoot, "lib", "auth"));
  const ids = [mongoId, userId, authId];
  const prev = new Map<string, NodeModule | undefined>();
  for (const id of ids) {
    prev.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const prevUri = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb://localhost:27017/test";

  let savedCount = 0;
  let dbUserState: {
    googleId?: string;
    image?: string;
    onboardingCompleted?: boolean;
    role?: string;
    save: () => Promise<void>;
  } | null = {
    onboardingCompleted: true,
    role: "admin",
    save: async () => {
      savedCount += 1;
    },
  };
  let throwDb = false;

  require.cache[mongoId] = {
    id: mongoId,
    filename: mongoId,
    loaded: true,
    exports: { __esModule: true, default: async () => ({}) },
  } as unknown as NodeModule;
  require.cache[userId] = {
    id: userId,
    filename: userId,
    loaded: true,
    exports: {
      __esModule: true,
      default: {
        findOne: () => {
          if (throwDb) throw new Error("DB down");
          const doc = dbUserState;
          return {
            select: () => ({
              lean: async () => doc,
            }),
            then: (resolve: (v: unknown) => void) => resolve(doc),
          };
        },
      },
    },
  } as unknown as NodeModule;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { authOptions } = require(authId) as typeof import("../lib/auth");
    const callbacks = authOptions.callbacks!;

    // signIn: non-google allowed; google without email rejected; google with email syncs user
    const nonGoogle = await callbacks.signIn!({
      user: { id: "1" },
      account: { provider: "github", type: "oauth", providerAccountId: "g1" },
    });
    assert.equal(nonGoogle, true);

    const noEmail = await callbacks.signIn!({
      user: { id: "1", email: null },
      account: { provider: "google", type: "oauth", providerAccountId: "g1" },
    });
    assert.equal(noEmail, false);

    const okSignIn = await callbacks.signIn!({
      user: { id: "1", email: "user@example.com", image: "https://img.test/a.png" },
      account: { provider: "google", type: "oauth", providerAccountId: "google-123" },
    });
    assert.equal(okSignIn, true);
    assert.equal(savedCount, 1);
    assert.equal(dbUserState?.googleId, "google-123");

    // jwt: hydrates token when user exists, sets inDb=false when missing, handles DB error
    const tokenFound = await callbacks.jwt!({
      token: { email: "user@example.com" },
      user: { id: "sub-1", email: "user@example.com" },
      account: { provider: "google", type: "oauth", providerAccountId: "google-123" },
    });
    assert.equal(tokenFound.sub, "sub-1");
    assert.equal(tokenFound.inDb, true);
    assert.equal(tokenFound.onboardingCompleted, true);
    assert.equal(tokenFound.role, "admin");

    dbUserState = null;
    const tokenMissing = await callbacks.jwt!({
      token: { email: "new@example.com" },
      user: { id: "sub-2", email: "new@example.com" },
      account: null,
    });
    assert.equal(tokenMissing.inDb, false);
    assert.equal(tokenMissing.onboardingCompleted, false);

    throwDb = true;
    const signInOnDbErr = await callbacks.signIn!({
      user: { id: "1", email: "user@example.com" },
      account: { provider: "google", type: "oauth", providerAccountId: "g1" },
    });
    assert.equal(signInOnDbErr, true);
    const jwtOnDbErr = await callbacks.jwt!({
      token: { email: "user@example.com" },
      user: { id: "sub-1", email: "user@example.com" },
      account: null,
    });
    assert.equal(jwtOnDbErr.email, "user@example.com");

    // session: maps token fields onto session.user
    const session = await callbacks.session!({
      session: { user: { name: "Test" }, expires: "2099-01-01" },
      token: { sub: "sub-1", role: "admin", onboardingCompleted: true, inDb: true },
      user: { id: "sub-1", email: "user@example.com", emailVerified: null },
      newSession: undefined,
      trigger: "update",
    });
    const sessionUser = session.user as unknown as Record<string, unknown>;
    assert.equal(sessionUser.id, "sub-1");
    assert.equal(sessionUser.role, "admin");
    assert.equal(sessionUser.onboardingCompleted, true);
    assert.equal(sessionUser.inDb, true);
  } finally {
    for (const [id, entry] of prev.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }
});
