# doList — NVIDIA-Inspired Background Task Manager

An engineering-grade background To-Do list application designed for Windows 10/11. Combining professional productivity features with the signature **NVIDIA visual identity**, it runs as a lightweight tray agent featuring transparent click-through HUDs, global hotkeys, cron recurring scheduling, robotic voice notifications, and system performance monitoring.

---

## 🖥️ Core Windows Architecture

`doList` is built using a decoupled multi-window Electron architecture. It consists of four distinct window objects running in harmony with the main background process:

```mermaid
graph TD
    MainProcess[Electron Main Process main.js] -->|Creates| MainWindow[Main Workspace index.html]
    MainProcess -->|Creates| TrayAgent[System Tray Agent]
    MainProcess -->|Creates| HUDWindow[Desktop HUD Widget hud.html]
    MainProcess -->|Creates| LauncherWindow[Quick Launcher launcher.html]
    MainProcess -->|Creates| OverlayWindow[Overlay Alerts overlay.html]

    TrayAgent -->|Toggles| MainWindow
    LauncherWindow -->|IPC: add-new-task| MainWindow
    MainWindow -->|IPC: set-active-tasks| HUDWindow
    MainProcess -->|Triggers Schedule| OverlayWindow
```

### 1. Main Workspace Window (`index.html`)
The main task management hub. It uses a **frameless, glassmorphic layout** (820px × 640px) that sits on a light background. Features include:
*   **Progress Telemetry:** Real-time visual progress bars showing the percentage of completed operational workloads.
*   **Operational Filters:** Segment tasks instantly by *All*, *Active*, *Completed*, *High Priority*, and *Due Today*.
*   **Configurator Panel:** A side-bar panel to construct and adjust single or recurring task configurations.

### 2. Live Desktop HUD Widget (`hud.html`)
A compact HUD (280px wide) pinned to the top-right corner (`x + width - hudWidth - 20`, `y + 20`).
*   **ConcurrentNode Scheduling:** Displays up to 3 active task slots concurrently, resizing dynamically (from 95px base to 173px).
*   **Mouse Click-Through:** Runs with absolute transparency by ignoring mouse hover events (`setIgnoreMouseEvents(true)`), so it never interferes with typing or gaming.
*   **Dual-Channel Oscilloscope:** Draws real-time CPU (NVIDIA Green) and RAM (Telemetry Cyan) load percentages in a customized grid oscilloscope.
*   **Interactive Override:** Press `Ctrl+Alt+H` or hold the `Shift` key while hovering to toggle click interactivity on. In this state, you can check items off (`✔`) or pause/resume countdowns (`⏸` / `▶`).

### 3. Quick Launcher (`launcher.html`)
A command prompt style popup (500px × 120px) summoned using the global hotkey `Ctrl+Alt+Space`.
*   **Live Preview Console:** Evaluates math expressions, relative timer durations, and absolute alarms on the fly.
*   **Math Solver:** Type `> [MathExpression]` (e.g. `> 124 * 8.5`) to display the result instantly; pressing **Enter** copies the value to your clipboard.
*   **Shell Command Execution:** Runs local system commands directly via Electron child process exec wrapper (e.g., `/cmd notepad`).

### 4. Overlay Alert Window (`overlay.html`)
A persistent notification popup located at the bottom-right corner.
*   **Diagnostics Boot Animation:** Simulates a rolling green BIOS terminal on trigger (`INITIALIZING JOB DETECTOR... [OK]`, etc.) paired with a synthesized sci-fi alert chime.
*   **Robotic Speech Synthesis:** Utilizes the Web Speech API to read task titles aloud in a cybernetic announcement voice: *"Warning. Operational alert. Task: [Title] is due."*
*   **Silent Dispatch:** Stays unfocused and click-through. Automatically dismisses itself using a 12-second horizontal countdown timer.

---

## 🎨 NVIDIA Design System Integration

The application strictly implements the **NVIDIA visual identity** as detailed in the design specifications:

| Token | Value | Visual Purpose |
| :--- | :--- | :--- |
| **NVIDIA Green** | `#76b900` | CTA fills, active filters, CPU oscilloscope line, corner badges. |
| **NVIDIA Dark** | `#000000` | Window headers, settings overlays, HUD base background. |
| **NVIDIA Green Dark** | `#5a8d00` | Button pressed states and success alerts. |
| **Canvas Light** | `#ffffff` | Workspace canvas for tasks, inputs, and primary grids. |
| **Surface Soft** | `#f7f7f7` | Segmented controls, settings panels, table rows. |
| **Telemetry Cyan** | `#00bcd4` | Memory (RAM) trace on the HUD Oscilloscope. |
| **Geometry** | `2px` | Border radius across all buttons, inputs, and task cards. |

*   **CAD-like Hairlines:** Card elements use a 1px border (`#cccccc`) with no drop shadows, creating a flat, high-precision technical look.
*   **Corner Motif:** Cards and overlay widgets are decorated with the iconic `corner-square` — a solid 8px Green/Red indicator in the top-left corner.
*   **Outfit Typography:** Loaded via Google Fonts, styled with tight font weights (`400`/`500`/`700`) to match proprietary editorial layouts.

---

## ⚙️ Global Keybindings Reference

These shortcuts are registered system-wide on application startup and function even when the app is minimized to the system tray:

*   ⌨️ **`Ctrl + Alt + T`**  
    Toggles the main workspace window visibility.
*   ⌨️ **`Ctrl + Alt + Space`**  
    Summons/hides the Quick Command Launcher.
*   ⌨️ **`Ctrl + Alt + H`**  
    Toggles mouse interactivity on the Desktop HUD widget. Turn it on to click buttons; turn it off to make it transparent/click-through.
*   ⌨️ **`Shift` (Hold)**  
    Temporarily overrides HUD transparency while your cursor is hovering, allowing swift completions.

---

## 💬 Command Launcher Syntax

Summon the launcher (`Ctrl+Alt+Space`) and type one of the following operations:

### 1. Add Task Configuration
*   **Format:** `[Task Title]`
*   **Example:** `Deploy docker container`  
    *Creates a standard task with a 2-hour default window.*

### 2. relative Timers (`/timer`)
*   **Format:** `/timer [Duration: s/m/h] [Task Title]`
*   **Example:** `/timer 45m Check server temperatures`  
    *Triggers a notification overlay and system toast exactly 45 minutes from now.*

### 3. Absolute Alarms (`/alert`)
*   **Format:** `/alert [HH:MM] [Task Title]`
*   **Example:** `/alert 17:30 Daily Operations Sync`  
    *Triggers an alarm at the specified 24-hour timestamp (rolls over to tomorrow if the time has passed).*

### 4. Mathematical Evaluator (`>`)
*   **Format:** `> [Arithmetic expression]`
*   **Example:** `> (2500 * 0.15) / 5`  
    *Displays `RESOLVED: 75`. Pressing enter copies `75` directly to your OS clipboard.*

### 5. System Shell Execution (`/cmd`)
*   **Format:** `/cmd [System Command]`
*   **Example:** `/cmd ping 127.0.0.1 -t` or `/cmd taskmgr`  
    *Launches a background console or OS application safely.*

### 6. HUD Controls (`/hud`)
*   **Format:** `/hud [on/off]`  
    *Toggles the persistent desktop telemetry HUD state.*

---

## 🕒 Technical Task Scheduling

`doList` supports both standard scheduling and crontab recurrence via its built-in JavaScript scheduler.

### Recurrence Options
*   **Daily:** Scheduled at `HH:MM` daily.
*   **Weekdays:** Scheduled at `HH:MM` Monday through Friday (`* * * * 1-5`).
*   **Weekly:** Scheduled at `HH:MM` on the day of creation.
*   **Monthly:** Scheduled at `HH:MM` on the numerical date of creation.

### Cron Engine
The internal scheduler parses **5-field standard cron patterns** (`minutes hours day-of-month month day-of-week`) using the `matchesCron` utility. The scheduler evaluates tasks every **5 seconds** for near-instant responsiveness:

```javascript
// Matches minutes, hours, days, months, and days of the week including steps (/), ranges (-), and wildcards (*)
const matchField = (field, val) => {
  if (field === '*') return true;
  if (field.includes(',')) return field.split(',').some(p => matchField(p, val));
  if (field.includes('/')) {
    const [range, step] = field.split('/');
    const stepVal = parseInt(step, 10);
    return range === '*' ? (val % stepVal === 0) : ((val - parseInt(range, 10)) % stepVal === 0);
  }
  if (field.includes('-')) {
    const [start, end] = field.split('-');
    return val >= parseInt(start, 10) && val <= parseInt(end, 10);
  }
  return parseInt(field, 10) === val;
};
```

---

## 🔊 Interactive Chimes & Physics

`doList` features self-contained interactive effects built directly on HTML5 web elements, removing the need for heavy native dependencies:

*   **Web Audio API Synthesizer:** All audio triggers are generated programmatically using oscillators. Task completion rings a dual-tone relay click (high-pitched triangle oscillator decaying over 60ms followed by a rising prompt sine wave). Overlay alerts generate a sci-fi sweep from 880Hz down to 440Hz.
*   **Matrix Particle Engine:** Clicking a task's checkbox triggers a burst of green falling alphanumeric particles. Created using HTML5 Canvas, the script applies gravity, scattering velocity, and opacity decay, drawing characters with green telemetry styles (`#76b900`).

---

## 🚀 Setup & Installation

### Prerequisites
*   [Node.js](https://nodejs.org/) (v16.0.0 or higher recommended)
*   Windows OS (for tray and auto-start optimizations)

### Quick Start
1.  Clone the repository and navigate to the directory:
    ```bash
    cd doList
    ```
2.  Install all developer dependencies:
    ```bash
    npm install
    ```
3.  Launch the Electron application:
    ```bash
    npm start
    ```

### Running Silently in the Background
To run `doList` as a silent background agent without spawning a console shell:
1.  Double-click `run-silently.vbs` in the root folder, or execute:
    ```bash
    wscript.run-silently.vbs
    ```
2.  The application will start minimized directly in the System Tray. Double-click the tray icon or use `Ctrl + Alt + T` to expand.

### Packaging
To compile and package the application into a portable, single-file Windows executable:
```bash
npm run dist
```
The packed binary will be outputted to the `dist` directory as `doList.exe`.

---

## 📂 Storage
Your configurations are persisted locally in Windows AppData. The files can be modified or backed up at:
*   **Tasks:** `%APPDATA%/doList/tasks.json`
*   **App Settings:** `%APPDATA%/doList/settings.json`
