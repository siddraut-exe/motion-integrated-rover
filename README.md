<div align="center">
  <img src="assets/banner.svg" alt="Rover Motion — Internet-connected robotics" width="100%">

  # Rover Motion
  **Smartphone motion control for an internet-connected ESP32 rover**

  ![ESP32](https://img.shields.io/badge/ESP32-embedded-32383E?logo=espressif&logoColor=white)
  ![MQTT](https://img.shields.io/badge/MQTT-IoT-660066)
  ![JavaScript](https://img.shields.io/badge/JavaScript-web-F7DF1E?logo=javascript&logoColor=black)
  ![License](https://img.shields.io/badge/license-MIT-blue)
  ![Status](https://img.shields.io/badge/status-alpha-orange)

  [Live controller](https://rover-online-integration.netlify.app/) · [Hardware](docs/HARDWARE.md) · [Security](SECURITY.md) · [Release notes](RELEASE_NOTES.md)
</div>

## Overview

Rover Motion connects smartphone orientation input to a four-wheel educational robot. A browser-based interface translates pitch and roll into movement requests, with MQTT carrying messages between the controller and an ESP32. The ESP32 drives an L298N dual-channel motor driver. The controller and device need not share the same local network.

The project explores embedded programming, web interfaces, IoT communication and human–machine interaction without requiring a dedicated mobile application.

## Features

| Capability | Purpose |
| --- | --- |
| Motion control | Orientation-based direction and variable PWM |
| Sensor tuning | Neutral calibration, deadzone, sensitivity and filtering |
| Simulation | Explore the interface without moving physical hardware |
| Broker connection | MQTT over WebSockets in the browser; TLS-capable ESP32 client |
| Session control | Pairing PIN, arming and command sequence handling |
| Hardware telemetry | Device presence, RSSI, uptime, PWM and acknowledgements |
| Motor transitions | PWM ramping and zero-cross reversal handling |
| Safety logic | Latched emergency stop, disarming and command timeout |
| Reconnection | Scheduled retries and connection backoff |

These are source-level capabilities of the GitHub main branch inspected on 10 December 2026; they are not a certification or a record of successful hardware tests. The public Netlify page inspected that day still exposed the earlier controller. Verify the deployed revision before using it with newer firmware.

## System architecture

![Architecture diagram](assets/architecture.svg)

## Concept demonstration

![Illustrated motion control sequence](assets/demo.gif)

*Illustration only — not footage, a website screenshot or measured telemetry.*

## Project structure

```text
motion-integrated-rover/
├── index.html              # Browser interface
├── styles.css              # Interface styles
├── app.js                  # Sensors, controller and MQTT logic
├── esp32_rover_car.ino      # Embedded firmware
├── assets/                 # Documentation visuals
├── docs/                   # Hardware and verification notes
├── README.md
├── LICENSE
├── SECURITY.md
├── CHANGELOG.md
└── RELEASE_NOTES.md
```

## Hardware and software

ESP32 development board, L298N dual H-bridge, four small TT DC motors, suitable supervised educational rover chassis, and a compatible smartphone browser. The firmware uses Arduino C++ with the ESP32 Arduino core and PubSubClient. The web application uses HTML, CSS, JavaScript, browser orientation events and MQTT.js.

See [hardware signal reference](docs/HARDWARE.md) and [verification checklist](docs/VALIDATION.md). For safety, use simulation first; keep any physical demonstration supervised, stationary and in a controlled area. The web stop is not a substitute for an independent physical cutoff.

## Security and limitations

- The earlier public-broker implementation has no meaningful command authentication. Do not operate hardware using that deployment.
- The newer branch contains broker authentication and TLS support, but configuration and actual certificate validation must be verified.
- Placeholder secrets and example pairing values must never be used as production credentials. Restrict broker permissions per device and controller; keep secrets out of Git.
- Browser sensor support, network responsiveness, electrical suitability and stopping behavior are not independently verified.
- PWM is a commanded electrical duty-cycle value, not a measured wheel speed.

Read [SECURITY.md](SECURITY.md) before enabling physical control.

## Roadmap

- Align the hosted deployment with the current source revision.
- Verify compilation, encrypted connections, authorization and session handling.
- Add automated protocol tests and supervised bench-test evidence.
- Capture authentic interface screenshots and a hardware demonstration.
- Improve diagnostics and documentation as the project evolves.

## Contributing and license

Issues and focused pull requests are welcome. Describe the revision, expected behavior, reproduction steps and test evidence; remove credentials and device secrets from logs.

MIT — see [LICENSE](LICENSE). The project is an experimental educational prototype.

**Maintainer:** [siddraut-exe](https://github.com/siddraut-exe)
