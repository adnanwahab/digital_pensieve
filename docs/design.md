# Museum links and collection

The museum entry point remains `/`. A work is identified by its exact path relative to `public/visualizations`, carried in the `painting` query parameter. For example `/?painting=Giza%20in%20Particles.html`. URL APIs decode the query once; direct exhibit URLs encode each path segment.

Opening a valid link displays the exhibit in an accessible native dialog, with Copy Link, Open Full Screen and Return to museum. The WebGL hall independently moves to the corresponding painting. This separates essential exhibit access from 3D renderer availability. Invalid identifiers never become iframe URLs; they show a message and link to the gallery.

`/gallery.html` discovers the same recursively scanned `/api/visualizations` collection as the hall, refreshes on demand and every visible minute, and provides text search, category filters, category counts and filtered/total counts. Categories are explicitly inferred; thumbnails for HTML works are explicitly illustrations. Image works use native lazy thumbnails. Hundreds of live previews must not run on the gallery page.

Every painting frame and gallery card provides permanent museum sharing and a direct full-window exhibit link. Open Full Screen opens the standalone exhibit in a new tab, preserving museum state; it does not force browser fullscreen mode.

Support files do not enter the painting catalog. New standalone HTML or image files, including nested files, automatically enter the collection without editing UI inventories. Filenames are public durable identifiers and must be preserved or compatibility routes retained when renaming.
