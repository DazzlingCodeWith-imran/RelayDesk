const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('relayDeskAgent', {
  getConfig: () => ipcRenderer.invoke('agent:get-config'),
  getSources: () => ipcRenderer.invoke('agent:get-sources'),
  setActiveDisplay: (bounds) => ipcRenderer.invoke('agent:set-active-display', bounds),
  setControlConsent: (granted) => ipcRenderer.invoke('agent:set-control-consent', granted),
  executeInput: (evt) => ipcRenderer.send('agent:execute-input', evt),
  onEmergencyRevoke: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('agent:emergency-revoke', handler);
    return () => ipcRenderer.removeListener('agent:emergency-revoke', handler);
  },
});
