// Ponte mínima entre a página e o programa de computador (atualizações e chave de acesso).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("solidcadDesktop", {
  check: () => ipcRenderer.invoke("solidcad:check"),
  install: () => ipcRenderer.invoke("solidcad:install"),
  setToken: (text) => ipcRenderer.invoke("solidcad:setToken", String(text ?? "")),
  resetVersion: () => ipcRenderer.invoke("solidcad:resetVersion"),
});
