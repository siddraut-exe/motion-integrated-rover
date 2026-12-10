/*
  Rover Motion — Production-Oriented ESP32 + L298N 4WD Firmware
  ==============================================================
  Features:
    - TLS-encrypted MQTT (WiFiClientSecure + PubSubClient) with broker auth
    - Session-based pairing with PAIRING_PIN + dynamic sessionId validation
    - Non-blocking Wi-Fi & MQTT state machines with exponential backoff (no delay() in loop)
    - Smooth PWM ramping, deceleration, and anti-reversal zero-cross protection
    - Latched Emergency Stop (requires explicit clear_estop + fresh arm)
    - Independent ESP32 fail-safe (stale cmd, Wi-Fi/MQTT drop, controller offline)
    - Bidirectional real-time telemetry (RSSI, uptime, PWM, dir, fail-safe, ACKs)
    - Compatible with ESP32 Arduino Core 2.x and 3.x (Arduino IDE & ArduinoDroid)

  Required Library (Library Manager):
    - "PubSubClient" by Nick O'Leary (v2.8+)

  Preserved L298N -> ESP32 Pinout (remove ENA & ENB jumpers):
    ENA -> GPIO 25 | IN1 -> GPIO 26 | IN2 -> GPIO 27
    IN3 -> GPIO 14 | IN4 -> GPIO 13 | ENB -> GPIO 32
    GND -> Common GND (Battery -, L298N GND, ESP32 GND)
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>

// ===================== 1. USER & BROKER CONFIG =====================
// Replace with your Wi-Fi / Hotspot credentials
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

// Replace with your HiveMQ Cloud / EMQX Cloud / Private TLS Broker details
const char* MQTT_HOST = "YOUR_CLUSTER.s1.eu.hivemq.cloud";
const int   MQTT_PORT = 8883;
const char* MQTT_USER = "YOUR_MQTT_USERNAME";
const char* MQTT_PASS = "YOUR_MQTT_PASSWORD";

// Device identity & pairing secret (never hardcode real secrets in public repos)
const char* CAR_ID      = "thakur-rover-01";
const char* PAIRING_PIN = "1234";  // Change this 4-8 digit PIN before flashing

// ISRG Root X1 (Let's Encrypt Root CA — used by HiveMQ Cloud & EMQX Cloud)
const char* ROOT_CA = \
"-----BEGIN CERTIFICATE-----\n" \
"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\n" \
"-----END CERTIFICATE-----\n";

// ===================== 2. L298N PINOUT (PRESERVED) =================
const int ENA_PIN = 25;  // Left motors PWM speed
const int IN1_PIN = 26;  // Left motors direction A
const int IN2_PIN = 27;  // Left motors direction B

const int IN3_PIN = 14;  // Right motors direction A
const int IN4_PIN = 13;  // Right motors direction B
const int ENB_PIN = 32;  // Right motors PWM speed

// ===================== 3. TIMING & MOTOR TUNING ====================
const unsigned long CMD_TIMEOUT_MS         = 900;   // Stale command / heartbeat timeout
const unsigned long RAMP_INTERVAL_MS       = 20;    // 50 Hz smooth motor ramp loop
const unsigned long ZERO_CROSS_HOLD_MS     = 60;    // Pause at 0 PWM before reversing
const unsigned long TELEMETRY_ARMED_MS     = 250;   // 4 Hz telemetry when armed
const unsigned long TELEMETRY_IDLE_MS      = 1000;  // 1 Hz telemetry when idle
const unsigned long WIFI_MIN_BACKOFF_MS    = 2000;
const unsigned long MQTT_MIN_BACKOFF_MS    = 2000;
const unsigned long MAX_BACKOFF_MS         = 30000;

const int RAMP_UP_STEP   = 15;  // Acceleration rate per 20ms
const int RAMP_DOWN_STEP = 25;  // Deceleration rate per 20ms

// ===================== 4. STATE VARIABLES ==========================
WiFiClientSecure netClient;
PubSubClient mqtt(netClient);

String topicCmd;
String topicSafety;
String topicTelemetry;
String topicAck;
String topicPresence;
String topicCtrlPresence;

// Control & Safety State
bool armed = false;
bool estopLatched = false;
bool failsafeActive = false;
String failsafeReason = "boot_disarmed";
String activeSessionId = "";
long lastSeq = -1;
unsigned long lastCmdMs = 0;

// Motor State
int targetLeftPwm = 0;
int targetRightPwm = 0;
int currentLeftPwm = 0;
int currentRightPwm = 0;
String currentDir = "S";
unsigned long leftZeroHoldUntil = 0;
unsigned long rightZeroHoldUntil = 0;

// Non-blocking Scheduler Timers
unsigned long lastWifiAttemptMs = 0;
unsigned long wifiBackoffMs = WIFI_MIN_BACKOFF_MS;
bool wifiWasConnected = false;

unsigned long lastMqttAttemptMs = 0;
unsigned long mqttBackoffMs = MQTT_MIN_BACKOFF_MS;
bool mqttWasConnected = false;

unsigned long lastRampMs = 0;
unsigned long lastTelemetryMs = 0;

// ===================== 5. HARDWARE MOTOR DRIVER ====================
void applyMotorOutputs(int leftPwm, int rightPwm) {
  if (leftPwm > 0) {
    digitalWrite(IN1_PIN, HIGH);
    digitalWrite(IN2_PIN, LOW);
  } else if (leftPwm < 0) {
    digitalWrite(IN1_PIN, LOW);
    digitalWrite(IN2_PIN, HIGH);
  } else {
    digitalWrite(IN1_PIN, LOW);
    digitalWrite(IN2_PIN, LOW);
  }

  if (rightPwm > 0) {
    digitalWrite(IN3_PIN, HIGH);
    digitalWrite(IN4_PIN, LOW);
  } else if (rightPwm < 0) {
    digitalWrite(IN3_PIN, LOW);
    digitalWrite(IN4_PIN, HIGH);
  } else {
    digitalWrite(IN3_PIN, LOW);
    digitalWrite(IN4_PIN, LOW);
  }

  analogWrite(ENA_PIN, constrain(abs(leftPwm), 0, 255));
  analogWrite(ENB_PIN, constrain(abs(rightPwm), 0, 255));
}

void hardStopMotors() {
  targetLeftPwm = 0;
  targetRightPwm = 0;
  currentLeftPwm = 0;
  currentRightPwm = 0;
  currentDir = "S";
  applyMotorOutputs(0, 0);
}

void disarmSession(const String& reason) {
  armed = false;
  activeSessionId = "";
  lastSeq = -1;
  failsafeActive = true;
  failsafeReason = reason;
  hardStopMotors();
}

int stepToward(int current, int target, int step) {
  if (current < target) return min(current + step, target);
  if (current > target) return max(current - step, target);
  return current;
}

int rampChannel(int current, int target, unsigned long& holdUntil) {
  unsigned long now = millis();
  if (now < holdUntil) return 0;

  // Prevent sudden forward-to-reverse snap: ramp to 0 first and pause briefly
  if ((current > 0 && target < 0) || (current < 0 && target > 0)) {
    int nextVal = stepToward(current, 0, RAMP_DOWN_STEP);
    if (nextVal == 0) {
      holdUntil = now + ZERO_CROSS_HOLD_MS;
    }
    return nextVal;
  }

  int step = (abs(target) > abs(current)) ? RAMP_UP_STEP : RAMP_DOWN_STEP;
  return stepToward(current, target, step);
}

// ===================== 6. LIGHTWEIGHT JSON HELPERS =================
bool extractString(const String& json, const char* key, String& out) {
  String pattern = "\"" + String(key) + "\"";
  int kIdx = json.indexOf(pattern);
  if (kIdx == -1) return false;
  int colon = json.indexOf(':', kIdx + pattern.length());
  if (colon == -1) return false;
  int q1 = json.indexOf('"', colon);
  if (q1 == -1) return false;
  int q2 = json.indexOf('"', q1 + 1);
  if (q2 == -1) return false;
  out = json.substring(q1 + 1, q2);
  return true;
}

bool extractLong(const String& json, const char* key, long& out) {
  String pattern = "\"" + String(key) + "\"";
  int kIdx = json.indexOf(pattern);
  if (kIdx == -1) return false;
  int colon = json.indexOf(':', kIdx + pattern.length());
  if (colon == -1) return false;
  int start = colon + 1;
  while (start < (int)json.length() && (json[start] == ' ' || json[start] == '\t')) start++;
  if (start >= (int)json.length()) return false;
  char c = json[start];
  if (!(c == '-' || (c >= '0' && c <= '9'))) return false;
  out = json.substring(start).toInt();
  return true;
}

bool extractBool(const String& json, const char* key, bool& out) {
  String pattern = "\"" + String(key) + "\"";
  int kIdx = json.indexOf(pattern);
  if (kIdx == -1) return false;
  int colon = json.indexOf(':', kIdx + pattern.length());
  if (colon == -1) return false;
  String tail = json.substring(colon + 1);
  tail.trim();
  if (tail.startsWith("true")) { out = true; return true; }
  if (tail.startsWith("false")) { out = false; return true; }
  return false;
}

// ===================== 7. TELEMETRY & ACK ==========================
void publishAck(long seq, long clientTs, const char* status, const char* reason) {
  if (!mqtt.connected()) return;
  String msg = "{\"seq\":" + String(seq) +
               ",\"ts\":" + String(clientTs) +
               ",\"status\":\"" + String(status) + "\"" +
               ",\"reason\":\"" + String(reason) + "\"" +
               ",\"armed\":" + String(armed ? "true" : "false") +
               ",\"estop\":" + String(estopLatched ? "true" : "false") + "}";
  mqtt.publish(topicAck.c_str(), msg.c_str(), false);
}

void publishTelemetry() {
  if (!mqtt.connected()) return;
  int rssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : -127;
  String msg = "{\"online\":true"
               ",\"rssi\":" + String(rssi) +
               ",\"mqtt\":true"
               ",\"armed\":" + String(armed ? "true" : "false") +
               ",\"estop\":" + String(estopLatched ? "true" : "false") +
               ",\"failsafe\":" + String(failsafeActive ? "true" : "false") +
               ",\"reason\":\"" + failsafeReason + "\"" +
               ",\"leftPwm\":" + String(currentLeftPwm) +
               ",\"rightPwm\":" + String(currentRightPwm) +
               ",\"dir\":\"" + currentDir + "\"" +
               ",\"lastSeq\":" + String(lastSeq) +
               ",\"uptimeMs\":" + String(millis()) + "}";
  mqtt.publish(topicTelemetry.c_str(), msg.c_str(), false);
}

// ===================== 8. MESSAGE HANDLERS =========================
void handleSafetyMessage(const String& payload) {
  String action, sessionId, pin;
  long seq = 0, ts = 0;
  extractLong(payload, "seq", seq);
  extractLong(payload, "ts", ts);

  if (!extractString(payload, "action", action)) {
    publishAck(seq, ts, "rejected", "missing_action");
    return;
  }

  if (action == "estop") {
    estopLatched = true;
    disarmSession("estop_latched");
    publishAck(seq, ts, "ok", "estop_latched");
    publishTelemetry();
    return;
  }

  if (action == "clear_estop") {
    if (!extractString(payload, "pin", pin) || pin != String(PAIRING_PIN)) {
      publishAck(seq, ts, "rejected", "invalid_pin");
      return;
    }
    estopLatched = false;
    failsafeActive = false;
    failsafeReason = "estop_cleared_disarmed";
    publishAck(seq, ts, "ok", "estop_cleared");
    publishTelemetry();
    return;
  }

  if (action == "arm") {
    if (estopLatched) {
      publishAck(seq, ts, "rejected", "estop_latched");
      return;
    }
    if (!extractString(payload, "pin", pin) || pin != String(PAIRING_PIN)) {
      publishAck(seq, ts, "rejected", "invalid_pin");
      return;
    }
    if (!extractString(payload, "sessionId", sessionId) || sessionId.length() < 8) {
      publishAck(seq, ts, "rejected", "invalid_session");
      return;
    }
    activeSessionId = sessionId;
    armed = true;
    failsafeActive = false;
    failsafeReason = "none";
    lastSeq = -1;
    lastCmdMs = millis();
    hardStopMotors();
    publishAck(seq, ts, "ok", "armed");
    publishTelemetry();
    return;
  }

  if (action == "disarm") {
    disarmSession("user_disarmed");
    publishAck(seq, ts, "ok", "disarmed");
    publishTelemetry();
    return;
  }

  publishAck(seq, ts, "rejected", "unknown_action");
}

void handleCmdMessage(const String& payload) {
  String sessionId, dir;
  long speed = 0, seq = -1, ts = 0;
  bool estopFlag = false;

  extractLong(payload, "seq", seq);
  extractLong(payload, "ts", ts);

  if (extractBool(payload, "estop", estopFlag) && estopFlag) {
    estopLatched = true;
    disarmSession("estop_latched");
    publishAck(seq, ts, "ok", "estop_latched");
    publishTelemetry();
    return;
  }

  if (estopLatched) {
    hardStopMotors();
    publishAck(seq, ts, "rejected", "estop_latched");
    return;
  }

  if (!armed || activeSessionId.length() == 0) {
    hardStopMotors();
    publishAck(seq, ts, "rejected", "not_armed");
    return;
  }

  if (!extractString(payload, "sessionId", sessionId) || sessionId != activeSessionId) {
    publishAck(seq, ts, "rejected", "session_mismatch");
    return;
  }

  if (seq < 0 || seq <= lastSeq) {
    publishAck(seq, ts, "rejected", "stale_or_duplicate_seq");
    return;
  }

  if (!extractString(payload, "dir", dir)) {
    publishAck(seq, ts, "rejected", "missing_dir");
    return;
  }

  if (!extractLong(payload, "speed", speed)) {
    speed = 0;
  }
  speed = constrain((int)speed, 0, 255);

  lastSeq = seq;
  lastCmdMs = millis();
  failsafeActive = false;
  failsafeReason = "none";

  if (dir == "H") {
    // Heartbeat only: keep current targets alive
    publishAck(seq, ts, "ok", "heartbeat");
    return;
  } else if (dir == "F") {
    currentDir = "F";
    targetLeftPwm = speed;
    targetRightPwm = speed;
  } else if (dir == "B") {
    currentDir = "B";
    targetLeftPwm = -speed;
    targetRightPwm = -speed;
  } else if (dir == "L") {
    currentDir = "L";
    targetLeftPwm = -speed;
    targetRightPwm = speed;
  } else if (dir == "R") {
    currentDir = "R";
    targetLeftPwm = speed;
    targetRightPwm = -speed;
  } else if (dir == "S") {
    currentDir = "S";
    targetLeftPwm = 0;
    targetRightPwm = 0;
  } else {
    publishAck(seq, ts, "rejected", "invalid_dir");
    return;
  }

  publishAck(seq, ts, "ok", "accepted");
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  if (length == 0 || length > 450) return;

  String msg;
  msg.reserve(length);
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }

  String t = String(topic);
  if (t == topicCmd) {
    handleCmdMessage(msg);
  } else if (t == topicSafety) {
    handleSafetyMessage(msg);
  } else if (t == topicCtrlPresence) {
    bool ctrlOnline = true;
    if (extractBool(msg, "online", ctrlOnline) && !ctrlOnline) {
      disarmSession("controller_offline");
      publishTelemetry();
    }
  }
}

// ===================== 9. NON-BLOCKING TASKS =======================
void wifiTask() {
  unsigned long now = millis();
  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiWasConnected) {
      wifiWasConnected = true;
      wifiBackoffMs = WIFI_MIN_BACKOFF_MS;
      Serial.println("[WiFi] Connected. IP: " + WiFi.localIP().toString());
    }
    return;
  }

  if (wifiWasConnected) {
    wifiWasConnected = false;
    disarmSession("wifi_disconnected");
    Serial.println("[WiFi] Lost connection. Motors stopped.");
  }

  if (now - lastWifiAttemptMs >= wifiBackoffMs) {
    lastWifiAttemptMs = now;
    Serial.printf("[WiFi] Connecting (next backoff %lums)...\n", wifiBackoffMs);
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    wifiBackoffMs = min(wifiBackoffMs * 2, MAX_BACKOFF_MS);
  }
}

void mqttTask() {
  if (WiFi.status() != WL_CONNECTED) return;

  unsigned long now = millis();
  if (mqtt.connected()) {
    mqtt.loop();
    return;
  }

  if (mqttWasConnected) {
    mqttWasConnected = false;
    disarmSession("mqtt_disconnected");
    Serial.println("[MQTT] Disconnected. Motors stopped.");
  }

  if (now - lastMqttAttemptMs >= mqttBackoffMs) {
    lastMqttAttemptMs = now;
    String clientId = "esp32_" + String(CAR_ID) + "_" + String((uint32_t)ESP.getEfuseMac(), HEX);
    Serial.printf("[MQTT] Connecting to %s:%d...\n", MQTT_HOST, MQTT_PORT);

    bool ok = mqtt.connect(
      clientId.c_str(),
      MQTT_USER,
      MQTT_PASS,
      topicPresence.c_str(),
      1,
      true,
      "{\"online\":false}"
    );

    if (ok) {
      mqttWasConnected = true;
      mqttBackoffMs = MQTT_MIN_BACKOFF_MS;
      mqtt.publish(topicPresence.c_str(), "{\"online\":true}", true);
      mqtt.subscribe(topicCmd.c_str(), 0);
      mqtt.subscribe(topicSafety.c_str(), 1);
      mqtt.subscribe(topicCtrlPresence.c_str(), 1);
      Serial.println("[MQTT] Connected & Ready.");
      publishTelemetry();
    } else {
      Serial.printf("[MQTT] Failed rc=%d. Retry in %lums\n", mqtt.state(), mqttBackoffMs);
      mqttBackoffMs = min(mqttBackoffMs * 2, MAX_BACKOFF_MS);
    }
  }
}

void failsafeTask() {
  if (estopLatched) {
    hardStopMotors();
    return;
  }

  if (armed && (millis() - lastCmdMs > CMD_TIMEOUT_MS)) {
    disarmSession("command_timeout");
    Serial.println("[SAFE] Command timeout! Motors stopped & disarmed.");
    publishTelemetry();
  }
}

void motorRampTask() {
  unsigned long now = millis();
  if (now - lastRampMs < RAMP_INTERVAL_MS) return;
  lastRampMs = now;

  if (estopLatched || !armed || failsafeActive) {
    if (currentLeftPwm != 0 || currentRightPwm != 0) {
      hardStopMotors();
    }
    return;
  }

  currentLeftPwm = rampChannel(currentLeftPwm, targetLeftPwm, leftZeroHoldUntil);
  currentRightPwm = rampChannel(currentRightPwm, targetRightPwm, rightZeroHoldUntil);
  applyMotorOutputs(currentLeftPwm, currentRightPwm);
}

void telemetryTask() {
  if (!mqtt.connected()) return;
  unsigned long now = millis();
  unsigned long interval = armed ? TELEMETRY_ARMED_MS : TELEMETRY_IDLE_MS;
  if (now - lastTelemetryMs >= interval) {
    lastTelemetryMs = now;
    publishTelemetry();
  }
}

// ===================== 10. SETUP & LOOP ============================
void setup() {
  Serial.begin(115200);

  pinMode(ENA_PIN, OUTPUT);
  pinMode(IN1_PIN, OUTPUT);
  pinMode(IN2_PIN, OUTPUT);
  pinMode(IN3_PIN, OUTPUT);
  pinMode(IN4_PIN, OUTPUT);
  pinMode(ENB_PIN, OUTPUT);
  hardStopMotors();

  String base = "rover/" + String(CAR_ID);
  topicCmd          = base + "/cmd";
  topicSafety       = base + "/safety";
  topicTelemetry    = base + "/telemetry";
  topicAck          = base + "/ack";
  topicPresence     = base + "/presence";
  topicCtrlPresence = base + "/controller/presence";

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);

  netClient.setCACert(ROOT_CA);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(10);

  Serial.println("[BOOT] Rover Motion Firmware Initialized (Disarmed).");
}

void loop() {
  wifiTask();
  mqttTask();
  failsafeTask();
  motorRampTask();
  telemetryTask();
}
