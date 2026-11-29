import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { authStubState } from "./testAlias";
import {
  apiErrorResponse,
  getErrorMessage,
  parseBoundedJsonBody,
  requireAuthEmail,
} from "../lib/apiAuth";
import User from "../models/User";
import AiEvaluation from "../models/AiEvaluation";
import TripPlan from "../models/TripPlan";

test("lib/apiAuth covers requireAuthEmail, getErrorMessage, apiErrorResponse, and parseBoundedJsonBody", async () => {
  authStubState.session = null;
  const noSession = await requireAuthEmail("Sign in required");
  assert.equal(noSession.email, null);
  assert.equal(noSession.response?.status, 401);

  authStubState.session = { user: { name: "NoEmail" } as never };
  const noEmail = await requireAuthEmail();
  assert.equal(noEmail.email, null);
  assert.equal(noEmail.response?.status, 401);

  authStubState.session = { user: { email: "User@Example.COM" } };
  const okAuth = await requireAuthEmail();
  assert.equal(okAuth.email, "user@example.com");
  assert.equal(okAuth.response, null);
  authStubState.session = null;

  assert.equal(getErrorMessage(new Error("boom"), "fallback"), "boom");
  assert.equal(getErrorMessage("raw", "fallback"), "fallback");

  const r500 = apiErrorResponse("ctx", new Error("secret db detail"), "Safe error");
  assert.equal(r500.status, 500);
  const j500 = await r500.json();
  assert.equal(j500.error.code, "INTERNAL_ERROR");
  assert.equal(j500.error.message, "Safe error");

  const r400 = apiErrorResponse("ctx", new Error("Bad field"), "fallback", { status: 400 });
  assert.equal(r400.status, 400);
  assert.equal((await r400.json()).error.code, "BAD_REQUEST");

  const r404 = apiErrorResponse("ctx", new Error("Missing"), "fallback", { status: 404 });
  assert.equal(r404.status, 404);
  assert.equal((await r404.json()).error.code, "NOT_FOUND");

  const tooBig = await parseBoundedJsonBody(
    new Request("https://test.local", { method: "POST", body: "x".repeat(20) }),
    10,
    "Too large"
  );
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.response.status, 400);

  const nonObj = await parseBoundedJsonBody(
    new Request("https://test.local", { method: "POST", body: "[1,2]" }),
    100,
    "Too large"
  );
  assert.equal(nonObj.ok, false);

  const badJson = await parseBoundedJsonBody(
    new Request("https://test.local", { method: "POST", body: "{bad" }),
    100,
    "Too large"
  );
  assert.equal(badJson.ok, false);

  const okJson = await parseBoundedJsonBody(
    new Request("https://test.local", { method: "POST", body: '{"a":1}' }),
    100,
    "Too large"
  );
  assert.equal(okJson.ok, true);
  if (okJson.ok) assert.deepEqual(okJson.body, { a: 1 });
});

test("Mongoose schemas validate valid and invalid documents with validateSync without DB", () => {
  const invalidUser = new User({ role: "superadmin" });
  const userErr = invalidUser.validateSync();
  assert.ok(userErr?.errors.name);
  assert.ok(userErr?.errors.email);
  assert.ok(userErr?.errors.role);

  const validUser = new User({ name: "Asha", email: "asha@example.com", role: "user" });
  assert.equal(validUser.validateSync(), undefined);

  const invalidEval = new AiEvaluation({ evaluationType: "unknown_type" });
  const evalErr = invalidEval.validateSync();
  assert.ok(evalErr?.errors.userEmail);
  assert.ok(evalErr?.errors.evaluationType);

  const validEval = new AiEvaluation({
    user: new mongoose.Types.ObjectId(),
    userEmail: "asha@example.com",
    evaluationType: "recalibration",
    aiPlan: { status: { risk_level: "moderate" } },
  });
  assert.equal(validEval.validateSync(), undefined);

  const invalidTrip = new TripPlan({});
  const tripErr = invalidTrip.validateSync();
  assert.ok(tripErr?.errors.userEmail);
  assert.ok(tripErr?.errors.startDate);
  assert.ok(tripErr?.errors.plan);

  const validTrip = new TripPlan({
    user: new mongoose.Types.ObjectId(),
    userEmail: "asha@example.com",
    startDate: "2026-12-10",
    startTime: "09:00",
    endDate: "2026-12-12",
    plan: { trip_summary: { title: "Trip" } },
    status: "active",
  });
  assert.equal(validTrip.validateSync(), undefined);
});
