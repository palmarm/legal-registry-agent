import { registryTestConfig } from "./test/vitest.shared.ts";

// Database suites own their disposable lifecycle explicitly.
export default registryTestConfig("database");
