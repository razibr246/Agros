// Agros Field Station — Parametric Enclosure Concept (OpenSCAD)
// Status: DESIGN CONCEPT ONLY (27 Dec 2026). NOT fabricated, NOT waterproof-rated, NOT wind-load tested.
// Safety: Sized for a factory-made protected battery pack + ESP32 DevKitC + LoRa board (NO loose lithium cells).
// All cable glands exit through the bottom face only to preserve drip-loop rain shedding.

$fn = 48;

// Outer envelope (mm)
inner_w = 110;
inner_d = 140;
inner_h = 62;
wall    = 3.2;
corner_r = 6;
lip_h   = 5;
lid_h   = 10;
overhang = 4;

// Hardware & gland parameters (mm)
m3_hole_d   = 3.2;
boss_od     = 9.0;
gland_d     = 12.5; // PG7 cable gland clearance (verify part datasheet before cutting)
gland_count = 3;    // RS485 soil probe, 30 cm probe + DS18B20, solar panel input
antenna_d   = 6.5;  // SMA bulkhead clearance (433 MHz — check BTRC licensing before outdoor TX)
mast_d      = 40;   // nominal 40 mm mast clamp saddle

outer_w = inner_w + 2 * wall;
outer_d = inner_d + 2 * wall;
outer_h = inner_h + wall;

module rounded_box(w, d, h, r) {
  hull() {
    for (x = [r, w - r], y = [r, d - r])
      translate([x, y, 0]) cylinder(r = r, h = h);
  }
}

module corner_boss(x, y, h) {
  translate([x, y, wall])
    difference() {
      cylinder(d = boss_od, h = h);
      translate([0, 0, -0.5]) cylinder(d = m3_hole_d, h = h + 1);
    }
}

module enclosure_body() {
  difference() {
    union() {
      // Main rain-shedding shell
      rounded_box(outer_w, outer_d, outer_h, corner_r);
      // Rear mast-clamp saddle (for U-bolt mounting)
      translate([outer_w / 2 - 22, outer_d / 2 - 14, -8])
        difference() {
          cube([44, 28, 10]);
          translate([22, 14, -mast_d / 2 - 1])
            rotate([90, 0, 0])
              cylinder(d = mast_d, h = 34, center = true);
        }
    }
    // Interior cavity
    translate([wall, wall, wall])
      rounded_box(inner_w, inner_d, inner_h + 1, max(1, corner_r - wall));
    // Bottom-edge cable gland holes (y = 0 points down when mounted vertically on the mast; drip-loop path)
    for (i = [0 : gland_count - 1]) {
      gx = outer_w / 2 + (i - (gland_count - 1) / 2) * 28;
      translate([gx, -0.5, wall + 18])
        rotate([-90, 0, 0])
          cylinder(d = gland_d, h = wall + 2);
    }
    // Side SMA bulkhead hole near top (away from rain pooling)
    translate([outer_w - wall - 1, outer_d - 28, outer_h - 16])
      rotate([0, 90, 0])
        cylinder(d = antenna_d, h = wall + 3);
    // Two drain/breather micro-ports on the bottom wall (add hydrophobic membrane before outdoor use)
    for (dx = [24, outer_w - 24])
      translate([dx, outer_d - 16, -0.5])
        cylinder(d = 3.0, h = wall + 1);
  }
  // Four M3 corner bosses for lid fasteners
  for (bx = [wall + boss_od / 2 + 1, outer_w - wall - boss_od / 2 - 1],
       by = [wall + boss_od / 2 + 1, outer_d - wall - boss_od / 2 - 1])
    corner_boss(bx, by, inner_h - 1);
  // Sealed-pack retaining ribs (keeps protected pack off the bottom wall)
  for (rx = [26, outer_w - 30])
    translate([rx, 24, wall]) cube([4, 92, 5]);
}

module enclosure_lid() {
  translate([outer_w + 18, 0, 0]) {
    difference() {
      union() {
        // Overhanging rain cap
        rounded_box(outer_w + 2 * overhang, outer_d + 2 * overhang, lid_h, corner_r + 2);
        // Inner gasket lip
        translate([overhang + wall + 0.35, overhang + wall + 0.35, lid_h])
          rounded_box(inner_w - 0.7, inner_d - 0.7, lip_h, max(1, corner_r - wall));
      }
      // Hollow inner lip cavity
      translate([overhang + wall + 3.0, overhang + wall + 3.0, lid_h - 0.5])
        rounded_box(inner_w - 6.0, inner_d - 6.0, lip_h + 1.5, 2);
      // Four M3 lid fastener holes
      for (bx = [overhang + wall + boss_od / 2 + 1, overhang + outer_w - wall - boss_od / 2 - 1],
           by = [overhang + wall + boss_od / 2 + 1, overhang + outer_d - wall - boss_od / 2 - 1])
        translate([bx, by, -0.5]) cylinder(d = m3_hole_d, h = lid_h + lip_h + 2);
    }
  }
}

enclosure_body();
enclosure_lid();
