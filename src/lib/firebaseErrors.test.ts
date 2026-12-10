import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getFirebaseErrorMessage } from "./firebaseErrors.ts";

describe("getFirebaseErrorMessage", () => {
  it("maps known Firebase Auth error codes to user-friendly messages", () => {
    assert.equal(
      getFirebaseErrorMessage({ code: "auth/invalid-credential" }),
      "Invalid email or password.",
    );
    assert.equal(
      getFirebaseErrorMessage({ code: "auth/email-already-in-use" }),
      "Email is already registered.",
    );
    assert.equal(
      getFirebaseErrorMessage({ code: "auth/too-many-requests" }),
      "Too many login attempts. Please try again later.",
    );
  });

  it("falls back gracefully for unknown or non-object errors", () => {
    assert.equal(getFirebaseErrorMessage({ message: "Custom error" }), "Custom error");
    assert.equal(getFirebaseErrorMessage(null), "An unexpected error occurred. Please try again.");
  });
});
