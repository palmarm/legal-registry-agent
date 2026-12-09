import { expect, test } from "vitest";

// Disposable hosted negative control; never merge this fictional mismatch.
test("hosted negative control: fictional document version mismatch", () => {
  expect({ documentId: "FICTIONAL-CI-D01", version: 1 }).toEqual({
    documentId: "FICTIONAL-CI-D01",
    version: 2,
  });
});
