# Validation checklist

Documentation review: 10 December 2026.

| Check | Status |
|---|---|
| Public repository and source files accessible | Reviewed |
| Published controller accessible | Reviewed; appears to be legacy interface |
| GPIO mapping agrees with firmware | Reviewed |
| Firmware compilation on target board | Not run |
| Broker authentication / certificate verification | Not run |
| Cross-network end-to-end operation | Not run |
| Invalid / stale / duplicate commands rejected | Not run |
| Session ownership and retained command handling | Not run |
| Disconnect / emergency stop response | Not run |
| Motor ramp and PWM bounds | Not run |
| Browser permission and orientation handling | Not run |
| Hardware and current limits | Not inspected |

Record the Git revision, target board, Arduino core, browser, broker configuration (without secrets), expected result and observed result for each test. Use simulation and a supervised stationary setup with wheels clear of the surface. Do not mark tests as passing based on code inspection alone.

## Source references
- https://github.com/siddraut-exe/motion-integrated-rover
- https://github.com/siddraut-exe/motion-integrated-rover/blob/main/esp32_rover_car.ino
- https://github.com/siddraut-exe/motion-integrated-rover/blob/main/app.js
- https://rover-online-integration.netlify.app/
