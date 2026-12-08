import { main } from "../../verify-docker.mjs";
const [project, dockerCommand, timeout] = process.argv.slice(2);
await main({ project, dockerCommand, operationOptions: { timeout: Number(timeout), grace: 100, drain: 150 } });
