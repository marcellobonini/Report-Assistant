import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import serve from "electron-serve";
import type { AgentEvent, AgentMetrics, AgentGeneratedFile, AgentRequest, AgentRunOptions, SaveFileResult } from "../lib/types/electron-agent.js";
import { writeFile } from "node:fs/promises";

const isDev = !app.isPackaged && !process.argv.includes("--preview");

// Rejestrujemy obsługę plików przed gotowością aplikacji.
const loadStaticPage = isDev
  ? null
  : serve({ directory: "out" });

let mainWindow: BrowserWindow | null = null;

const requests = new Map<string, { senderId: number; controller: AbortController }>();

const generatedFiles = new Map<string,AgentGeneratedFile & { senderId: number }>();

function isTrustedURL(value: string): boolean {
  try {
    const url = new URL(value);
    return isDev
      ? url.origin === "http://127.0.0.1:3000"
      : url.protocol === "app:" && url.hostname === "-";
  } catch {
    return false;
  }
}

function isTrustedSender(event: Pick<IpcMainInvokeEvent, "sender" | "senderFrame">): boolean {
  return !!mainWindow && event.sender === mainWindow.webContents &&
    event.senderFrame === event.sender.mainFrame && isTrustedURL(event.senderFrame.url);
}

function cancelRequests(senderId: number): void {
  for (const [id, request] of requests) {
    if (request.senderId === senderId) {
      requests.delete(id);
      request.controller.abort();
    }
  }
}

async function loadAgent() {
  const configurationFile = path.join(app.isPackaged ? app.getPath("userData") : app.getAppPath(), ".env");
  if (existsSync(configurationFile)) process.loadEnvFile(configurationFile);

  const missing = ["LM_STUDIO_MODEL", "JIRA_CLOUD_ID", "JIRA_EMAIL", "JIRA_API_TOKEN"]
    .filter((key) => !process.env[key]?.trim());
  if (missing.length) {
    throw new Error(`Complete ${missing.join(", ")} in the ${configurationFile} file and restart the application.`);
  }

  const agentURL = pathToFileURL(path.join(app.getAppPath(), "agent/agent.mjs")).href;
  return await import(agentURL) as {
    runAgent(prompt: string, options: AgentRunOptions): Promise<string>;
  };
}

ipcMain.handle("agent:start", (event, input: unknown) => {
  if (!isTrustedSender(event)) throw new Error("Invalid request sender.");
  const request = input as Partial<AgentRequest> | null;
  if (
    !request ||
    typeof request.requestId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(request.requestId) ||
    typeof request.chatId !== "string" ||
    !request.chatId.trim() ||
    request.chatId.length > 128 ||
    typeof request.prompt !== "string" ||
    !request.prompt.trim() ||
    request.prompt.length > 100_000
  ) {
    throw new Error("Invalid agent request.");
  }
  if (requests.has(request.requestId)) throw new Error("This request is already being processed.");

  const requestId = request.requestId;
  const prompt = request.prompt.trim();
  const controller = new AbortController();
  requests.set(requestId, { senderId: event.sender.id, controller });

  const send = (message: AgentEvent) => {
    if (requests.get(requestId)?.controller === controller &&
        !event.sender.isDestroyed() && isTrustedURL(event.sender.getURL())) {
      event.sender.send("agent:event", message);
    }
  };

  // Acknowledge immediately; subsequent fragments travel over agent:event.
  void (async () => {
    try {
      const { runAgent } = await loadAgent();
      controller.signal.throwIfAborted();
      await runAgent(prompt, {
        chatId: request.chatId,
        signal: controller.signal,
        onText: (text) => send({ requestId, type: "text", text }),
        onFile: (file) => {
          controller.signal.throwIfAborted();
          generatedFiles.set(file.id, { ...file, senderId: event.sender.id });
          send({ requestId, type: "file", file: { id: file.id, name: file.name} });
        },
        onMetrics: (metrics) => {
          send({ requestId, type: "metrics", metrics})
        }
      });
      send({ requestId, type: "done" });
    } catch (error) {
      if (!controller.signal.aborted) {
        send({ requestId, type: "error", message: error instanceof Error ? error.message : "Error occurred while running the agent." });
      }
    } finally {
      if (requests.get(requestId)?.controller === controller) requests.delete(requestId);
    }
  })();
});

ipcMain.handle(
  "agent:save-file",
  async (event, fileId: unknown): Promise<SaveFileResult> => {
    if (!isTrustedSender(event) || !mainWindow) {
      throw new Error("Wrong sender or main window is not available.");
    }

    if (typeof fileId !== "string") {
      throw new Error("Wrong file id type.");
    }

    const file = generatedFiles.get(fileId);

    if (!file || file.senderId !== event.sender.id) {
      throw new Error("File isn't accessible, try to generate a new one.");
    }

    const { canceled, filePath } = await dialog.showSaveDialog(
      mainWindow,
      {
        title: "Save Excel Spreadsheet",
        defaultPath: path.join(app.getPath("downloads"), file.name),
        filters: [
          {
            name: "Excel Workbook",
            extensions: ["xlsx"],
          },
        ],
      },
    );

    if (canceled || !filePath) {
      return { canceled: true };
    }

    await writeFile(filePath, file.buffer);

    return { canceled: false };
  },
);

ipcMain.on("agent:cancel", (event, requestId: unknown) => {
  if (!isTrustedSender(event) || typeof requestId !== "string") return;
  const request = requests.get(requestId);
  if (request?.senderId === event.sender.id) {
    requests.delete(requestId);
    request.controller.abort();
  }
});

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "",
    webPreferences: {
      preload: path.join(app.getAppPath(), "dist-electron/preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.on("page-title-updated", (event) => {
    event.preventDefault();
  });

  const senderId = mainWindow.webContents.id;
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedURL(url)) event.preventDefault();
  });
  mainWindow.webContents.on("did-start-navigation", (_event, _url, _inPlace, isMainFrame) => {
    if (isMainFrame) cancelRequests(senderId);
  });
  mainWindow.webContents.on("render-process-gone", () => cancelRequests(senderId));

  mainWindow.on("closed", () => {
    cancelRequests(senderId);
    
    for (const [fileId, file] of generatedFiles) {
      if (file.senderId === senderId) {
        generatedFiles.delete(fileId);
      }
    }
    mainWindow = null;
  });

  if (isDev) {
    await mainWindow.loadURL("http://127.0.0.1:3000");
    mainWindow.webContents.openDevTools();
  } else if (loadStaticPage) {
    await loadStaticPage(mainWindow);
  }
}

function handleError(error: unknown): void {
  console.error("Nie udało się otworzyć aplikacji:", error);
  app.quit();
}

app.whenReady()
  .then(async () => {
    await createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createWindow().catch(handleError);
      }
    });
  })
  .catch(handleError);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
