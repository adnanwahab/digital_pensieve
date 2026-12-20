# Original penthouse assets

These five reusable GLB 2.0 assets are authored from the control surfaces in
`scripts/braindance/generate-penthouse-assets.py`. They contain original meshes
and embedded 256 × 256 procedural color and normal maps. No source-game files,
photographs, scans, private media or downloaded asset packs are included.
Geometry and maps are released under CC0-1.0; see `LICENSE.txt`.

Rebuild from the repository root with Python 3 and no additional packages:

```sh
python3 scripts/braindance/generate-penthouse-assets.py
python3 scripts/braindance/generate-penthouse-assets.py --only lounge-chair
```

The optional subset command preserves entries for the other existing GLBs.
Generation is deterministic: random texture noise has a fixed seed, all mesh
controls are in the source, and the manifest records SHA-256, byte size, bounds,
vertex and triangle counts. Paths in the manifest are local root-relative URLs.
Each GLB is self-contained, with no external texture or network dependency.

All assets use meters, right-handed Y-up coordinates, front +Z, and a ground
pivot centered within their X/Z bounds. `dimensions_m` and `bounds_m` in the
manifest describe the generated geometry rather than a nominal bounding box.
Scene instances may be scaled; the same upholstered seat is used twice.
Geometry is merged by material to limit draw calls. Original component names
remain in the glTF `extras.originalComponents` metadata for inspection.

The seat has a continuous upholstered shell, swept arms, individual rounded
cushions, welt piping, an original woven throw and bronze/walnut supports. The
table has a beveled stone top, a recessed metal reveal, swept supports and a
walnut tray. The window has distinct structural extrusions, gaskets, trim and
transparent blue-tinted panes with no opaque background. The decor includes
fluted doors, inset panels, pulls, separate page blocks, a hollow ceramic vase,
curved leaves and an open bronze bowl.

The adult has a sculpted jaw/skull/nose/cheek profile, ears, eye and lid details,
separate fingers, a fitted jacket with rolled lapels and pocket welts, shaped
sleeves, trouser folds and laced shoes. It is a static, generic original figure,
not a scanned person or a rigged production character. Materials and facial
detail are an authored approximation. These props improve silhouettes and
surface detail; they do not establish a photographic or pixel-exact match to
any game scene. Browser render evidence and scene-level limitations belong in
the project QA report.
