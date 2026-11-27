import { registryTestConfig } from "./test/vitest.shared.ts";

// Discovery only for now: provisioning and migration hooks belong to Phase B.
export default registryTestConfig("database");
