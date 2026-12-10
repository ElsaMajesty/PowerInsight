# 01-map · Nodes and units

Builds the node and unit inventory for Shaanxi and exports per-node price curves.

## Output
`map_nodes.json` — 37 nodes (220/330/750 kV, 10 cities, 3 regions), each with coordinates, congestion flag and a 96-point day-ahead/real-time curve.

## Entry points
```bash
python3 src/export_nodes.py --date 2026-12-02 --out ../../data/map_nodes.json
```

## Fields consumed by the app
`name, voltage, city, region, lng, lat, congested, avgDa, avgRt, maxPrice, minPrice, curve[]`.

`unit_type` values: Coal, CHP, CFB, Gas, Biomass, Wind, Solar, Hydro.
