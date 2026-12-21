// The only bridge the panel page gets: list printers and print a receipt. No Node or file access.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moongoDesktop', {
  version: ipcRenderer.sendSync('moongo:version'),
  getPrinters: () => ipcRenderer.invoke('moongo:get-printers'),
  printHtml: (html, options) => ipcRenderer.invoke('moongo:print-html', String(html), {
    printerName: options && typeof options.printerName === 'string' ? options.printerName : undefined,
    // Any roll width typed in the panel, 40-120 mm; the main process checks it again.
    widthMm: options && Number.isFinite(Number(options.widthMm)) ? Number(options.widthMm) : 80,
  }),
});
