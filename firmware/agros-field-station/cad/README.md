# Field station enclosure (OpenSCAD concept)

**Status (27 December 2026): parametric source only — NOT compiled, NOT rendered, NOT fabricated, and NOT tested for waterproofing, UV or wind load.**

`field_station_enclosure.scad` defines a two-part outdoor shell for [`firmware/agros-field-station`](../):
- **Interior cavity:** 110 × 140 × 62 mm (3.2 mm wall, 6 mm corner radius) with raised ribs for a **factory-made protected battery pack** (no loose lithium cell bay).
- **Bottom-only PG7 cable glands (3×, 12.5 mm):** RS485 soil probe, 30 cm probe + DS18B20, solar input — preserves drip-loop rain shedding.
- **Side SMA bulkhead hole (6.5 mm):** 433 MHz antenna (confirm BTRC licensing before outdoor transmission).
- **Rear mast-clamp saddle:** nominal 40 mm mast.
- **Overhanging rain cap lid:** 4 mm overhang, inner gasket lip, 4× M3 corner fastener holes.

Compile locally once OpenSCAD is installed:
```bash
openscad -o field_station_enclosure.stl field_station_enclosure.scad
```
*(In this session's `cad_cad` MCP check on 27 Dec 2026, `openscad` was not installed on the host, so no `.STL` or render is claimed.)*
