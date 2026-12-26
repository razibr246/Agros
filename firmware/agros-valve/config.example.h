// Copy to config.h (git-ignored) and fill in. Never commit config.h.
#pragma once
#define DEVICE_ID         "AGR-V001"
#define DEVICE_KEY_HEX    ""   // 64 hex chars: openssl rand -hex 32
#define MAX_VALVE_MINUTES 120  // hard upper limit matching src/engine/fieldDevices.js
#define LINK_TIMEOUT_S    180  // close automatically if link goes quiet for 3 minutes
#define MOUNT_CM          30   // ultrasonic sensor height above soil surface (cm)
#define TARGET_WATER_CM   5    // close automatically when standing water reaches this depth (cm)
