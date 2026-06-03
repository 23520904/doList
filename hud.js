const hudCard = document.getElementById('hud-card');
const cpuLbl = document.getElementById('cpu-lbl');
const ramLbl = document.getElementById('ram-lbl');
const tasksList = document.getElementById('hud-tasks-list');

// Canvas Oscilloscope variables
const canvas = document.getElementById('oscilloscope');
const ctx = canvas.getContext('2d');
const bufferSize = 40;
const cpuHistory = new Array(bufferSize).fill(0);
const ramHistory = new Array(bufferSize).fill(0);

let activeTasks = [];
let pausedTaskIds = [];
let globallyInteractive = false;

// Convert seconds into HH:MM:SS
function formatTime(totalSeconds) {
  if (totalSeconds <= 0) return '00:00:00';
  const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

// Render active tasks rows
function renderActiveTasks() {
  tasksList.innerHTML = '';

  if (activeTasks.length === 0) {
    const li = document.createElement('li');
    li.className = 'hud-task-row idle-row';
    li.innerHTML = `
      <span class="task-title">SYSTEM IDLE</span>
      <span class="hud-timer paused">00:00:00</span>
    `;
    tasksList.appendChild(li);
    return;
  }

  activeTasks.forEach(task => {
    const li = document.createElement('li');
    li.className = 'hud-task-row';
    li.setAttribute('data-task-id', task.id);

    const isPaused = pausedTaskIds.includes(task.id);

    li.innerHTML = `
      <span class="task-title" title="${task.title.toUpperCase()}">${task.title.toUpperCase()}</span>
      <div class="hud-row-right">
        <span class="hud-timer" id="timer-${task.id}">00:00:00</span>
        <div class="hud-controls">
          <button class="hud-btn btn-play-pause ${isPaused ? 'paused-btn' : 'active-btn'}" data-task-id="${task.id}">
            ${isPaused ? '▶' : '⏸'}
          </button>
          <button class="hud-btn btn-complete" data-task-id="${task.id}">✔</button>
        </div>
      </div>
    `;

    // Play/Pause button event
    const btnPlayPause = li.querySelector('.btn-play-pause');
    btnPlayPause.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btnPlayPause.getAttribute('data-task-id');
      if (pausedTaskIds.includes(id)) {
        pausedTaskIds = pausedTaskIds.filter(pid => pid !== id);
        btnPlayPause.textContent = '⏸';
        btnPlayPause.className = 'hud-btn btn-play-pause active-btn';
      } else {
        pausedTaskIds.push(id);
        btnPlayPause.textContent = '▶';
        btnPlayPause.className = 'hud-btn btn-play-pause paused-btn';
      }
      updateTimerDisplay(task);
    });

    // Complete button event
    const btnComplete = li.querySelector('.btn-complete');
    btnComplete.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btnComplete.getAttribute('data-task-id');
      window.api.hudCompleteActiveTask(id);
    });

    tasksList.appendChild(li);
    updateTimerDisplay(task);
  });
}

// Update a single task's timer element
function updateTimerDisplay(task) {
  const timerEl = document.getElementById(`timer-${task.id}`);
  if (!timerEl) return;

  const isPaused = pausedTaskIds.includes(task.id);
  if (isPaused) {
    timerEl.classList.add('paused');
    return;
  }

  timerEl.classList.remove('paused');
  const deadlineTime = new Date(task.deadline).getTime();
  const diff = deadlineTime - Date.now();

  if (diff <= 0) {
    timerEl.textContent = '00:00:00';
    timerEl.classList.add('overdue');
  } else {
    timerEl.textContent = formatTime(Math.floor(diff / 1000));
    timerEl.classList.remove('overdue');
  }
}

// Global countdown ticking interval (1 second)
function tickTimers() {
  activeTasks.forEach(task => {
    updateTimerDisplay(task);
  });
}

// Oscilloscope graph renderer
function drawOscilloscope() {
  const width = canvas.width;
  const height = canvas.height;

  // Clear canvas
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, width, height);

  // Grid divisions
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 0.5;

  for (let y = 4; y < height; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const offset = (Date.now() / 150) % 12;
  for (let x = -offset; x < width; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  const drawWave = (history, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();

    const step = width / (history.length - 1);
    for (let i = 0; i < history.length; i++) {
      const val = history[i];
      const y = height - 1 - (val / 100) * (height - 2);
      const x = i * step;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  };

  // Draw RAM Load (Cyan)
  drawWave(ramHistory, '#00bcd4');

  // Draw CPU Load (NVIDIA Green)
  const cpuColor = hudCard.classList.contains('danger-alert') ? '#ff3333' : '#76b900';
  drawWave(cpuHistory, cpuColor);
}

// Diagnostics statistics updater
async function pollDiagnostics() {
  const stats = await window.api.getSystemStats();
  
  if (stats) {
    cpuLbl.textContent = `CPU ${stats.cpu}%`;
    ramLbl.textContent = `RAM ${stats.ram}%`;

    cpuHistory.push(stats.cpu);
    cpuHistory.shift();

    ramHistory.push(stats.ram);
    ramHistory.shift();

    if (stats.cpu > 90 || stats.ram > 90) {
      hudCard.classList.add('danger-alert');
    } else {
      hudCard.classList.remove('danger-alert');
    }
  }
}

// Hover override clickability controls
document.body.addEventListener('mousemove', (e) => {
  if (e.shiftKey) {
    if (!hudCard.classList.contains('interactive')) {
      hudCard.classList.add('interactive');
      window.api.setHudIgnoreMouse(false);
    }
  } else if (!globallyInteractive && hudCard.classList.contains('interactive')) {
    hudCard.classList.remove('interactive');
    window.api.setHudIgnoreMouse(true);
  }
});

document.body.addEventListener('mouseleave', () => {
  if (!globallyInteractive) {
    hudCard.classList.remove('interactive');
    window.api.setHudIgnoreMouse(true);
  }
});

// App Startup initialization
async function init() {
  await pollDiagnostics();
  setInterval(pollDiagnostics, 1500);

  // Sync initial task values
  const initialTask = await window.api.getActiveTasks();
  activeTasks = Array.isArray(initialTask) ? initialTask : (initialTask ? [initialTask] : []);
  renderActiveTasks();

  // Listen to task updates
  window.api.onActiveTaskUpdated((tasksArray) => {
    activeTasks = Array.isArray(tasksArray) ? tasksArray : (tasksArray ? [tasksArray] : []);
    
    // Evict stale paused ids
    const activeIds = activeTasks.map(t => t.id);
    pausedTaskIds = pausedTaskIds.filter(pid => activeIds.includes(pid));
    
    renderActiveTasks();
  });

  // Global override setting
  window.api.onHudInteractiveChanged((interactive) => {
    globallyInteractive = interactive;
    if (interactive) {
      hudCard.classList.add('interactive');
    } else {
      hudCard.classList.remove('interactive');
    }
  });

  // Countdown timer clock ticking
  setInterval(tickTimers, 1000);

  // Canvas render frame loop
  const animate = () => {
    drawOscilloscope();
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}

document.addEventListener('DOMContentLoaded', init);
