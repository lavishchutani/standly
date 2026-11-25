// A daily work/focus timer: set a target number of hours, then start, pause
// and resume freely through the day. State (target, accumulated time, and
// whether it's currently running) persists locally and resets itself at the
// start of a new day -- mirroring the Tasks widget's persistence pattern.
const WorkTimerWidget = {
  id: "worktimer", template: "tpl-worktimer",
  init(el) {
    const toggle = el.querySelector(".work-toggle");
    const panel = el.querySelector("#work-panel");
    const readout = el.querySelector(".work-readout");
    const elapsedEl = el.querySelector(".work-elapsed");
    const targetBtn = el.querySelector(".work-target");
    const targetValueEl = el.querySelector(".work-target-value");
    const editor = el.querySelector(".work-target-editor");
    const quickGroup = el.querySelector('[data-opt="quick-target"]');
    const stepValue = el.querySelector(".step-value");
    const stepDown = el.querySelector(".step-down");
    const stepUp = el.querySelector(".step-up");
    const primary = el.querySelector(".work-primary");
    const primaryLabel = el.querySelector(".work-primary-label");
    const iconPlay = el.querySelector(".icon-play");
    const iconPause = el.querySelector(".icon-pause");
    const resetBtn = el.querySelector(".work-reset");
    const status = el.querySelector(".work-status");
    const ringProgress = el.querySelector(".ring-progress");

    const R = 70;
    const CIRC = 2 * Math.PI * R;
    ringProgress.style.strokeDasharray = `${CIRC}`;
    ringProgress.style.strokeDashoffset = `${CIRC}`;

    const todayKey = () => new Date().toISOString().slice(0, 10);

    const loaded = Storage.get("work.state", null);
    let state = (loaded && typeof loaded === "object")
      ? loaded
      : { date: todayKey(), targetHours: 8, accumulatedMs: 0, runningSince: null };
    if (state.date !== todayKey()) {
      // New day: keep the target, start the clock back at zero. If the
      // timer was left running overnight, keep it running into today.
      state = { date: todayKey(), targetHours: state.targetHours || 8, accumulatedMs: 0, runningSince: state.runningSince ? Date.now() : null };
    }

    const save = () => Storage.set("work.state", state);

    const fmtHM = (ms) => {
      const totalMin = Math.round(ms / 60000);
      const h = Math.floor(totalMin / 60), m = totalMin % 60;
      return `${h}h ${String(m).padStart(2, "0")}m`;
    };
    const fmtHMS = (ms) => {
      const totalSec = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };

    const elapsedMs = () => state.accumulatedMs + (state.runningSince ? Date.now() - state.runningSince : 0);

    let celebrated = false;
    const render = () => {
      const elapsed = elapsedMs();
      const targetMs = state.targetHours * 3600000;
      const percent = targetMs ? Math.min(1, elapsed / targetMs) : 0;
      ringProgress.style.strokeDashoffset = `${CIRC * (1 - percent)}`;
      elapsedEl.textContent = fmtHMS(elapsed);
      targetValueEl.textContent = `${state.targetHours}h`;
      readout.textContent = `${fmtHM(elapsed)} / ${state.targetHours}h`;
      stepValue.textContent = `${state.targetHours}h`;
      quickGroup.querySelectorAll("[data-val]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.val) === state.targetHours)));
      const running = !!state.runningSince;
      primary.setAttribute("aria-pressed", String(running));
      iconPlay.style.display = running ? "none" : "";
      iconPause.style.display = running ? "" : "none";
      primaryLabel.textContent = running ? "Pause" : (elapsed > 0 ? "Resume" : "Start");
      el.classList.toggle("is-running", running);
      if (percent >= 1 && !celebrated) {
        celebrated = true;
        status.textContent = "Goal reached today. Nice work.";
      } else if (percent < 1) {
        celebrated = false;
        status.textContent = running ? "Timer running…" : (elapsed > 0 ? "Paused" : "Ready when you are.");
      }
    };

    let ticker = null;
    const tick = () => {
      if (state.date !== todayKey()) {
        state = { date: todayKey(), targetHours: state.targetHours, accumulatedMs: 0, runningSince: state.runningSince ? Date.now() : null };
        save();
      }
      render();
    };
    const startTicking = () => { if (!ticker) ticker = setInterval(tick, 1000); };
    const stopTicking = () => { if (ticker) { clearInterval(ticker); ticker = null; } };

    const card = el.closest(".standly-card");

    // Only one of the two floating pills (Tasks, Work) stays expanded at a
    // time, so they never overlap on a narrow phone.
    const closeSibling = () => {
      const notesCard = document.querySelector('.standly-card[data-widget="notes"]');
      if (!notesCard) return;
      notesCard.classList.remove("tasks-open");
      notesCard.querySelector(".tasks-toggle")?.setAttribute("aria-expanded", "false");
      const tasksPanel = notesCard.querySelector(".tasks-panel");
      if (tasksPanel) tasksPanel.inert = true;
    };

    toggle.onclick = () => {
      const open = !card.classList.contains("work-open");
      if (open) closeSibling();
      card.classList.toggle("work-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      panel.inert = !open;
    };

    primary.onclick = () => {
      if (state.runningSince) {
        state.accumulatedMs += Date.now() - state.runningSince;
        state.runningSince = null;
        stopTicking();
      } else {
        state.runningSince = Date.now();
        startTicking();
      }
      save(); render();
    };

    resetBtn.onclick = () => {
      state.accumulatedMs = 0;
      state.runningSince = state.runningSince ? Date.now() : null;
      celebrated = false;
      save(); render();
    };

    targetBtn.onclick = () => { editor.hidden = !editor.hidden; };
    quickGroup.querySelectorAll("[data-val]").forEach((b) => {
      b.onclick = () => { state.targetHours = Number(b.dataset.val); save(); render(); };
    });
    stepDown.onclick = () => { state.targetHours = Math.max(0.5, Math.round((state.targetHours - 0.5) * 2) / 2); save(); render(); };
    stepUp.onclick = () => { state.targetHours = Math.min(24, Math.round((state.targetHours + 0.5) * 2) / 2); save(); render(); };

    if (state.runningSince) startTicking();
    save();
    render();

    // Expose a close hook so the Tasks widget can collapse this one when it
    // opens, the same way this widget collapses Tasks above.
    card.__closeWork = () => {
      card.classList.remove("work-open");
      toggle.setAttribute("aria-expanded", "false");
      panel.inert = true;
    };
  }
};
