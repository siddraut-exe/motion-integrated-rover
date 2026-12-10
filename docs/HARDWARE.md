# Hardware signal reference

The diagram reflects the GPIO mapping in the inspected ESP32 firmware and the published setup guide. It is a logical signal diagram, not a complete electrical or power schematic.

![ESP32 to L298N signal diagram](../assets/wiring.svg)

| ESP32 | L298N | Function |
|---|---|---|
| GPIO 25 | ENA | Left channel PWM |
| GPIO 26 | IN1 | Left direction A |
| GPIO 27 | IN2 | Left direction B |
| GPIO 14 | IN3 | Right direction A |
| GPIO 13 | IN4 | Right direction B |
| GPIO 32 | ENB | Right channel PWM |
| GND | GND | Shared signal reference |

The firmware expects independent PWM enable inputs. Have an instructor verify module jumper settings, motor current requirements, power supply suitability, polarity and grounding before energizing any circuit. Motor power distribution and battery wiring are intentionally not shown. Four motors can exceed the rating of some L298N modules, especially during startup or stall.

Use simulation and supervised stationary bench checks before any movement. Never use a web-based emergency stop as the only cutoff.
