# Rover Motion v1.0.0-alpha

**Proposed title:** Rover Motion — Initial Alpha

An experimental browser-to-ESP32 robotics controller combining smartphone orientation, MQTT messaging and variable motor output. The current repository source includes a telemetry dashboard, TLS-capable connection configuration, session-based arming, PWM ramping and fail-safe logic.

## Highlights
- Smartphone motion input and simulation
- Browser-based IoT dashboard
- ESP32 / L298N firmware and hardware reference
- Device status, acknowledgements and connection diagnostics
- Documentation, architecture diagrams and security policy

## Known limitations
This is a pre-release, not production-ready software. Firmware compilation, live broker integration, motor behavior and safety timing are unverified. The public hosted page appeared to expose an earlier interface during the documentation review. Match web and firmware revisions and use simulation until the relevant validation gates are complete.

## Publishing
Review the proposed MIT license and ownership, commit the documentation, then create tag `v1.0.0-alpha` on the intended source revision in GitHub Releases. Mark it as a pre-release. Do not attach unverified binaries or claim a successful hardware demo.
