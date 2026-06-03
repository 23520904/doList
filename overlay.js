const alertCard = document.getElementById('alert-card');
const bootScreen = document.getElementById('boot-screen');
const bootLines = document.getElementById('boot-lines');
const alertDetails = document.getElementById('alert-details');

const taskPriority = document.getElementById('task-priority');
const taskTitle = document.getElementById('task-title');
const taskDesc = document.getElementById('task-desc');
const taskResource = document.getElementById('task-resource');

const countdownBar = document.getElementById('countdown-bar');
const alertCountdown = document.getElementById('alert-countdown');

let fadeTimeout = null;
let closeTimeout = null;
let countdownInterval = null;
let bootIntervals = [];

// Expose listener for displaying tasks
window.api.onDisplayTask(({ task, settings }) => {
  // Clear any active timers
  alertCard.classList.remove('fade-out');
  if (fadeTimeout) clearTimeout(fadeTimeout);
  if (closeTimeout) clearTimeout(closeTimeout);
  if (countdownInterval) clearInterval(countdownInterval);
  bootIntervals.forEach(clearTimeout);
  bootIntervals = [];

  // Reset display states
  bootScreen.style.display = 'flex';
  alertDetails.style.display = 'none';
  bootLines.innerHTML = '';
  countdownBar.style.transform = 'scaleX(1)';
  alertCountdown.textContent = 'PENDING TRIGGER';

  // 1. Synthesize futuristic high-tech sound chime
  playFuturisticChime();

  // Populate task details
  taskTitle.textContent = task.title;
  taskDesc.textContent = task.description || 'No operational description loaded.';
  taskPriority.textContent = task.priority;
  taskPriority.className = `priority-badge priority-${task.priority}`;

  if (task.resourceLink) {
    taskResource.textContent = `Resource: ${getDisplayUrl(task.resourceLink)}`;
    taskResource.style.display = 'inline';
  } else {
    taskResource.style.display = 'none';
  }

  // 2. Animate scrolling terminal boot diagnostics text
  const printLine = (text, delay) => {
    const t = setTimeout(() => {
      const line = document.createElement('div');
      line.className = 'boot-line';
      line.innerHTML = text;
      bootLines.appendChild(line);
    }, delay);
    bootIntervals.push(t);
  };

  printLine('&gt; INITIALIZING JOB DETECTOR... [OK]', 100);
  printLine('&gt; LOADING NVIDIA COMPILER HUDS... [OK]', 300);
  printLine('&gt; PARSING TASK WORKLOAD METRICS... [OK]', 550);
  printLine(`&gt; WARN: WORKLOAD CRITICAL TRIGGER DETECTED...`, 800);

  // 3. Reveal details, play voice synthesis, and start ticking countdown
  const triggerReveal = setTimeout(() => {
    bootScreen.style.display = 'none';
    alertDetails.style.display = 'flex';

    // A. Read title in cyber robotic voice if enabled
    const voiceEnabled = settings && settings.voiceAlertsEnabled !== false;
    if (voiceEnabled) {
      speakTaskTitle(task.title);
    }

    // B. Run countdown bar progress shrink (12 seconds)
    const duration = 12000;
    let remaining = duration;
    const tickInterval = 50;

    countdownInterval = setInterval(() => {
      remaining -= tickInterval;
      if (remaining <= 0) {
        remaining = 0;
        clearInterval(countdownInterval);
      }
      const pct = remaining / duration;
      countdownBar.style.transform = `scaleX(${pct})`;
      alertCountdown.textContent = `DISMISSING IN ${(remaining / 1000).toFixed(1)}s`;
    }, tickInterval);

    // C. Start fadeout after 12 seconds, close window after 14 seconds
    fadeTimeout = setTimeout(() => {
      alertCard.classList.add('fade-out');
    }, 12000);

    closeTimeout = setTimeout(() => {
      window.api.closeOverlay();
    }, 14000);

  }, 1000); // 1s delay for diagnostics boot screen
  bootIntervals.push(triggerReveal);
});

// Cybernetic Voice Alert Synthesizer
function speakTaskTitle(title) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel(); // Terminate ongoing voice announcements

    const cleanedTitle = title.replace(/[^\w\s-]/gi, ''); // Strip weird characters
    const text = `Warning. Operational alert. Task: ${cleanedTitle} is due.`;
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Futuristic cyber voice configurations
    utterance.pitch = 0.8;  // Lower pitch
    utterance.rate = 1.0;   // Normal speed
    
    const voices = synth.getVoices();
    // Try to pick a English voice
    const voice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('David') || v.name.includes('Zira') || v.name.includes('Google') || v.name.includes('Microsoft')));
    if (voice) utterance.voice = voice;

    synth.speak(utterance);
  } catch (err) {
    console.error('Voice synthesis failed:', err);
  }
}

// HTML5 Web Audio API Synthesizer (Dependency-Free Sci-Fi Alert Chime)
function playFuturisticChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    // First high-tech synth ping (frequency sweep)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3); // Sweep down to A4
    
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.6);
    
    // Second brief oscillator (sci-fi radar click)
    setTimeout(() => {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1200, ctx.currentTime);
      
      gain2.gain.setValueAtTime(0.12, ctx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      
      osc2.start(ctx.currentTime);
      osc2.stop(ctx.currentTime + 0.15);
    }, 80);
  } catch (err) {
    console.error('Audio synthesis failed:', err);
  }
}

// Truncate URL helper
function getDisplayUrl(url) {
  try {
    const cleanUrl = url.replace(/^(https?:\/\/)?(www\.)?/, '');
    if (cleanUrl.length > 22) {
      return cleanUrl.substring(0, 19) + '...';
    }
    return cleanUrl;
  } catch (e) {
    return url;
  }
}
