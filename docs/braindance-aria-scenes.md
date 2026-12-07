# AriaScenes in Braindance

The Room Investigator's AriaScenes panel opens real Project Aria captures alongside the existing local capture tools. Choose a scene to load a bounded sample of measured SLAM points and its closed-loop device trajectory. RGB preview video streams from the source only when requested. These points are sparse geometry, not a trained Gaussian-splat reconstruction. The device trajectory and RGB preview use an approximate playback alignment; they do not establish calibrated RGB camera poses.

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

The prepared v0.2 catalog, point previews, trajectory samples and provenance metadata total **16,926,142 bytes (16.93 MB)**. Each scene contains 60,000 displayed points. Case exports retain that scene's prepared geometry, trajectory, original asset checksums and user clues; they do not bundle the remote RGB video or VRS recording.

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

Source URLs are supplied download links, not permanent storage. If they expire, obtain a fresh manifest and rerun the catalog command; matching prepared previews are retained. The viewer can continue opening its prepared point clouds when source video is unavailable.

After editing the viewer HTML, run `node scripts/sync-braindance.mjs` to update the museum entry. Start `bun run dev`, then open `/visualizations/braindance-room-investigator.html`.

## When to use S3

Use S3 or equivalent object storage if the project should retain the full originals and serve durable video URLs. Keep those large objects outside the application image and repository. The compact viewer does not require a new bucket.

For an existing HTTPS S3/CDN mirror, place each original at `BASE/SCENE_ID/FILENAME`, then rewrite catalog asset links:

```sh
python3 scripts/prepare-aria-scenes.py \
  --manifest /path/to/AriaScenes_download_urls.json \
  --asset-base-url https://assets.example.com/aria-scenes/v0.2
```

This option only changes links; it creates no bucket and uploads no files. Configure the serving endpoint to return the correct content types and support video byte-range requests. S3 supports [`GetObject` range requests](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html). If browser JavaScript fetches assets across origins, allow the viewer's origin and `GET`/`HEAD` with the required request headers in the [S3 CORS configuration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/cors.html). CORS does not grant object access: retain the access policy appropriate to the dataset and use an authorized delivery endpoint when needed. AWS credentials do not belong in the browser catalog.
