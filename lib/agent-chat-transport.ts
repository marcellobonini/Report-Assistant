import type { ChatTransport, UIMessageChunk } from "ai"
import type { AgentMessage, ElectronAgent } from "./types/electron-agent"


export function createAgentChatTransport(
  getBridge: () => ElectronAgent | undefined = () => window.electronAgent,
): ChatTransport<AgentMessage> {
  return {
    async sendMessages({ chatId, messages, abortSignal }) {
      const bridge = getBridge()
      if (!bridge) {
        throw new Error("Application is not running in Electron.")
      }

      abortSignal?.throwIfAborted()
      
      const message = messages.findLast((message) => message.role === "user")
      const prompt = message?.parts
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n").trim()
      if (!prompt) throw new Error("Enter agent instructions.")

      const requestId = crypto.randomUUID()
      const textId = crypto.randomUUID()
      let cleanup = () => {}

      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          let finished = false
          let unsubscribe = () => {}

          const dispose = () => {
            unsubscribe()
            abortSignal?.removeEventListener("abort", abort)
          }
          const fail = (error: unknown) => {
            if (finished) return
            finished = true
            dispose()
            controller.error(error instanceof Error ? error : new Error(String(error)))
          }
          const abort = () => {
            bridge.cancel(requestId)
            fail(new DOMException("Przerwano polecenie.", "AbortError"))
          }

          cleanup = () => {
            if (finished) return
            finished = true
            bridge.cancel(requestId)
            dispose()
          }

          controller.enqueue({ type: "start", messageId: requestId })
          controller.enqueue({ type: "start-step" })
          controller.enqueue({ type: "text-start", id: textId })

          
          unsubscribe = bridge.subscribe(requestId, (event) => {
            if (finished) return
            if (event.type === "text") {
              controller.enqueue({ type: "text-delta", id: textId, delta: event.text })
            } else if (event.type === "file") {
              controller.enqueue({ type: "data-file", id: event.file.id, data: event.file })
            } else if (event.type === "metrics") {
              controller.enqueue({ type: "data-metrics", id: requestId, data: event.metrics })
            } else if (event.type === "error") {
              fail(new Error(event.message))
            } else {
              finished = true
              dispose()
              controller.enqueue({ type: "text-end", id: textId })
              controller.enqueue({ type: "finish-step" })
              controller.enqueue({ type: "finish", finishReason: "stop" })
              controller.close()
            }
          })
          abortSignal?.addEventListener("abort", abort, { once: true })
          if (abortSignal?.aborted) {
            abort()
          } else {
            void bridge.start({ requestId, chatId, prompt }).catch(fail)
          }
        },
        cancel() {
          cleanup()
        },
      })
    },
    async reconnectToStream() {
      return null
    },
  }
}

export const agentChatTransport = createAgentChatTransport()
