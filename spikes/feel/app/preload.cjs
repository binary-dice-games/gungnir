// MIT License © 2026 Binary Dice Games
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('host', {
  info: () => ipcRenderer.invoke('info'),
  cursor: () => ipcRenderer.invoke('cursor'),
  setDisplay: (id) => ipcRenderer.invoke('display', id),
  move: (x, y) => ipcRenderer.send('move', x, y),
  button: (index, down) => ipcRenderer.send('button', index, down),
  release: () => ipcRenderer.send('release'),
  answer: (answer) => ipcRenderer.send('answer', answer),
  sheet: () => ipcRenderer.send('sheet'),
  on: (name, f) => ipcRenderer.on(name, (_e, value) => f(value)),
});
