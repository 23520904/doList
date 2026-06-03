const inputEl = document.getElementById('launcher-input');
const outputEl = document.getElementById('launcher-output');
const outputText = document.getElementById('output-text');

// Auto-focus on show
window.addEventListener('focus', () => {
  inputEl.focus();
});

function showOutput(text) {
  outputEl.style.display = 'block';
  outputText.textContent = text;
}

function hideOutput() {
  outputEl.style.display = 'none';
}

function resetLauncher() {
  inputEl.value = '';
  inputEl.blur();
  hideOutput();
}

// Math evaluation function
function evaluateMath(expr) {
  try {
    // Restrict characters for safety: digits, math operators, decimals, parentheses, spaces
    const safeExpr = expr.replace(/[^0-9+\-*/%().\s]/g, '');
    if (!safeExpr.trim()) return 'Error: Empty expression';
    
    // Evaluate safely using Function constructor
    const result = new Function(`return (${safeExpr});`)();
    if (result === undefined || isNaN(result)) return 'Error: Invalid output';
    return result;
  } catch (err) {
    return 'Error: Syntax error';
  }
}

// Parse duration like 10s, 5m, 2h
function parseDuration(durationStr) {
  const match = durationStr.match(/^(\d+)(s|m|h)$/i);
  if (!match) return null;
  const val = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  let ms = 0;
  if (unit === 's') ms = val * 1000;
  else if (unit === 'm') ms = val * 60 * 1000;
  else if (unit === 'h') ms = val * 60 * 60 * 1000;
  return new Date(Date.now() + ms).toISOString();
}

// Parse time like 14:30
function parseTime(timeStr) {
  const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hrs = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  if (hrs < 0 || hrs > 23 || mins < 0 || mins > 59) return null;
  
  const now = new Date();
  const target = new Date();
  target.setHours(hrs, mins, 0, 0);
  if (target <= now) {
    target.setDate(target.getDate() + 1); // Tomorrow
  }
  return target.toISOString();
}

// Listen to input events for live preview
inputEl.addEventListener('input', () => {
  const val = inputEl.value.trim();
  if (val.startsWith('>')) {
    const expr = val.substring(1).trim();
    if (!expr) {
      showOutput('MATH RESOLVER: Type an expression...');
    } else {
      const res = evaluateMath(expr);
      showOutput(`RESOLVED: ${res}`);
    }
  } else if (val.startsWith('/')) {
    const cmd = val.substring(1).trim();
    const parts = cmd.split(/\s+/);
    const action = parts[0].toLowerCase();
    
    if (action === 'hud') {
      const state = parts[1] ? parts[1].toLowerCase() : '';
      if (state === 'on' || state === 'off') {
        showOutput(`HUD ACTION: Toggle HUD [${state.toUpperCase()}]`);
      } else {
        showOutput('HUD COMMAND: Use /hud [on/off]');
      }
    } else if (action === 'timer') {
      const duration = parts[1] || '';
      const taskTitle = parts.slice(2).join(' ') || 'Quick Timer Task';
      if (!duration || !parseDuration(duration)) {
        showOutput('TIMER COMMAND: Use /timer [10s/5m/1h] [task name]');
      } else {
        showOutput(`SCHEDULING TIMER: "${taskTitle}" in ${duration}`);
      }
    } else if (action === 'alert') {
      const timeStr = parts[1] || '';
      const taskTitle = parts.slice(2).join(' ') || 'Quick Alert Task';
      if (!timeStr || !parseTime(timeStr)) {
        showOutput('ALERT COMMAND: Use /alert [HH:MM] [task name]');
      } else {
        showOutput(`SCHEDULING ALERT: "${taskTitle}" at ${timeStr}`);
      }
    } else if (action === 'cmd') {
      const systemCmd = parts.slice(1).join(' ');
      if (!systemCmd) {
        showOutput('LAUNCH ACTION: Use /cmd [command] (e.g. notepad)');
      } else {
        showOutput(`LAUNCH ACTION: Execute local command "${systemCmd}"`);
      }
    } else {
      showOutput(`UNKNOWN COMMAND: "${action}" (Available: hud, timer, alert, cmd)`);
    }
  } else {
    hideOutput();
  }
});

// Keypress handling
inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const val = inputEl.value.trim();
    if (!val) return;
    
    if (val.startsWith('>')) {
      const expr = val.substring(1).trim();
      const res = evaluateMath(expr);
      if (res && !res.toString().startsWith('Error')) {
        navigator.clipboard.writeText(res.toString());
        showOutput(`RESULT COPIED: ${res}`);
        setTimeout(resetLauncher, 800);
      }
    } else if (val.startsWith('/')) {
      const cmd = val.substring(1).trim();
      const parts = cmd.split(/\s+/);
      const action = parts[0].toLowerCase();
      
      if (action === 'hud') {
        const state = parts[1] ? parts[1].toLowerCase() : '';
        if (state === 'on') {
          window.api.toggleHud(true);
        } else if (state === 'off') {
          window.api.toggleHud(false);
        }
        resetLauncher();
      } else if (action === 'timer') {
        const duration = parts[1] || '';
        const taskTitle = parts.slice(2).join(' ') || 'Quick Timer Task';
        const dueDate = parseDuration(duration);
        if (dueDate) {
          window.api.addNewTask({
            title: taskTitle,
            dueDate: dueDate,
            priority: 'medium'
          });
          resetLauncher();
        }
      } else if (action === 'alert') {
        const timeStr = parts[1] || '';
        const taskTitle = parts.slice(2).join(' ') || 'Quick Alert Task';
        const dueDate = parseTime(timeStr);
        if (dueDate) {
          window.api.addNewTask({
            title: taskTitle,
            dueDate: dueDate,
            priority: 'medium'
          });
          resetLauncher();
        }
      } else if (action === 'cmd') {
        const systemCmd = parts.slice(1).join(' ');
        if (systemCmd) {
          window.api.runSystemCmd(systemCmd);
          resetLauncher();
        }
      }
    } else {
      window.api.addNewTask(val);
      resetLauncher();
    }
  } else if (e.key === 'Escape') {
    resetLauncher();
  }
});
