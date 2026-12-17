import { registryTestConfig } from "./test/vitest.shared.ts";

// The controller provisions and removes the database outside this runner.
export default registryTestConfig("database");
