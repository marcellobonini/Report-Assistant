"use client"

import { useChat } from "@ai-sdk/react"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Message, MessageContent, MessageFooter, MessageHeader } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { agentChatTransport } from "@/lib/agent-chat-transport"
import type { AgentFile, AgentMessage, AgentMetrics } from "@/lib/types/electron-agent"
import { Spinner } from "@/components/ui/spinner"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

export default function Page() {
  const [input, setInput] = useState("")
  const { messages, sendMessage, status, error, regenerate, stop, clearError } = useChat<AgentMessage>({
    transport: agentChatTransport,
  })
  const [savingFileId, setSavingFileId] = useState<string | null>(null)
  const [fileStatus, setFileStatus] = useState("")
  const isBusy = status === "submitted" || status === "streaming"

  async function handleSaveFile(file: AgentFile) {
    if (savingFileId) return
    setSavingFileId(file.id)
    setFileStatus("")

    try {
      const bridge = window.electronAgent
      if (!bridge) throw new Error("Application is not running in Electron.")
      
      const result = await bridge.saveFile(file.id)

      if(!result.canceled) {
        setFileStatus(`File ${file.name} saved successfully.`)
      }
    } catch (error) {
      setFileStatus(`Error saving file: ${error instanceof Error ? error.message : "Error saving file"}`)
    } finally {
      setSavingFileId(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = input.trim()
    if (!text || isBusy) return

    clearError()
    setInput("")
    void sendMessage({ text })
  }

  return (
    <main className="mx-auto flex h-dvh w-full max-w-4xl flex-col gap-4 p-4">
      <div>
        <h1 className="text-xl font-bold">Report Assistant</h1>
        <p className="text-xs text-muted-foreground">
          made by Krzysztof Imbierowicz & Maciej Kaniecki as a Engineering Thesis at Poznań University of Technology
        </p>
      </div>
      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1 rounded-lg border">
          <MessageScrollerViewport>
            <MessageScrollerContent className="p-4">
              {messages.length === 0 && (
                <MessageScrollerItem messageId="empty-chat">
                  <p className="text-sm text-muted-foreground">
                    No messages to be found.
                  </p>
                </MessageScrollerItem>
              )}
              {messages.map((message) => (
                <MessageScrollerItem
                  key={message.id}
                  messageId={message.id}
                  scrollAnchor={message.role === "user"}
                >
                  <Message align={message.role === "user" ? "end" : "start"}>
                    <MessageContent>
                      <MessageHeader>{message.role === "user" ? "You" : "Agent"}</MessageHeader>
                        {message.parts.map((part, index) => {
                          if (part.type === "text") {
                            return (
                              <div 
                                key={index}
                                className={
                                  message.role === "user"
                                  ? "max-w-full whitespace-pre-wrap rounded-lg bg-blue-500 text-primary-foreground px-3 py-3"
                                  : "markdown-message min-w-0 max-w-full rounded-lg bg-muted px-3 py-3"}
                              >
                                {message.role === "user" ? 
                                part.text 
                                :
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm]}
                                  components={{
                                    table: ({ children }) => (
                                      <div className="max-w-full overflow-x-auto">
                                        <table>{children}</table>
                                      </div>
                                    ),
                                  }}
                                >
                                  {part.text}
                                </ReactMarkdown>
                                }
                              </div>
                            )
                          }
                          if (part.type === "data-file") {
                            return (
                              <Button
                                key={part.data.id}
                                type="button"
                                variant="outline"
                                disabled={savingFileId !== null}
                                onClick={() => void handleSaveFile(part.data)}
                              >
                                {savingFileId === part.data.id
                                  ? "Saving..."
                                  : `Download file — ${part.data.name}`
                                }
                              </Button>
                            )
                          }
                          if (part.type === "data-metrics") {
                            const metrics = part.data
                            return (
                              <MessageFooter key={index} className="flex flex-row gap-8">
                                <span>Time to complete: {(metrics.durationMs/1000).toFixed(1)}s</span>
                                <span>Input tokens: {metrics.inputTokens}</span>
                                <span>Output tokens: {metrics.outputTokens}</span>
                              </MessageFooter>
                            )
                          }
                          return null
                        })}
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>
              ))}
              {isBusy && (
                <MessageScrollerItem messageId="agent-working">
                  <p role="status" className="text-sm text-muted-foreground flex flex-row items-center gap-2"><Spinner/> Working...</p>
                </MessageScrollerItem>
              )}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      {fileStatus && (
        <p role="status" className="text-sm text-muted-foreground">
          {fileStatus}
        </p>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
          <p className="min-w-0 flex-1">{error.message}</p>
          <Button type="button" variant="outline" disabled={isBusy} onClick={() => void regenerate()}>
            Try again
          </Button>
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex items-end gap-3">
        <div className="flex flex-row items-baseline gap-3 w-full">
          <textarea
            id="prompt"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={1}
            required
            placeholder="Report on AD project from march 2026 till now..."
            className="w-full resize-none rounded-lg border bg-background px-3 py-2 text-sm"
          />
          {isBusy ? (
            <Button key="stop" type="button" variant="outline" onClick={() => {
              event?.preventDefault()
              void stop()
            }}>Stop</Button>
          ) : (
            <Button key="send" type="submit" disabled={!input.trim()}>Send</Button>
          )}
        </div>
      </form>
    </main>
  )
}
