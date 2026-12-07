# AriaScenes in Braindance

The Room Investigator's AriaScenes panel opens real Project Aria captures alongside the existing local capture tools. Choose a scene to load a bounded sample of measured SLAM points and its closed-loop device trajectory. RGB preview video starts only when requested. The Cloudflare workflow switches source and prepared-preview links to `https://braindance-data.adnanwahab.com` after complete verified receipts pass validation. These points are sparse geometry, not a trained Gaussian-splat reconstruction. The device trajectory and RGB preview use an approximate playback alignment; they do not establish calibrated RGB camera poses.

The source is Meta Reality Labs Research's [AriaScenes / Photoreal Scene Reconstruction project](https://github.com/facebookresearch/egocentric_splats), release v0.2, from the supplied `AriaScenes_download_urls.json`. The previews filter and sample the original point data, downsample the trajectory, and retain source filenames, byte counts and SHA-1 values in the catalog.

## Does it fit in 10 GB?

The complete supplied manifest contains **133,175,851,568 bytes: 133.18 GB or 124.03 GiB**, before unpacking. Its 12 scenes each have seven downloadable assets, for 84 listed files.

| Asset group | Files | Bytes | GB |
| --- | ---: | ---: | ---: |
| Original VRS recordings | 12 | 108,414,158,135 | 108.414 |
| RGB preview videos | 12 | 17,976,700,569 | 17.977 |
| MPS artifact bundles | 12 | 3,392,498,100 | 3.392 |
| MPS point archives | 12 | 3,075,352,551 | 3.075 |
| MPS trajectory archives | 12 | 314,851,890 | 0.315 |
| MPS calibration archives | 12 | 2,281,375 | 0.002 |
| MPS summary archives | 12 | 8,948 | <0.001 |
| **All listed downloads** | **84** | **133,175,851,568** | **133.176** |

These are the manifest's download sizes. ZIP extraction, reconstruction intermediates and trained models require additional space. The total counts every listed download, including the MPS artifact bundles; it does not assume those bundles contain data distinct from the separately listed MPS archives.

**10 GB is sufficient for the compact viewer workflow, but not for all originals or even all RGB preview videos.** At the default 60,000 points per scene, all 12 point previews occupy at most 8.64 MB, plus the sampled trajectory JSON and catalog. Preparation downloads the 3.39 GB of point and trajectory archives cumulatively, stages one archive at a time, reads CSV/gzip members without extracting them to disk, and deletes each successfully converted archive. It checks free space before staging and verifies the declared byte count and SHA-1 before parsing. It never downloads VRS recordings or RGB videos.

The 36 prepared v0.2 point, trajectory and provenance artifacts total **16,875,383 bytes (16.88 MB)**. The small catalog index is separate; its size changes when delivery URLs and storage provenance are published. Each scene contains 60,000 displayed points. Case exports retain that scene's prepared geometry, trajectory, original asset checksums and user clues; they do not bundle the remote RGB video or VRS recording.

The Bun cloud migration streams the full originals through one 64 MiB part at a time without staging source files on disk, so the transfer also fits within the available local storage.

The scenes are Sunroom, Microkitchen, Bike Shop, Livingroom, Multifloor, Plant Hallway, Steakhouse Patio, Open Hallway, Restaurant Patio, Library, Pop Up Shop and Garden.

## Prepare or refresh the data

From the repository root, create or refresh the small catalog without downloading scene archives:

```sh
python3 scripts/prepare-aria-scenes.py \
  --manifest /path/to/AriaScenes_download_urls.json
```

Prepare all point and trajectory previews:

```sh
python3 scripts/prepare-aria-scenes.py \
  --manifest /path/to/AriaScenes_download_urls.json \
  --prepare
```

The default output is `public/braindance/data/`. `--scenes sunroom livingroom` limits preparation to selected scenes while keeping every scene in the catalog. `--max-points 30000` lowers each point-preview cap. `--cache /path/to/staging` selects a staging directory; the default uses a temporary directory. A repeat run reuses previews whose source checksums and preparation settings still match.

Upstream download URLs can expire while preparing or mirroring data. Obtain a fresh manifest to resume that work; matching source checksums allow prepared previews and verified cloud objects to be reused. Published Cloudflare links serve the copied objects independently of the upstream download URLs. After regenerating the local catalog, republish it with the Bun workflow and complete source/preview receipts before deploying its delivery links.

After editing the viewer HTML, run `bun scripts/sync-braindance.mjs` to update the museum entry. Start `bun run dev`, then open `/visualizations/braindance-room-investigator.html?aria=sunroom`.

## Cloudflare R2 storage and publication

The cloud workflow uses the `braindance-aria-scenes` R2 bucket and the approved delivery origin `https://braindance-data.adnanwahab.com`. Complete publication covers **84 originals plus 36 prepared artifacts: 120 objects totaling 133,192,726,951 bytes**. The catalog index stays with the viewer and is excluded from that object total.

Cloud migration, checksum verification and publication use Bun. Follow the [Cloudflare R2 runbook](braindance-cloudflare-r2.md) for account setup, scoped credentials, transfers and public delivery checks. The existing Python helper above remains the tool for generating compact spatial previews from the original MPS archives.

Once the complete original and preview receipts are verified, preview the catalog update:

```sh
bun scripts/publish-aria-r2-catalog.ts \
  --manifest /path/to/AriaScenes_download_urls.json \
  --receipt .aria-cache/r2-mirror-receipt.json \
  --previews-receipt .aria-cache/r2-previews-receipt.json \
  --base-url https://braindance-data.adnanwahab.com --dry-run
```

The publisher validates all 84 source objects against the manifest and all 36 prepared artifacts against their local checksums before switching either set of links. Replace `--dry-run` with `--execute` after those checks pass, then deploy the viewer and run the runbook's public delivery verification. R2 access keys stay in the transfer environment; the published catalog contains object URLs and provenance.
