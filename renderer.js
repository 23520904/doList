// State variables
let tasks = [];
let settings = { autoStart: false };
let currentFilter = 'all';
let activeTaskIds = [];
let editingTaskId = null;

// DOM Elements
const taskList = document.getElementById('task-list');
const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const inputDesc = document.getElementById('input-desc');
const inputResource = document.getElementById('input-resource');
const selectRepeat = document.getElementById('select-repeat');
const selectPriority = document.getElementById('select-priority');
const dateInputContainer = document.getElementById('date-input-container');
const repeatTimeContainer = document.getElementById('repeat-time-container');

// Dual date-time inputs
const inputStartTime = document.getElementById('input-start-time');
const inputDeadline = document.getElementById('input-deadline');
const inputRepeatTime = document.getElementById('input-repeat-time');
const inputRepeatDeadline = document.getElementById('input-repeat-deadline');

const btnCancelEdit = document.getElementById('btn-cancel-edit');
const btnAddIcon = document.getElementById('add-btn-icon');

const statsProgressText = document.getElementById('stats-progress-text');
const statsProgressFill = document.getElementById('stats-progress-fill');
const noTasksState = document.getElementById('no-tasks-state');
const currentDateText = document.getElementById('current-date');
const welcomeTitle = document.getElementById('welcome-title');

// Window Controls
const btnMinimize = document.getElementById('btn-minimize');
const btnClose = document.getElementById('btn-close');
const btnSettingsToggle = document.getElementById('btn-settings-toggle');
const btnSettingsClose = document.getElementById('btn-settings-close');
const settingsModal = document.getElementById('settings-modal');
const settingsOverlay = document.getElementById('settings-overlay');
const toggleAutoStart = document.getElementById('toggle-auto-start');

// Filter Chips
const filterChips = {
  all: document.getElementById('filter-all'),
  active: document.getElementById('filter-active'),
  completed: document.getElementById('filter-completed'),
  high: document.getElementById('filter-high'),
  due: document.getElementById('filter-due')
};

// Initialize Application
async function init() {
  // Load tasks and settings
  tasks = await window.api.getTasks() || [];
  settings = await window.api.getSettings() || { autoStart: false };
  activeTaskIds = settings.activeTaskIds || [];

  // Render current date
  updateDateDisplay();

  // Greeting
  updateGreeting();

  // Settings initial state
  toggleAutoStart.checked = settings.autoStart;
  
  const toggleHud = document.getElementById('toggle-hud');
  toggleHud.checked = settings.hudEnabled !== false;

  const toggleVoiceAlerts = document.getElementById('toggle-voice-alerts');
  toggleVoiceAlerts.checked = settings.voiceAlertsEnabled !== false;
  
  // Sync HUD state on startup
  window.api.toggleHud(settings.hudEnabled !== false);
  updateActiveTaskState();
  initParticles();

  // Render list
  renderTasks();

  // Add event listeners
  setupEventListeners();

  // Start cron & deadline monitor loop (every 5 seconds for fast response)
  setInterval(monitorSchedules, 5000);
}

// Display date
function updateDateDisplay() {
  const options = { weekday: 'long', month: 'long', day: 'numeric' };
  const today = new Date();
  currentDateText.textContent = today.toLocaleDateString('en-US', options).toUpperCase();
}

// Display greeting
function updateGreeting() {
  const hr = new Date().getHours();
  let greet = 'TECHNICAL OPERATIONS';
  if (hr < 12) {
    greet = 'SYSTEMS BOOT / MORNING';
  } else if (hr < 17) {
    greet = 'TECHNICAL WORKLOAD / MIDDAY';
  } else {
    greet = 'MAINTENANCE CYCLE / EVENING';
  }
  welcomeTitle.textContent = greet;
}

// Setup Event Listeners
function setupEventListeners() {
  // Window buttons
  btnMinimize.addEventListener('click', () => window.api.minimize());
  btnClose.addEventListener('click', () => window.api.close());

  // Settings panels
  btnSettingsToggle.addEventListener('click', openSettings);
  btnSettingsClose.addEventListener('click', closeSettings);
  settingsOverlay.addEventListener('click', closeSettings);

  // Auto-start setting toggle
  toggleAutoStart.addEventListener('change', async (e) => {
    settings.autoStart = e.target.checked;
    await window.api.saveSettings(settings);
  });

  // HUD Visibility toggle
  const toggleHud = document.getElementById('toggle-hud');
  toggleHud.addEventListener('change', async (e) => {
    settings.hudEnabled = e.target.checked;
    await window.api.saveSettings(settings);
    window.api.toggleHud(settings.hudEnabled);
  });

  // Voice Alerts toggle
  const toggleVoiceAlerts = document.getElementById('toggle-voice-alerts');
  toggleVoiceAlerts.addEventListener('change', async (e) => {
    settings.voiceAlertsEnabled = e.target.checked;
    await window.api.saveSettings(settings);
  });

  // Handle setting updates from Tray
  window.api.onSettingsChanged((updatedSettings) => {
    settings = updatedSettings;
    toggleAutoStart.checked = settings.autoStart;
    toggleHud.checked = settings.hudEnabled !== false;
    toggleVoiceAlerts.checked = settings.voiceAlertsEnabled !== false;
  });

  // Tray Add Task focus
  window.api.onFocusInput(() => {
    taskInput.focus();
  });

  // Handle complete active task from HUD
  window.api.onCompleteActiveTask(async (taskId) => {
    if (activeTaskIds.includes(taskId)) {
      const task = tasks.find(t => t.id === taskId);
      if (task) {
        task.completed = true;
        await saveTasksData();
        
        activeTaskIds = activeTaskIds.filter(id => id !== taskId);
        settings.activeTaskIds = activeTaskIds;
        await window.api.saveSettings(settings);
        updateActiveTaskState();
        
        // Burst from the top-right corner where HUD sits!
        triggerCompletionParticles(window.innerWidth - 100, 60);
        playMechanicalTickChime();
        
        renderTasks();
      }
    }
  });

  // Repeat Selector Toggle
  selectRepeat.addEventListener('change', (e) => {
    if (e.target.value === 'none') {
      dateInputContainer.style.display = 'flex';
      repeatTimeContainer.style.display = 'none';
      inputStartTime.required = false;
      inputDeadline.required = false;
      inputRepeatTime.required = false;
      inputRepeatDeadline.required = false;
    } else {
      dateInputContainer.style.display = 'none';
      repeatTimeContainer.style.display = 'flex';
      inputStartTime.required = false;
      inputDeadline.required = false;
      inputRepeatTime.required = true;
      inputRepeatDeadline.required = false;
      
      // Default to current time if empty
      if (!inputRepeatTime.value) {
        const now = new Date();
        const hrs = String(now.getHours()).padStart(2, '0');
        const mins = String(now.getMinutes()).padStart(2, '0');
        inputRepeatTime.value = `${hrs}:${mins}`;
      }
    }
  });

  // Cancel edit button listener
  btnCancelEdit.addEventListener('click', () => {
    resetForm();
  });

  // Form submit
  taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = taskInput.value.trim();
    if (!title) return;

    const description = inputDesc.value.trim();
    const resourceLink = inputResource.value.trim();
    const priority = selectPriority.value;
    const repeatValue = selectRepeat.value;

    let startTime = null;
    let deadline = null;
    let cronSchedule = null;
    let recurrenceType = repeatValue;
    let recurrenceTime = null;
    let recurrenceDeadline = null;

    if (repeatValue === 'none') {
      if (inputStartTime.value) {
        const d = new Date(inputStartTime.value);
        if (!isNaN(d.getTime())) startTime = d.toISOString();
      }
      if (inputDeadline.value) {
        const d = new Date(inputDeadline.value);
        if (!isNaN(d.getTime())) deadline = d.toISOString();
      }
      
      // Defaults if blank
      if (!startTime) {
        startTime = new Date().toISOString();
      }
      if (!deadline) {
        deadline = new Date(new Date(startTime).getTime() + 2 * 60 * 60 * 1000).toISOString();
      }
    } else {
      recurrenceTime = inputRepeatTime.value || '12:00';
      recurrenceDeadline = inputRepeatDeadline.value || '';
      
      const [hrs, mins] = recurrenceTime.split(':').map(Number);
      const now = new Date();
      
      if (repeatValue === 'daily') {
        cronSchedule = `${mins} ${hrs} * * *`;
      } else if (repeatValue === 'weekdays') {
        cronSchedule = `${mins} ${hrs} * * 1-5`;
      } else if (repeatValue === 'weekly') {
        cronSchedule = `${mins} ${hrs} * * ${now.getDay()}`;
      } else if (repeatValue === 'monthly') {
        cronSchedule = `${mins} ${hrs} ${now.getDate()} * *`;
      }
    }

    if (editingTaskId) {
      const task = tasks.find(t => t.id === editingTaskId);
      if (task) {
        // Reset notified if startTime has changed, so it triggers alerts again
        if (task.startTime !== startTime) {
          task.notified = false;
        }

        task.title = title;
        task.description = description || null;
        task.resourceLink = resourceLink || null;
        task.priority = priority;
        task.startTime = startTime;
        task.deadline = deadline;
        task.cronSchedule = cronSchedule;
        task.recurrenceType = recurrenceType;
        task.recurrenceTime = recurrenceTime;
        task.recurrenceDeadline = recurrenceDeadline || null;
        
        await saveTasksData();
        await updateActiveTaskState();
      }
      resetForm();
    } else {
      const newTask = {
        id: Date.now().toString(),
        title,
        description: description || null,
        resourceLink: resourceLink || null,
        priority,
        startTime,
        deadline,
        cronSchedule,
        recurrenceType,
        recurrenceTime,
        recurrenceDeadline: recurrenceDeadline || null,
        completed: false,
        notified: false,
        lastTriggered: null,
        createdAt: new Date().toISOString()
      };
      tasks.push(newTask);
      await saveTasksData();
      
      // Auto-focus input
      taskInput.value = '';
      inputDesc.value = '';
      inputResource.value = '';
      inputStartTime.value = '';
      inputDeadline.value = '';
      inputRepeatTime.value = '';
      inputRepeatDeadline.value = '';
      selectPriority.value = 'medium';
      selectRepeat.value = 'none';
      dateInputContainer.style.display = 'flex';
      repeatTimeContainer.style.display = 'none';
    }

    renderTasks();
  });

  // Filter Chips
  Object.keys(filterChips).forEach(filter => {
    filterChips[filter].addEventListener('click', () => {
      Object.values(filterChips).forEach(chip => chip.classList.remove('active'));
      filterChips[filter].classList.add('active');
      
      currentFilter = filter;
      renderTasks();
    });
  });

  // Focus input when window is restored
  window.api.onWindowShow(() => {
    taskInput.focus();
    updateDateDisplay();
    updateGreeting();
    renderTasks();
  });

  // Handle task added from global launcher
  window.api.onTaskAdded(async (taskInfo) => {
    const isObject = taskInfo && typeof taskInfo === 'object';
    const title = isObject ? taskInfo.title : taskInfo;
    const defaultStart = new Date().toISOString();
    const defaultDeadline = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    
    const startTime = isObject ? (taskInfo.startTime || defaultStart) : defaultStart;
    const deadline = isObject ? (taskInfo.deadline || taskInfo.dueDate || defaultDeadline) : defaultDeadline;
    const priority = isObject ? (taskInfo.priority || 'medium') : 'medium';
    const recurrenceType = isObject ? (taskInfo.recurrenceType || 'none') : 'none';
    const recurrenceTime = isObject ? taskInfo.recurrenceTime : null;
    const cronSchedule = isObject ? taskInfo.cronSchedule : null;

    const newTask = {
      id: Date.now().toString(),
      title: title,
      description: null,
      resourceLink: null,
      priority: priority,
      startTime: safeGetISOString(startTime, defaultStart),
      deadline: safeGetISOString(deadline, defaultDeadline),
      cronSchedule: cronSchedule,
      recurrenceType: recurrenceType,
      recurrenceTime: recurrenceTime,
      completed: false,
      notified: false,
      lastTriggered: null,
      createdAt: new Date().toISOString()
    };
    tasks.push(newTask);
    await saveTasksData();
    renderTasks();
  });
}

// Modal Toggle
function openSettings() {
  settingsModal.classList.add('active');
  settingsModal.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  settingsModal.classList.remove('active');
  settingsModal.setAttribute('aria-hidden', 'true');
}

// Save Tasks helper
async function saveTasksData() {
  await window.api.saveTasks(tasks);
}

// Render Tasks
function renderTasks() {
  taskList.innerHTML = '';
  
  let filteredTasks = tasks;
  const now = new Date();

  if (currentFilter === 'active') {
    filteredTasks = tasks.filter(t => !t.completed);
  } else if (currentFilter === 'completed') {
    filteredTasks = tasks.filter(t => t.completed);
  } else if (currentFilter === 'high') {
    filteredTasks = tasks.filter(t => t.priority === 'high');
  } else if (currentFilter === 'due') {
    filteredTasks = tasks.filter(t => {
      if (t.completed) return false;
      const deadlineVal = t.deadline || t.dueDate;
      if (deadlineVal) {
        const due = new Date(deadlineVal);
        return !isNaN(due.getTime()) && due.toDateString() === now.toDateString();
      }
      return false;
    });
  }

  // Sort: active first, then high priority, then new
  const priorityWeight = { high: 3, medium: 2, low: 1 };
  filteredTasks.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    const pA = priorityWeight[a.priority] || 0;
    const pB = priorityWeight[b.priority] || 0;
    if (pA !== pB) return pB - pA;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  if (filteredTasks.length === 0) {
    noTasksState.style.display = 'flex';
    taskList.style.display = 'none';
  } else {
    noTasksState.style.display = 'none';
    taskList.style.display = 'flex';
  }

  filteredTasks.forEach(task => {
    const li = document.createElement('li');
    li.className = `task-item priority-${task.priority} ${task.completed ? 'completed' : ''}`;
    
    // Formatting Due information
    let isOverdue = false;
    let isDueToday = false;
    let formattedDueText = '';
    let dueClass = '';

    const deadlineVal = task.deadline || task.dueDate;
    if (deadlineVal) {
      const due = new Date(deadlineVal);
      isOverdue = due < now && !task.completed;
      isDueToday = due.toDateString() === now.toDateString();
      
      const dateOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
      formattedDueText = due.toLocaleDateString('en-US', dateOptions);
      dueClass = isOverdue ? 'overdue' : (isDueToday ? 'due-today' : '');
    } else if (task.recurrenceType && task.recurrenceType !== 'none') {
      const typeLabel = task.recurrenceType.toUpperCase();
      formattedDueText = `${typeLabel} AT ${task.recurrenceTime}`;
      dueClass = 'cron-schedule';
    } else if (task.cronSchedule) {
      formattedDueText = `Cron: ${task.cronSchedule}`;
      dueClass = 'cron-schedule';
    }

    let formattedStartText = '';
    if (task.startTime) {
      const start = new Date(task.startTime);
      const dateOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
      formattedStartText = start.toLocaleDateString('en-US', dateOptions);
    }

    const isCurrentlyActive = activeTaskIds.includes(task.id);

    li.innerHTML = `
      <label class="checkbox-container" aria-label="Mark Job Finished">
        <input type="checkbox" class="checkbox-input" ${task.completed ? 'checked' : ''}>
        <div class="custom-checkbox">
          <svg viewBox="0 0 24 24">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
      </label>
      
      <div class="task-info">
        <span class="task-title" title="Double click to edit">${escapeHTML(task.title)}</span>
        ${task.description ? `<p class="task-description">${escapeHTML(task.description)}</p>` : ''}
        
        <div class="task-meta">
          <span class="task-badge badge-${task.priority}">${task.priority}</span>
          ${formattedStartText ? `
            <span class="task-due" style="color: var(--primary-dark); border-color: var(--primary); background: rgba(118, 185, 0, 0.03);">
              START: ${formattedStartText}
            </span>
          ` : ''}
          ${formattedDueText ? `
            <span class="task-due ${dueClass}">
              <svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="square" stroke-linejoin="miter" style="display:inline; margin-right:3px; vertical-align:middle;">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              ${isOverdue ? 'OVERDUE: ' : ''}${formattedDueText}
            </span>
          ` : ''}
          ${task.resourceLink ? `
            <a href="${escapeHTML(sanitizeUrl(task.resourceLink))}" target="_blank" class="task-resource-badge" aria-label="Open Resource">
              <svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="square" stroke-linejoin="miter" style="display:inline; margin-right:3px; vertical-align:middle;">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
              Resource
            </a>
          ` : ''}
        </div>
      </div>
      
      <div class="task-actions">
        <button class="action-btn activate-btn ${isCurrentlyActive ? 'active' : ''}" aria-label="Activate Task">
          ${isCurrentlyActive ? `
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          ` : `
            <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="5 3 19 12 5 21 5 3"></polygon>
            </svg>
          `}
        </button>
        <button class="action-btn edit-btn" aria-label="Edit Task Configuration">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="action-btn delete-btn" aria-label="Delete Task Configuration">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    `;

    // Activate Button Toggle (Multi-task concurrent)
    const activateBtn = li.querySelector('.activate-btn');
    activateBtn.addEventListener('click', async () => {
      if (activeTaskIds.includes(task.id)) {
        activeTaskIds = activeTaskIds.filter(id => id !== task.id);
      } else {
        activeTaskIds.push(task.id);
      }
      settings.activeTaskIds = activeTaskIds;
      await window.api.saveSettings(settings);
      updateActiveTaskState();
      renderTasks();
    });

    // Completion Toggle
    const checkbox = li.querySelector('.checkbox-input');
    checkbox.addEventListener('change', async () => {
      task.completed = checkbox.checked;
      await saveTasksData();
      
      if (task.completed) {
        li.classList.add('completed');
        
        // Trigger completion particle effect and chime
        const rect = checkbox.getBoundingClientRect();
        triggerCompletionParticles(rect.left + rect.width / 2, rect.top + rect.height / 2);
        playMechanicalTickChime();

        if (task.priority === 'high') {
          window.api.showNotification('Job Completed!', `Successfully executed high priority workload: "${task.title}"`);
        }
        // Deactivate from HUD if completed
        if (activeTaskIds.includes(task.id)) {
          activeTaskIds = activeTaskIds.filter(id => id !== task.id);
          settings.activeTaskIds = activeTaskIds;
          await window.api.saveSettings(settings);
          updateActiveTaskState();
        }
      } else {
        li.classList.remove('completed');
      }

      setTimeout(renderTasks, 250);
    });

    // Edit Button Click (Form Edit Mode)
    const editBtn = li.querySelector('.edit-btn');
    editBtn.addEventListener('click', () => {
      editingTaskId = task.id;
      
      taskInput.value = task.title;
      inputDesc.value = task.description || '';
      inputResource.value = task.resourceLink || '';
      selectPriority.value = task.priority;
      selectRepeat.value = task.recurrenceType || 'none';
      
      const toLocalISO = (isoStr) => {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (isNaN(d.getTime())) return '';
        const offset = d.getTimezoneOffset() * 60000;
        const local = new Date(d.getTime() - offset);
        return local.toISOString().slice(0, 16);
      };
      
      if (task.recurrenceType && task.recurrenceType !== 'none') {
        dateInputContainer.style.display = 'none';
        repeatTimeContainer.style.display = 'flex';
        inputRepeatTime.value = task.recurrenceTime || '';
        inputRepeatDeadline.value = task.recurrenceDeadline || '';
      } else {
        dateInputContainer.style.display = 'flex';
        repeatTimeContainer.style.display = 'none';
        inputStartTime.value = toLocalISO(task.startTime);
        inputDeadline.value = toLocalISO(task.deadline || task.dueDate);
      }
      
      btnCancelEdit.style.display = 'flex';
      taskForm.classList.add('editing');
      const inputSec = taskForm.closest('.input-section');
      if (inputSec) inputSec.classList.add('editing');
      
      // Update form headers and labels
      const btnSubmitText = document.getElementById('btn-submit-text');
      if (btnSubmitText) btnSubmitText.textContent = 'SAVE CHANGES';
      const formTitle = document.getElementById('form-panel-title');
      if (formTitle) formTitle.textContent = 'EDIT TASK CONFIGURATION';
      
      // Save Icon
      btnAddIcon.innerHTML = `
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
        <polyline points="17 21 17 13 7 13 7 21"></polyline>
        <polyline points="7 3 7 8 15 8"></polyline>
      `;
      
      taskInput.focus();
    });

    // Double-click edit title (Legacy helper, keeping for convenience)
    const titleSpan = li.querySelector('.task-title');
    titleSpan.addEventListener('dblclick', () => {
      const currentTitle = task.title;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'edit-task-input';
      input.value = currentTitle;
      
      titleSpan.replaceWith(input);
      input.focus();

      const saveEdit = async () => {
        const newTitle = input.value.trim();
        if (newTitle && newTitle !== currentTitle) {
          task.title = newTitle;
          await saveTasksData();
          if (activeTaskIds.includes(task.id)) {
            updateActiveTaskState();
          }
        }
        renderTasks();
      };

      input.addEventListener('blur', saveEdit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveEdit();
        if (e.key === 'Escape') renderTasks();
      });
    });

    // Delete
    const deleteBtn = li.querySelector('.delete-btn');
    deleteBtn.addEventListener('click', async () => {
      tasks = tasks.filter(t => t.id !== task.id);
      await saveTasksData();
      
      // Deactivate from HUD if deleted
      if (activeTaskIds.includes(task.id)) {
        activeTaskIds = activeTaskIds.filter(id => id !== task.id);
        settings.activeTaskIds = activeTaskIds;
        await window.api.saveSettings(settings);
        updateActiveTaskState();
      }

      li.style.transform = 'translateX(20px)';
      li.style.opacity = '0';
      setTimeout(renderTasks, 150);
    });

    taskList.appendChild(li);
  });

  updateStats();
}

// Update stats
function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  
  if (total === 0) {
    statsProgressText.textContent = 'NO CONFIGURATIONS LOADED';
    statsProgressFill.style.width = '0%';
  } else {
    statsProgressText.textContent = `${completed} OF ${total} JOB${total > 1 ? 'S' : ''} COMPLETE`;
    const pct = Math.round((completed / total) * 100);
    statsProgressFill.style.width = `${pct}%`;
  }
}

// 5-Field Cron parser and matcher
function matchesCron(cronExpr, date) {
  try {
    const parts = cronExpr.trim().split(/\s+/);
    if (parts.length !== 5) return false;
    
    const [min, hour, dom, month, dow] = parts;
    const dMin = date.getMinutes();
    const dHour = date.getHours();
    const dDom = date.getDate();
    const dMonth = date.getMonth() + 1; // Months are 1-12
    const dDow = date.getDay(); // Sunday is 0, Monday is 1, etc.
    
    const matchField = (field, val) => {
      if (field === '*') return true;
      if (field.includes(',')) {
        return field.split(',').some(p => matchField(p, val));
      }
      if (field.includes('/')) {
        const [range, step] = field.split('/');
        const stepVal = parseInt(step, 10);
        if (range === '*') {
          return val % stepVal === 0;
        }
        const startVal = parseInt(range, 10);
        return (val >= startVal) && ((val - startVal) % stepVal === 0);
      }
      if (field.includes('-')) {
        const [start, end] = field.split('-');
        return val >= parseInt(start, 10) && val <= parseInt(end, 10);
      }
      return parseInt(field, 10) === val;
    };
    
    return matchField(min, dMin) &&
           matchField(hour, dHour) &&
           matchField(dom, dDom) &&
           matchField(month, dMonth) &&
           matchField(dow, dDow);
  } catch (err) {
    console.error('Error executing cron match:', err);
    return false;
  }
}

// Cron & Due date scheduler checker
async function monitorSchedules() {
  const now = new Date();
  let updated = false;

  for (const task of tasks) {
    if (task.completed) continue;

    // 1. Cron recurring task trigger check
    if (task.cronSchedule) {
      if (matchesCron(task.cronSchedule, now)) {
        const currentMinuteString = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()} ${now.getHours()}:${now.getMinutes()}`;
        
        // Prevent double triggers within the same minute
        if (task.lastTriggered !== currentMinuteString) {
          task.lastTriggered = currentMinuteString;
          updated = true;
          
          // Trigger overlay window
          window.api.triggerOverlay(task);
          // System toast notification
          window.api.showNotification('Cron Job Triggered ⏰', task.title);
        }
      }
    }
    // 2. Standard start time check
    else if (task.startTime && !task.notified) {
      const start = new Date(task.startTime);
      if (!isNaN(start.getTime()) && start <= now) {
        task.notified = true;
        updated = true;

        // Trigger overlay window
        window.api.triggerOverlay(task);
        // System toast
        window.api.showNotification('Task Started ⏰', task.title);
      }
    }
    // Fallback: Check older dueDate just in case
    else if (task.dueDate && !task.notified) {
      const due = new Date(task.dueDate);
      if (!isNaN(due.getTime()) && due <= now) {
        task.notified = true;
        updated = true;

        // Trigger overlay window
        window.api.triggerOverlay(task);
        // System toast
        window.api.showNotification('Task Due ⏰', task.title);
      }
    }
  }

  if (updated) {
    await saveTasksData();
    renderTasks();
  }
}

// Helper: sanitize links (make sure it has http protocol if it is a website URL)
function sanitizeUrl(str) {
  if (!str) return '';
  if (/^[a-zA-Z]:\\/i.test(str) || /^\//.test(str)) {
    // Looks like local absolute file path
    return `file:///${str.replace(/\\/g, '/')}`;
  }
  if (!/^https?:\/\//i.test(str)) {
    return 'http://' + str;
  }
  return str;
}

// Utility: escape HTML
function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}

function safeGetISOString(dateVal, fallbackVal = null) {
  if (!dateVal) return fallbackVal;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return fallbackVal;
  return d.toISOString();
}

function resetForm() {
  editingTaskId = null;
  taskInput.value = '';
  inputDesc.value = '';
  inputResource.value = '';
  inputStartTime.value = '';
  inputDeadline.value = '';
  inputRepeatTime.value = '';
  inputRepeatDeadline.value = '';
  selectPriority.value = 'medium';
  selectRepeat.value = 'none';
  
  dateInputContainer.style.display = 'flex';
  repeatTimeContainer.style.display = 'none';
  
  btnCancelEdit.style.display = 'none';
  taskForm.classList.remove('editing');
  const inputSec = taskForm.closest('.input-section');
  if (inputSec) inputSec.classList.remove('editing');
  
  const btnSubmitText = document.getElementById('btn-submit-text');
  if (btnSubmitText) btnSubmitText.textContent = 'CREATE TASK';
  const formTitle = document.getElementById('form-panel-title');
  if (formTitle) formTitle.textContent = 'CREATE TASK WORKLOAD';
  
  btnAddIcon.innerHTML = `
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  `;
}

// Sync active task state to main HUD process
async function updateActiveTaskState() {
  const activeTasksList = [];
  activeTaskIds.forEach(id => {
    const activeTask = tasks.find(t => t.id === id && !t.completed);
    if (activeTask) {
      const deadline = getTaskDeadline(activeTask);
      activeTasksList.push({
        ...activeTask,
        deadline: deadline.toISOString()
      });
    }
  });
  
  settings.activeTaskIds = activeTaskIds;
  await window.api.saveSettings(settings);
  window.api.setActiveTasks(activeTasksList);
}

// Calculate the next deadline for any task
function getTaskDeadline(task) {
  if (task.deadline) {
    const d = new Date(task.deadline);
    if (!isNaN(d.getTime())) return d;
  }
  if (task.dueDate) {
    const d = new Date(task.dueDate);
    if (!isNaN(d.getTime())) return d;
  }
  
  // Calculate next recurrence occurrence
  if (task.recurrenceType && task.recurrenceType !== 'none') {
    const [hrs, mins] = task.recurrenceTime.split(':').map(Number);
    const now = new Date();
    const target = new Date();
    target.setHours(hrs, mins, 0, 0);
    
    let baseTime;
    if (task.recurrenceType === 'daily') {
      if (target <= now) target.setDate(target.getDate() + 1);
      baseTime = target;
    } else if (task.recurrenceType === 'weekdays') {
      if (target <= now) target.setDate(target.getDate() + 1);
      while (target.getDay() === 0 || target.getDay() === 6) {
        target.setDate(target.getDate() + 1);
      }
      baseTime = target;
    } else if (task.recurrenceType === 'weekly') {
      const createdDate = new Date(task.createdAt || now);
      target.setDate(now.getDate() + (createdDate.getDay() - now.getDay()));
      if (target <= now) target.setDate(target.getDate() + 7);
      baseTime = target;
    } else if (task.recurrenceType === 'monthly') {
      const createdDate = new Date(task.createdAt || now);
      target.setDate(createdDate.getDate());
      if (target <= now) target.setMonth(target.getMonth() + 1);
      baseTime = target;
    } else {
      baseTime = now;
    }

    // Now calculate the deadline for this recurrence
    if (task.recurrenceDeadline) {
      const [dHrs, dMins] = task.recurrenceDeadline.split(':').map(Number);
      const deadlineTarget = new Date(baseTime);
      deadlineTarget.setHours(dHrs, dMins, 0, 0);
      if (deadlineTarget <= baseTime) {
        deadlineTarget.setDate(deadlineTarget.setDate() + 1);
      }
      return deadlineTarget;
    } else {
      // Default: 2 hours after baseTime
      return new Date(baseTime.getTime() + 2 * 60 * 60 * 1000);
    }
  }
  
  // Fallback: 24h from creation
  const created = task.createdAt ? new Date(task.createdAt) : new Date();
  const createdTime = isNaN(created.getTime()) ? new Date() : created;
  return new Date(createdTime.getTime() + 24 * 60 * 60 * 1000);
}

// Launch
document.addEventListener('DOMContentLoaded', init);

// Canvas Particle Engine for Cyber Completion Effect
let particlesCanvas;
let pCtx;
let particles = [];

function resizeParticlesCanvas() {
  if (!particlesCanvas) return;
  particlesCanvas.width = window.innerWidth;
  particlesCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeParticlesCanvas);

function initParticles() {
  particlesCanvas = document.getElementById('particles-canvas');
  if (particlesCanvas) {
    pCtx = particlesCanvas.getContext('2d');
    resizeParticlesCanvas();
  }
}

class MatrixParticle {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.char = String.fromCharCode(33 + Math.floor(Math.random() * 93)); // Random printable ASCII character
    this.vx = (Math.random() - 0.5) * 6; // Random horizontal scatter
    this.vy = (Math.random() - 0.5) * 6 - 2.5; // Upward scatter
    this.alpha = 1.0;
    this.decay = 0.02 + Math.random() * 0.02;
    this.fontSize = 8 + Math.floor(Math.random() * 6);
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.12; // Gravity
    this.alpha -= this.decay;
  }

  draw() {
    if (!pCtx) return;
    pCtx.save();
    pCtx.globalAlpha = this.alpha;
    pCtx.fillStyle = '#76b900'; // NVIDIA Green
    pCtx.font = `${this.fontSize}px monospace`;
    pCtx.fillText(this.char, this.x, this.y);
    pCtx.restore();
  }
}

function triggerCompletionParticles(x, y) {
  for (let i = 0; i < 40; i++) {
    particles.push(new MatrixParticle(x, y));
  }
}

function playMechanicalTickChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    // Sound 1: High-pitched relay relay click
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(1400, ctx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(700, ctx.currentTime + 0.06);
    gain1.gain.setValueAtTime(0.08, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc1.start();
    osc1.stop(ctx.currentTime + 0.06);

    // Sound 2: Tech computer prompt beep (sine frequency rise)
    setTimeout(() => {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(660, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
      gain2.gain.setValueAtTime(0.04, ctx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc2.start();
      osc2.stop(ctx.currentTime + 0.12);
    }, 35);
  } catch (err) {
    console.error('Audio synthesizer play failed:', err);
  }
}

function animateParticles() {
  if (pCtx) {
    pCtx.clearRect(0, 0, particlesCanvas.width, particlesCanvas.height);
    particles = particles.filter(p => {
      p.update();
      if (p.alpha <= 0) return false;
      p.draw();
      return true;
    });
  }
  requestAnimationFrame(animateParticles);
}

// Start Particle Frame Loop
requestAnimationFrame(animateParticles);

