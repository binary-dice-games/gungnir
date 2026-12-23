// MIT License © 2026 Binary Dice Games
/** @file The one preload of every window: messages to and from the main process, nothing else. */
import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge } from '../shared/bridge';

const bridge: Bridge<unknown, unknown> = {
  send: (message) => ipcRenderer.send('message', message),
  on: (listener) => void ipcRenderer.on('message', (_event, message) => listener(message)),
};
contextBridge.exposeInMainWorld('gungnir', bridge);
