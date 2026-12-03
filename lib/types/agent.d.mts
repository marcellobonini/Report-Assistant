import type { AgentRunOptions } from "./electron-agent.d.ts";

export function runAgent(
  prompt: string, 
  options?: AgentRunOptions,
): Promise<string>;
