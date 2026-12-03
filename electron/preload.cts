import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { AgentEvent, ElectronAgent } from "../lib/types/electron-agent.js";

const agent: ElectronAgent = {
  start: (request) => ipcRenderer.invoke("agent:start", request),
  subscribe(requestId, listener) {
    const receive = (_event: IpcRendererEvent, message: AgentEvent) => {
      if (message.requestId === requestId) listener(message);
    };
    ipcRenderer.on("agent:event", receive);
    return () => ipcRenderer.removeListener("agent:event", receive);
  },
  saveFile: (fileId) => ipcRenderer.invoke("agent:save-file", fileId),
  cancel: (requestId) => ipcRenderer.send("agent:cancel", requestId),
};

contextBridge.exposeInMainWorld("electronAgent", agent);
