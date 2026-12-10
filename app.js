// Rover Motion — Secure IoT Controller & Telemetry Dashboard
const SEND_INTERVAL_MS = 80;
const HEARTBEAT_INTERVAL_MS = 350;
const MAX_LOGS = 40;

const state = {
  sensorsActive: false,
  simulating: false,
  deadzone: 15,
  maxTiltDeg: 45,
  maxSpeedPwm: 220,
  smoothing: 0.3,
  raw: { alpha: 0, beta: 0, gamma: 0 },
  filtered: { beta: 0, gamma: 0 },
  zero: { alpha: 0, beta: 0, gamma: 0 },
  sampleCount: 0,
  lastRateCheck: performance.now(),
  hz: 0,

  // MQTT & Session State
  mqttClient: null,
  mqttConnected: false,
  espOnline: false,
  armed: false,
  estopLatched: false,
  sessionId: "",
  carId: "thakur-rover-01",
  seq: 0,
  lastSentMs: 0,
  lastPayload: { dir: "S", speed: 0 },
  pendingAckTs: new Map(),
  logCount: 0,
};

const els = {
  sensorDot: document.getElementById("sensorStatusDot"),
  sensorText: document.getElementById("sensorStatusText"),
  espPresenceChip: document.getElementById("espPresenceChip"),
  secureBanner: document.getElementById("secureContextBanner"),
  modeBadge: document.getElementById("modeBadge"),
  safetyStatePill: document.getElementById("safetyStatePill"),
  commandDisplay: document.getElementById("commandDisplay"),
  pwmPill: document.getElementById("pwmPill"),
  tiltPad: document.getElementById("tiltPad"),
  tiltPuck: document.getElementById("tiltPuck"),
  deadzoneRing: document.getElementById("deadzoneRing"),
  enableBtn: document.getElementById("enableSensorsBtn"),
  calibrateBtn: document.getElementById("calibrateBtn"),
  armBtn: document.getElementById("armBtn"),
  estopBtn: document.getElementById("estopBtn"),
  simulateBtn: document.getElementById("simulateBtn"),

  // Hardware telemetry elements
  mqttBadge: document.getElementById("mqttBadge"),
  rssiVal: document.getElementById("rssiVal"),
  latencyVal: document.getElementById("latencyVal"),
  uptimeVal: document.getElementById("uptimeVal"),
  failsafeVal: document.getElementById("failsafeVal"),
  hwDirVal: document.getElementById("hwDirVal"),
  ackVal: document.getElementById("ackVal"),
  leftPwmText: document.getElementById("leftPwmText"),
  rightPwmText: document.getElementById("rightPwmText"),
  leftPwmBar: document.getElementById("leftPwmBar"),
  rightPwmBar: document.getElementById("rightPwmBar"),
  lastTelemetryTs: document.getElementById("lastTelemetryTs"),

  // Motion & Tuning
  betaVal: document.getElementById("betaVal"),
  gammaVal: document.getElementById("gammaVal"),
  alphaVal: document.getElementById("alphaVal"),
  integrityVal: document.getElementById("integrityVal"),
  rateBadge: document.getElementById("rateBadge"),
  deadzoneSlider: document.getElementById("deadzoneSlider"),
  deadzoneVal: document.getElementById("deadzoneVal"),
  sensitivitySlider: document.getElementById("sensitivitySlider"),
  sensitivityVal: document.getElementById("sensitivityVal"),
  maxSpeedSlider: document.getElementById("maxSpeedSlider"),
  maxSpeedVal: document.getElementById("maxSpeedVal"),
  filterSlider: document.getElementById("filterSlider"),
  filterVal: document.getElementById("filterVal"),

  // Broker & Pairing
  sessionBadge: document.getElementById("sessionBadge"),
  brokerUrlInput: document.getElementById("brokerUrlInput"),
  mqttUserInput: document.getElementById("mqttUserInput"),
  mqttPassInput: document.getElementById("mqttPassInput"),
  carIdInput: document.getElementById("carIdInput"),
  pinInput: document.getElementById("pinInput"),
  connectBtn: document.getElementById("connectBtn"),
  payloadPreview: document.getElementById("payloadPreview"),

  // Logs
  eventLog: document.getElementById("eventLog"),
  logCountBadge: document.getElementById("logCountBadge"),
  clearLogBtn: document.getElementById("clearLogBtn"),
};

if (!window.isSecureContext) {
  els.secureBanner.classList.remove("hidden");
}

function addLog(msg) {
  const time = new Date().toLocaleTimeString();
  const row = document.createElement("div");
  row.textContent = `[${time}] ${msg}`;
  els.eventLog.prepend(row);
  while (els.eventLog.children.length > MAX_LOGS) {
    els.eventLog.removeChild(els.eventLog.lastChild);
  }
  state.logCount = els.eventLog.children.length;
  els.logCountBadge.textContent = String(state.logCount);
}

els.clearLogBtn.addEventListener("click", () => {
  els.eventLog.innerHTML = "";
  state.logCount = 0;
  els.logCountBadge.textContent = "0";
});

// Theme Switcher
document.querySelectorAll("[data-theme-btn]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.body.dataset.theme = btn.dataset.themeBtn;
    document.querySelectorAll("[data-theme-btn]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

// Tuning Sliders
function updateDeadzoneRing() {
  const pct = Math.min(95, Math.round((state.deadzone / state.maxTiltDeg) * 100));
  els.deadzoneRing.style.width = `${pct}%`;
  els.deadzoneRing.style.height = `${pct}%`;
}

els.deadzoneSlider.addEventListener("input", (e) => {
  state.deadzone = Number(e.target.value);
  els.deadzoneVal.textContent = `${state.deadzone}°`;
  updateDeadzoneRing();
  processMotion();
});

els.sensitivitySlider.addEventListener("input", (e) => {
  state.maxTiltDeg = Number(e.target.value);
  els.sensitivityVal.textContent = `${state.maxTiltDeg}°`;
  updateDeadzoneRing();
  processMotion();
});

els.maxSpeedSlider.addEventListener("input", (e) => {
  state.maxSpeedPwm = Number(e.target.value);
  els.maxSpeedVal.textContent = String(state.maxSpeedPwm);
  processMotion();
});

els.filterSlider.addEventListener("input", (e) => {
  const pct = Number(e.target.value);
  state.smoothing = pct / 100;
  els.filterVal.textContent = `${pct}%`;
});
updateDeadzoneRing();

// Safety UI Sync
function updateSafetyUI() {
  if (state.estopLatched) {
    els.safetyStatePill.textContent = "E-STOP LATCHED";
    els.safetyStatePill.className = "state-pill estop";
    els.estopBtn.textContent = "Clear E-STOP";
    els.armBtn.disabled = true;
    els.armBtn.textContent = "Arm Rover";
  } else if (state.armed) {
    els.safetyStatePill.textContent = "ARMED";
    els.safetyStatePill.className = "state-pill armed";
    els.estopBtn.textContent = "E-STOP";
    els.armBtn.disabled = !state.mqttConnected;
    els.armBtn.textContent = "Disarm Rover";
  } else {
    els.safetyStatePill.textContent = "DISARMED";
    els.safetyStatePill.className = "state-pill disarmed";
    els.estopBtn.textContent = "E-STOP";
    els.armBtn.disabled = !state.mqttConnected || !state.espOnline;
    els.armBtn.textContent = "Arm Rover";
  }
}

// Enable DeviceOrientation Sensors
els.enableBtn.addEventListener("click", async () => {
  if (typeof DeviceOrientationEvent === "undefined") {
    els.integrityVal.textContent = "Unsupported";
    els.sensorText.textContent = "No orientation API";
    return;
  }

  try {
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== "granted") {
        els.integrityVal.textContent = "Denied";
        els.sensorText.textContent = "Permission denied";
        addLog("Sensor permission denied.");
        return;
      }
    }

    window.addEventListener("deviceorientation", onDeviceOrientation, true);
    state.sensorsActive = true;
    state.simulating = false;
    els.modeBadge.textContent = "Hardware Mode";
    els.simulateBtn.classList.remove("active");
    els.simulateBtn.textContent = "Simulate: Off";
    els.calibrateBtn.disabled = false;
    els.enableBtn.textContent = "Sensors Active";
    els.sensorDot.classList.add("active");
    els.sensorText.textContent = "Listening to phone IMU";
    els.integrityVal.textContent = "Waiting data…";
    addLog("Phone motion sensors enabled.");
  } catch {
    els.integrityVal.textContent = "Blocked";
    els.sensorText.textContent = "Needs HTTPS / permission";
    addLog("Sensor access blocked (requires HTTPS).");
  }
});

// Calibrate Zero
els.calibrateBtn.addEventListener("click", () => {
  state.zero = { ...state.raw };
  state.filtered = { beta: 0, gamma: 0 };
  addLog("Sensor zero calibrated.");
  processMotion();
});

// Simulate Mode
els.simulateBtn.addEventListener("click", () => {
  state.simulating = !state.simulating;
  els.simulateBtn.classList.toggle("active", state.simulating);
  els.simulateBtn.textContent = state.simulating ? "Simulate: On" : "Simulate: Off";
  els.modeBadge.textContent = state.simulating ? "Simulate Mode" : "Hardware Mode";

  if (state.simulating) {
    els.sensorDot.classList.add("active");
    els.sensorText.textContent = "Drag inside circle to test";
    els.integrityVal.textContent = "Simulated";
    els.calibrateBtn.disabled = false;
    addLog("Simulation mode enabled.");
  } else if (!state.sensorsActive) {
    els.sensorDot.classList.remove("active");
    els.sensorText.textContent = "Sensors idle";
    els.integrityVal.textContent = "Waiting";
  }
});

let draggingPad = false;
function handlePadPointer(e) {
  if (!state.simulating) return;
  const rect = els.tiltPad.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / (rect.width / 2)));
  const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / (rect.height / 2)));

  state.raw.gamma = dx * state.maxTiltDeg;
  state.raw.beta = dy * state.maxTiltDeg;
  state.raw.alpha = 0;
  processMotion();
}

els.tiltPad.addEventListener("pointerdown", (e) => {
  if (!state.simulating) return;
  draggingPad = true;
  els.tiltPad.setPointerCapture(e.pointerId);
  handlePadPointer(e);
});

els.tiltPad.addEventListener("pointermove", (e) => {
  if (draggingPad) handlePadPointer(e);
});

els.tiltPad.addEventListener("pointerup", () => {
  if (!draggingPad) return;
  draggingPad = false;
  state.raw = { alpha: 0, beta: 0, gamma: 0 };
  state.filtered = { beta: 0, gamma: 0 };
  processMotion();
});

function onDeviceOrientation(event) {
  if (state.simulating) return;
  if (event.beta === null || event.gamma === null) {
    els.integrityVal.textContent = "Null data";
    return;
  }

  state.raw.alpha = event.alpha ?? 0;
  state.raw.beta = event.beta;
  state.raw.gamma = event.gamma;

  state.sampleCount++;
  const now = performance.now();
  if (now - state.lastRateCheck >= 1000) {
    state.hz = Math.round((state.sampleCount * 1000) / (now - state.lastRateCheck));
    els.rateBadge.textContent = `${state.hz} Hz`;
    els.integrityVal.textContent = state.hz >= 10 ? "Healthy" : "Low Rate";
    state.sampleCount = 0;
    state.lastRateCheck = now;
  }

  processMotion();
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function processMotion() {
  const rawBeta = clamp(state.raw.beta - state.zero.beta, -90, 90);
  const rawGamma = clamp(state.raw.gamma - state.zero.gamma, -90, 90);
  const alpha = (state.raw.alpha - state.zero.alpha + 360) % 360;

  // Low-pass noise filter
  const a = state.smoothing;
  state.filtered.beta = state.simulating ? rawBeta : a * state.filtered.beta + (1 - a) * rawBeta;
  state.filtered.gamma = state.simulating ? rawGamma : a * state.filtered.gamma + (1 - a) * rawGamma;

  const beta = state.filtered.beta;
  const gamma = state.filtered.gamma;

  els.betaVal.textContent = `${beta.toFixed(1)}°`;
  els.gammaVal.textContent = `${gamma.toFixed(1)}°`;
  els.alphaVal.textContent = `${alpha.toFixed(0)}°`;

  const normX = clamp(gamma / state.maxTiltDeg, -1, 1);
  const normY = clamp(beta / state.maxTiltDeg, -1, 1);
  const maxOffsetPx = 86;
  els.tiltPuck.style.transform = `translate(calc(-50% + ${normX * maxOffsetPx}px), calc(-50% + ${normY * maxOffsetPx}px))`;

  let dir = "S";
  let label = "STOP";
  let tiltMag = 0;

  if (!state.estopLatched) {
    const absB = Math.abs(beta);
    const absG = Math.abs(gamma);

    if (absB >= state.deadzone || absG >= state.deadzone) {
      if (absB >= absG) {
        dir = beta < 0 ? "F" : "B";
        label = beta < 0 ? "FORWARD" : "REVERSE";
        tiltMag = absB;
      } else {
        dir = gamma < 0 ? "L" : "R";
        label = gamma < 0 ? "LEFT" : "RIGHT";
        tiltMag = absG;
      }
    }
  } else {
    label = "E-STOPPED";
  }

  let speed = 0;
  if (dir !== "S") {
    const ratio = clamp((tiltMag - state.deadzone) / Math.max(1, state.maxTiltDeg - state.deadzone), 0, 1);
    const minMove = Math.min(85, state.maxSpeedPwm);
    speed = Math.round(minMove + ratio * (state.maxSpeedPwm - minMove));
  }

  const pct = Math.round((speed / 255) * 100);
  els.commandDisplay.textContent = label;
  els.pwmPill.textContent = `Req ${speed} · ${pct}%`;

  const preview = { dir, speed, seq: state.seq + 1 };
  els.payloadPreview.textContent = JSON.stringify(preview);
  publishMotionCommand(dir, speed);
}

// ===================== MQTT & SAFETY PROTOCOL =====================
function generateSessionId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function nextSeq() {
  state.seq += 1;
  return state.seq;
}

function publishMotionCommand(dir, speed, force = false) {
  if (!state.mqttConnected || !state.mqttClient || !state.armed || state.estopLatched) return;

  const now = performance.now();
  const changed = dir !== state.lastPayload.dir || Math.abs(speed - state.lastPayload.speed) > 8;
  if (!force && !(changed && now - state.lastSentMs >= SEND_INTERVAL_MS) && now - state.lastSentMs < HEARTBEAT_INTERVAL_MS) {
    return;
  }

  const seq = nextSeq();
  const ts = Date.now();
  state.lastSentMs = now;
  state.lastPayload = { dir, speed };
  state.pendingAckTs.set(seq, ts);
  if (state.pendingAckTs.size > 30) {
    const oldestKey = state.pendingAckTs.keys().next().value;
    state.pendingAckTs.delete(oldestKey);
  }

  const msg = {
    dir,
    speed,
    seq,
    ts,
    sessionId: state.sessionId,
    estop: false,
  };
  state.mqttClient.publish(`rover/${state.carId}/cmd`, JSON.stringify(msg), { qos: 0, retain: false });
}

function publishSafetyAction(action) {
  if (!state.mqttConnected || !state.mqttClient) return;
  const seq = nextSeq();
  const ts = Date.now();
  state.pendingAckTs.set(seq, ts);

  const msg = {
    action,
    sessionId: state.sessionId,
    pin: els.pinInput.value.trim(),
    seq,
    ts,
  };
  state.mqttClient.publish(`rover/${state.carId}/safety`, JSON.stringify(msg), { qos: 1, retain: false });
}

// Periodic heartbeat when armed
setInterval(() => {
  if (state.mqttConnected && state.armed && !state.estopLatched) {
    if (performance.now() - state.lastSentMs >= HEARTBEAT_INTERVAL_MS) {
      publishMotionCommand("H", 0, true);
    }
  }
}, 200);

// Auto-disarm if browser tab loses focus / closes
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.armed) {
    publishSafetyAction("disarm");
    state.armed = false;
    updateSafetyUI();
    addLog("Tab hidden — auto-disarmed rover for safety.");
  }
});

els.armBtn.addEventListener("click", () => {
  if (!state.mqttConnected) return;
  if (state.armed) {
    publishSafetyAction("disarm");
    addLog("Disarm requested.");
  } else {
    state.sessionId = generateSessionId();
    state.seq = 0;
    els.sessionBadge.textContent = state.sessionId.slice(0, 8);
    publishSafetyAction("arm");
    addLog(`Arming session ${state.sessionId.slice(0, 8)}…`);
  }
});

els.estopBtn.addEventListener("click", () => {
  if (!state.mqttConnected) {
    state.estopLatched = !state.estopLatched;
    updateSafetyUI();
    processMotion();
    return;
  }

  if (state.estopLatched) {
    publishSafetyAction("clear_estop");
    addLog("Clear E-STOP requested (PIN required).");
  } else {
    publishSafetyAction("estop");
    state.estopLatched = true;
    state.armed = false;
    updateSafetyUI();
    processMotion();
    addLog("EMERGENCY STOP triggered!");
  }
});

function updateMotorBar(barEl, textEl, pwm) {
  textEl.textContent = `${pwm}`;
  const pct = Math.round((Math.abs(pwm) / 255) * 100);
  barEl.style.width = `${pct}%`;
  barEl.classList.toggle("reverse", pwm < 0);
}

function formatUptime(ms) {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function handleTelemetryPacket(data) {
  els.lastTelemetryTs.textContent = new Date().toLocaleTimeString();
  els.rssiVal.textContent = typeof data.rssi === "number" ? `${data.rssi} dBm` : "--";
  els.uptimeVal.textContent = typeof data.uptimeMs === "number" ? formatUptime(data.uptimeMs) : "--";
  els.failsafeVal.textContent = data.failsafe ? `ACTIVE (${data.reason || "safe"})` : (data.reason || "OK");
  els.hwDirVal.textContent = data.dir || "--";

  if (typeof data.leftPwm === "number") updateMotorBar(els.leftPwmBar, els.leftPwmText, data.leftPwm);
  if (typeof data.rightPwm === "number") updateMotorBar(els.rightPwmBar, els.rightPwmText, data.rightPwm);

  if (typeof data.armed === "boolean") state.armed = data.armed;
  if (typeof data.estop === "boolean") state.estopLatched = data.estop;
  updateSafetyUI();
}

function handleAckPacket(data) {
  if (typeof data.ts === "number" && data.ts > 0) {
    const rtt = Date.now() - data.ts;
    if (rtt >= 0 && rtt < 10000) {
      els.latencyVal.textContent = `${rtt} ms`;
    }
  }
  els.ackVal.textContent = `#${data.seq ?? "--"} ${data.status || ""}`;
  if (data.status === "rejected") {
    addLog(`CMD rejected (${data.reason || "unknown"})`);
  } else if (data.reason === "armed" || data.reason === "disarmed" || data.reason === "estop_latched" || data.reason === "estop_cleared") {
    addLog(`Hardware confirmed: ${data.reason}`);
  }
}

els.connectBtn.addEventListener("click", () => {
  if (state.mqttClient) {
    if (state.armed) publishSafetyAction("disarm");
    state.mqttClient.publish(`rover/${state.carId}/controller/presence`, JSON.stringify({ online: false }), { qos: 1 });
    state.mqttClient.end(true);
    state.mqttClient = null;
    state.mqttConnected = false;
    state.espOnline = false;
    state.armed = false;
    els.mqttBadge.textContent = "MQTT Offline";
    els.espPresenceChip.textContent = "ESP32 Offline";
    els.espPresenceChip.className = "status-chip offline";
    els.connectBtn.textContent = "Connect to Broker";
    els.sessionBadge.textContent = "No Session";
    updateSafetyUI();
    addLog("Disconnected from broker.");
    return;
  }

  const url = els.brokerUrlInput.value.trim();
  const username = els.mqttUserInput.value.trim();
  const password = els.mqttPassInput.value;
  const carId = els.carIdInput.value.trim();

  if (!url || !carId) {
    addLog("Enter Broker WSS URL and Car ID.");
    return;
  }
  if (typeof mqtt === "undefined") {
    addLog("MQTT library failed to load.");
    return;
  }

  state.carId = carId;
  els.mqttBadge.textContent = "Connecting…";
  els.connectBtn.textContent = "Cancel";

  const clientId = `ctrl_${Math.random().toString(16).slice(2, 10)}`;
  state.mqttClient = mqtt.connect(url, {
    clientId,
    username: username || undefined,
    password: password || undefined,
    clean: true,
    keepalive: 10,
    reconnectPeriod: 3000,
    will: {
      topic: `rover/${carId}/controller/presence`,
      payload: JSON.stringify({ online: false }),
      qos: 1,
      retain: false,
    },
  });

  state.mqttClient.on("connect", () => {
    state.mqttConnected = true;
    els.mqttBadge.textContent = "MQTT Online";
    els.connectBtn.textContent = "Disconnect";
    state.mqttClient.subscribe(`rover/${carId}/telemetry`, { qos: 0 });
    state.mqttClient.subscribe(`rover/${carId}/ack`, { qos: 0 });
    state.mqttClient.subscribe(`rover/${carId}/presence`, { qos: 1 });
    state.mqttClient.publish(`rover/${carId}/controller/presence`, JSON.stringify({ online: true }), { qos: 1 });
    addLog(`Connected to broker for ${carId}.`);
    updateSafetyUI();
  });

  state.mqttClient.on("message", (topic, payload) => {
    try {
      const data = JSON.parse(payload.toString());
      if (topic.endsWith("/telemetry")) {
        handleTelemetryPacket(data);
      } else if (topic.endsWith("/ack")) {
        handleAckPacket(data);
      } else if (topic.endsWith("/presence")) {
        state.espOnline = Boolean(data.online);
        els.espPresenceChip.textContent = state.espOnline ? "ESP32 Online" : "ESP32 Offline";
        els.espPresenceChip.className = `status-chip ${state.espOnline ? "online" : "offline"}`;
        if (!state.espOnline) {
          state.armed = false;
        }
        updateSafetyUI();
        addLog(`ESP32 presence: ${state.espOnline ? "ONLINE" : "OFFLINE"}`);
      }
    } catch {
      // Ignore malformed broker messages
    }
  });

  state.mqttClient.on("close", () => {
    state.mqttConnected = false;
    state.armed = false;
    if (state.mqttClient) {
      els.mqttBadge.textContent = "Reconnecting…";
      updateSafetyUI();
    }
  });

  state.mqttClient.on("error", (err) => {
    els.mqttBadge.textContent = "Auth / Conn Error";
    addLog(`MQTT error: ${err?.message || "connection failed"}`);
  });
});

updateSafetyUI();
