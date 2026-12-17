export function runOperation(command: string, args: string[], options: {
  cwd: string;
  env: NodeJS.ProcessEnv;
  quiet: boolean;
  timeout: number;
  grace: number;
  drain: number;
}): Promise<{ code: number; signal: NodeJS.Signals | null; stdout: string }>;
