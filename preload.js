const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getTasks: () => ipcRenderer.invoke('get-tasks'),
  saveTasks: (tasks) => ipcRenderer.invoke('save-tasks', tasks),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  minimize: () => ipcRenderer.send('window-minimize'),
  close: () => ipcRenderer.send('window-close'),
  showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),
  onWindowShow: (callback) => ipcRenderer.on('window-show', () => callback()),
  onSettingsChanged: (callback) => ipcRenderer.on('settings-changed', (_, settings) => callback(settings)),
  onFocusInput: (callback) => ipcRenderer.on('focus-input', () => callback()),
  onDisplayTask: (callback) => ipcRenderer.on('display-task', (_, task) => callback(task)),
  closeOverlay: () => ipcRenderer.send('close-overlay'),
  triggerOverlay: (task) => ipcRenderer.send('trigger-overlay', task),
  setActiveTasks: (tasks) => ipcRenderer.send('set-active-tasks', tasks),
  onActiveTaskUpdated: (callback) => ipcRenderer.on('active-task-updated', (_, tasks) => callback(tasks)),
  toggleHud: (visible) => ipcRenderer.send('toggle-hud', visible),
  getActiveTasks: () => ipcRenderer.invoke('get-active-tasks'),
  addNewTask: (taskInfo) => ipcRenderer.send('add-new-task', taskInfo),
  runSystemCmd: (cmdString) => ipcRenderer.send('run-system-cmd', cmdString),
  getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
  onTaskAdded: (callback) => ipcRenderer.on('task-added', (_, taskInfo) => callback(taskInfo)),
  setHudIgnoreMouse: (ignore) => ipcRenderer.send('set-hud-ignore-mouse', ignore),
  onHudInteractiveChanged: (callback) => ipcRenderer.on('hud-interactive-changed', (_, interactive) => callback(interactive)),
  hudCompleteActiveTask: (taskId) => ipcRenderer.send('hud-complete-active-task', taskId),
  onCompleteActiveTask: (callback) => ipcRenderer.on('complete-active-task', (_, taskId) => callback(taskId))
});
