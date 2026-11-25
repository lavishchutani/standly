// Local widget shell: no remote layout library is required to render the app.
// Music remains in the project for later (no Apple Music / streaming
// connection yet), and is still intentionally left out of the dashboard.
const WIDGETS = [ClockWidget, NotesWidget, WorkTimerWidget];

function buildGrid() {
  const grid = document.getElementById("grid");
  grid.classList.add("standly-grid");
  WIDGETS.forEach((widget) => {
    const template = document.getElementById(widget.template);
    const card = document.createElement("section");
    card.className = "standly-card";
    card.dataset.widget = widget.id;
    card.append(template.content.firstElementChild.cloneNode(true));
    grid.append(card);
    widget.init(card.querySelector(".widget"));
  });
  return grid;
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((error) => console.warn("Service worker registration failed", error));
}

function keepScreenAwake() {
  if (!("wakeLock" in navigator)) return;
  const request = () => navigator.wakeLock.request("screen").catch(() => {});
  request();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") request(); });
}

// Browsers only grant real (chrome-hiding) Fullscreen from a user gesture,
// so this is requested silently on the first tap/key anywhere -- but unlike
// before, it is a pure side effect: it never toggles a layout class, so it
// can never swallow the tap that was meant for a real control underneath.
function requestFullscreenSilently() {
  const root = document.documentElement;
  if (document.fullscreenElement || !root.requestFullscreen) return;
  root.requestFullscreen().catch(() => {});
}

// Standly is always shown in its full, glanceable "StandBy" layout -- there
// is no separate mode to fall into or get stuck in. The only thing that
// changes with use is how insistent the chrome looks: after a few idle
// seconds the header, footer and the two floating widget pills settle to a
// quiet, dimmed state (never hidden, never un-clickable) so the clock can
// breathe; touching anywhere instantly wakes them again, same tap included.
function initIdleChrome() {
  const body = document.body;
  let timer = null;
  const wake = () => {
    body.classList.remove("chrome-dim");
    clearTimeout(timer);
    timer = setTimeout(() => body.classList.add("chrome-dim"), 5000);
  };
  ["pointerdown", "pointermove", "keydown", "wheel"].forEach((evt) => document.addEventListener(evt, wake, { passive: true }));
  wake();
}

// Tapping the time itself (not the swipe, not any button) is the one
// deliberate gesture that goes a layer deeper: it hides only the clock's own
// secondary labels (weekday, date, face dots, world list) for a purer
// glanceable face. It never touches the header or the widget pills, so
// settings and your lists stay reachable exactly as before.
function initUltraMinimal() {
  document.querySelector("#grid").addEventListener("click", (event) => {
    if (event.target.closest(".clock-time, .analog-face, .world-time")) {
      document.body.classList.toggle("ultra-minimal");
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  buildGrid();
  registerServiceWorker();
  keepScreenAwake();
  initIdleChrome();
  initUltraMinimal();

  document.addEventListener("pointerdown", requestFullscreenSilently, { once: true });
  document.addEventListener("keydown", requestFullscreenSilently, { once: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
});
