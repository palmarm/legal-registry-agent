import { registryTestConfig } from "./test/vitest.shared.ts";

// Default execution is offline; database setup must never be imported here.
export default registryTestConfig("offline");
