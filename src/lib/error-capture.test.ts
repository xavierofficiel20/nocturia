import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isClientAbortError } from "./error-capture";

describe("isClientAbortError", () => {
  it("detects Node.js aborted errors and nested cause chains", () => {
    const inner = new Error("aborted");
    const outer = new Error("aborted", { cause: inner });
    const httpWrapped = new Error("HTTPError", { cause: outer });

    assert.equal(isClientAbortError(inner), true);
    assert.equal(isClientAbortError(outer), true);
    assert.equal(isClientAbortError(httpWrapped), true);
    assert.equal(isClientAbortError("Error: aborted"), true);
    assert.equal(isClientAbortError("caused by: Error: aborted"), true);
  });

  it("detects AbortError and socket disconnect codes", () => {
    const abortErr = new Error("The operation was aborted.");
    abortErr.name = "AbortError";
    const resetErr = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    const closedErr = Object.assign(new Error("premature close"), {
      code: "ERR_STREAM_PREMATURE_CLOSE",
    });

    assert.equal(isClientAbortError(abortErr), true);
    assert.equal(isClientAbortError(resetErr), true);
    assert.equal(isClientAbortError(closedErr), true);
  });

  it("never suppresses genuine application errors", () => {
    assert.equal(isClientAbortError(new TypeError("Cannot read properties of undefined")), false);
    assert.equal(isClientAbortError(new Error("Database connection failed")), false);
    assert.equal(isClientAbortError(null), false);
    assert.equal(isClientAbortError(undefined), false);
  });
});
