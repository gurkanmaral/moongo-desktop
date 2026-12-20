// The only bridge the panel page gets: list printers and print a receipt. No Node or file access.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moongoDesktop', {
  version: ipcRenderer.sendSync('moongo:version'),
  getPrinters: () => ipcRenderer.invoke('moongo:get-printers'),
  printHtml: (html, options) => ipcRenderer.invoke('moongo:print-html', String(html), {
    printerName: options && typeof options.printerName === 'string' ? options.printerName : undefined,
    widthMm: options && Number(options.widthMm) === 58 ? 58 : 80,
  }),
});
