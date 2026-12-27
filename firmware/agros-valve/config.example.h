// Copy to config.h (git-ignored) and fill in. Never commit config.h.
#pragma once
#define DEVICE_ID         "AGR-V001"
#define DEVICE_KEY_HEX    ""   // 64 hex chars: openssl rand -hex 32
#define MAX_VALVE_MINUTES 120  // hard upper limit matching src/engine/fieldDevices.js
#define LINK_TIMEOUT_S    180  // close automatically if link goes quiet for 3 minutes
#define MOUNT_CM          30   // ultrasonic sensor height above soil surface (cm)
// Measure on the built gate: run it empty, note the current, and set the limit a little above it, so that the closing push
// stays under the 300 N the 3D design was tested for. At 0 the motor never turns.
#define CURRENT_LIMIT_MA  0
#define SENSE_MV_PER_A    1000   // from the motor driver's datasheet
#define MAX_TRAVEL_S      45     // about 29 s is expected: 97 mm at 2 mm a turn and about 100 turns a minute (calculated)
// The ESP32 reads voltage only roughly (the simulator reads about 0.14 V high): compare with a multimeter at the battery
// and change the divider until they agree.
#define BATTERY_DIVIDER   11.0f  // 100k over 10k
#define BATTERY_LOW_V     12.0f  // assumption: take it from the battery pack's datasheet
#define TARGET_WATER_CM   5    // close automatically when standing water reaches this depth (cm)
