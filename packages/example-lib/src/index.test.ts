import { describe, expect, it } from "vite-plus/test";

import { createGreeting } from "@monoprojects/example-lib";

describe("createGreeting", () => {
  it("greets the provided name", () => {
    expect(createGreeting("Ada")).toEqual({ message: "Hello, Ada!" });
  });
});
