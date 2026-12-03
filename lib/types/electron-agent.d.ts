import type { UIMessage } from "ai"

export type AgentRequest = { requestId: string; chatId: string; prompt: string }

export type AgentMetrics = {
  durationMs: number
  inputTokens: number
  outputTokens: number
}

export type AgentFile = { id: string, name: string}

export type AgentGeneratedFile = AgentFile & { buffer: Uint8Array }

export type AgentRunOptions = {
  chatId?: string
  signal?: AbortSignal
  onText?: (text: string) => void
  onFile?: (file: AgentGeneratedFile) => void | Promise<void>
  onMetrics?: (metrics: AgentMetrics) => void
}

export type AgentMessage = UIMessage<unknown, {file: AgentFile, metrics: AgentMetrics}>

export type AgentEvent = { requestId: string } & (
  | { type: "text"; text: string }
  | { type: "file"; file: AgentFile }
  | { type: "metrics"; metrics: AgentMetrics }
  | { type: "done" }
  | { type: "error"; message: string }
)

export type SaveFileResult = { canceled: boolean }

export interface ElectronAgent {
  start(request: AgentRequest): Promise<void>
  subscribe(requestId: string, listener: (event: AgentEvent) => void): () => void
  cancel(requestId: string): void
  saveFile(fileId: string): Promise<SaveFileResult>
}

declare global {
  interface Window {
    electronAgent?: ElectronAgent
  }
}
