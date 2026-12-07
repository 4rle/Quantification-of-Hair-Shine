# 毛髪の艶 · RGB解析

## Cloudflare にデプロイ

`dist/` に静的サイト一式があります。画像処理やDNGの現像はブラウザー内で実行します。

| 設定 | Cloudflare Workers | Cloudflare Pages |
| --- | --- | --- |
| Git ブランチ | `main` | `main` |
| ルートディレクトリ | リポジトリ直下 | リポジトリ直下 |
| ビルドコマンド | 空欄 | `exit 0` |
| デプロイコマンド | `npx --yes wrangler@4.171.0 deploy` | Pages が実行 |
| 静的ファイル | `wrangler.jsonc` の `assets.directory` | `dist` |

ローカルでアプリを確認する場合は `python3 -m http.server 8000 -d dist` を実行し、
`http://localhost:8000` を開きます。Node.js の回帰テストは `node --test tests/*.test.cjs` です。

測定記録はブラウザーがドメインごとに保存します。既存のサイトの記録は、そちらでCSVに書き出せます。

Buildless, browser-local image analysis. Serve `dist/`; no externally hosted scripts,
analytics or image upload endpoint. The DNG decoder is vendored locally.

## Design

Image-first editor on a white surface, with channel previews below the image and
measurements alongside it. The image, editable ROI outlines, and current B/R
measurements stay visible together. Secondary settings use a disclosure; history
and methodological details use dialogs. Narrow portrait screens stack the panel;
short landscape screens scroll the panel independently.

## Calculation

`Lph = mean(B in highlight) / mean(R in adjoining dark region)`.
Ordinary images use full-resolution, browser-decoded sRGB uint8 pixels; DNG uses
developed RGB16 on the same 0–255 scale (see below). Display
resizing and channel visualization never change the measurement source. Values
are encoded RGB signals, not linear radiance. The default exclusion rule omits
pixels with any channel >=250 or all channels <=5. Alpha <250 is always omitted.
Zero denominators, insufficient valid pixels, and overlapping ROIs cannot be
recorded. SD in state summaries is the sample SD across distinct image records.

Automatic detection now uses CIELAB L* and C*ab vertical row profiles through
`profile.js`, with the same computation exposed in the D1 tab (see below).
It never optimizes the eventual B/R ratio. Hair, skin and background are not
classified: the user must restrict the hair area, inspect and confirm the result.
Manual dragging, freehand drawing and numeric ROI adjustments remain available.

The shape selector provides a freehand lasso for the search area, H and D.
Choose a target/shape, then explicitly enable Draw. A tap or less than 5 CSS px
of motion leaves the previous region intact. Draw a closed outline and release
to commit; the editor returns to Pan after each commit. Move/resize and numeric
bounds transform the vertices together. Means, exclusions, valid counts and
overlap checks use pixel centers inside the even-odd polygon, excluding its
bounding-box margin. Freehand areas also constrain automatic candidates and D1.

The viewport has independent Pan, ROI-adjustment and Draw modes. Navigation is
the default, and selecting a target/shape never arms drawing. Plus/minus, a
slider and wheel zoom around the view center/cursor from fit (100%) to 1600%.
The image can be panned by dragging, using arrow keys, holding Space, or with
the middle mouse button. Two pointers always navigate: a second pointer rolls
back any in-progress edit before starting a midpoint-anchored pinch/pan. After
one finger lifts, editing stays blocked until all fingers lift. Fit recenters
the image. Focus view enlarges the workspace without the browser fullscreen API.
Undo/redo stores the last 20 committed ROI states, including confirmation and
D1 provenance; a new image clears this history. View transformations never
touch the measurement source or exported original-coordinate geometry.

Source: https://www.jstage.jst.go.jp/article/sccj1979/25/4/25_4_215/_article/-char/ja

## Persistence and exports

Images stay in memory; localStorage stores measurement records and ROI metadata
only. CSV contains unrounded values, valid/excluded counts, original coordinates,
and the source-file SHA-256. State + file checksum prevents duplicate image
records. PNG channel exports preserve source dimensions and channel values.
Annotated PNG and analysis JSON capture ROI choices. The synthetic sample is
flagged in exports and segregated in state summaries.
The annotated PNG offers a standard image-part long edge of up to 2400px, or
original resolution, and adds a white
results footer containing Lph (6 decimals), mean B and mean R (4 decimals), valid
pixel counts, selection status, source precision and filename. The H/D outlines
also carry their means. Narrow images are centered in a minimum 720px-wide canvas;
only the exported illustration is resampled in standard mode. Measurements
remain on the original full-precision samples. JSON and CSV retain unrounded values and
the polygon vertices. Summary groups distinguish rectangular and freehand ROIs.

## Verification

Run `node tests/analysis.test.cjs`, `node tests/regions.test.cjs` and
`node --check dist/app.js`.
Tests cover known means/ratio, exclusions, alpha, zero denominators, ROI overlap
and bounds, channel pixels, sample SD, detection scope, uniform images, and
SHA-256 against Node's implementation.

Browser QA covered sample detection, manual ROI drawing, B-channel grayscale
without changed measurements, original-pixel coordinate entry, confirmation
invalidation, record persistence and summaries, and CSV/PNG/JSON exports. A
600x400 fixture with B=140 and R=50 returned exactly Lph=2.8. Downloaded CSV,
JSON, annotated PNG dimensions, and channel PNG pixels were inspected.
Freehand QA covered drag-to-release commitment,
confirmation, and annotated PNG/JSON exports. The downloaded PNG's Lph, B and R
labels matched its unrounded JSON results. Geometry tests cover interior-only
statistics, disjoint polygons with overlapping boxes, transforms, clipping,
self-crossing outlines, D1 masks, RGB16 samples and annotation layout/formatting.

This verifies implementation behavior; photographic repeatability and agreement
with human luster judgments require the proposed experiment.

## D1 profile tab

The default and automatic detector are `lab-d65-profile-intersection-v2`.
Encoded sRGB is inverse-transferred to linear RGB, converted to XYZ and to
CIELAB relative to D65/2 degree white (0.95047, 1, 1.08883). No D50 adaptation
is performed: these are explicitly Lab D65 values, not CSS `lab()`. Per-pixel
L*, a*, b* and C*ab = hypot(a*,b*) are averaged in each original image row.
C* is mean pixel chroma, not chroma of the mean a*/b*. Sixteen-bit DNG data are
used before rounding. The original RGB B/R measurement is unchanged.

Defaults: 9-row centered moving average; baseline = median row L* in the bottom
20% of the selected region. Local peaks with >=50% of the largest amplitude
and >=5 L* contrast are ranked by amplitude + 0.5*(baselineC - peakC).
H is the contiguous interval around the selected peak with L* >=90% amplitude
and C* <= peakC + max(1, 0.25*(baselineC - peakC)). Both lightness and chroma
therefore affect selection, including competing peaks of similar lightness.
D1 uses a least-squares line through the descending 75%-25% amplitude segment;
the baseline intersection is rounded up (1e-7 px floating-point tolerance).
D1 is 40 original rows by default, never silently shortened. The tab allows
manual height, baseline, fit and boundary adjustments. C* separation <1 between
H and D1 produces a warning, as does poor linear fit or a non-flat baseline.
Full-resolution freehand masks are respected at every stage.

The 1992 paper (pp.216-217, Fig.2) uses a non-contact colorimeter to characterize
H/M/D with L* and C*; it chooses H on screen, and defines M/D from the luminance
curve extension and baseline. It does NOT prescribe a Lab auto-classifier,
these thresholds, or this sRGB conversion. This implementation is a documented
extension, not exact replication or calibrated colorimetry. The optional
`legacy-y` mode retains the previous 0.30R+0.59G+0.11B profile and thresholds
for old-measurement comparisons. Do not pool it with Lab detections.

Conversion references: https://www.w3.org/Graphics/Color/srgb and
https://www.w3.org/TR/css-color-4/#color-conversion-code (CIELAB formula;
our reference white is D65 rather than that document's CSS Lab D50).

The normal RGB view and D1 view share the image and measured ROIs. JSON exports
retain the full profile at application time, coefficients, original-coordinate
ROIs, exact intersection, selected boundary and override flag. Stored history
omits full profile arrays to limit localStorage usage, but retains all fit
metadata. Measurement CSV adds these parameters; curve CSV exports every source
row. Summary groups distinguish selection method, exclusions, D1 height and
smoothing width to avoid mixing different methods.

Run `node tests/lab.test.cjs` for D65 reference colours, per-pixel chroma,
competing coloured peaks, Lab D1 geometry, 16-bit precision, masks, unchanged
B/R and CSV provenance. Run `node tests/profile.test.cjs` for the known descending-ramp intersection,
40-row region, baseline, manual overrides, masks, bounds and failure guards.
Browser QA also checked synthetic-sample detection, application, manual boundary
adjustment, tab-state preservation, confirmation, recording, full JSON and the
620-row source-coordinate curve CSV.

## DNG input

DNG is developed entirely in a disposable module Web Worker using the vendored
FlashRaw 0.1.0 single-threaded WASM build (MIT OR Apache-2.0). SIMD and scalar
binaries, plus the lazily loaded JPEG XL DNG binary, are served from this Site.
No image bytes go to a server or external CDN. Embedded previews are never used
as a replacement for sensor decoding. Corrupt/incomplete frames are rejected.

The pipeline is fixed: sensor decode, default crop, bilinear demosaic, recorded
as-shot WB, camera-to-sRGB conversion, exposure 0 EV, black point 0, white point
1, radiometric DNG opcodes enabled, sRGB-encoded 16-bit RGB with orientation
applied. No image-dependent auto-brightening or image-based WB re-estimation is
requested. Camera WB must still be fixed during comparative photography.
This is developed RGB, not direct sensor counts or calibrated radiance.

The original RGB16 samples are retained alongside an 8-bit display ImageData.
Mean, SD, automatic candidates, clipping exclusions and D1 row profiles use the
16-bit samples scaled by 1/257 into the existing 0–255 signal scale, without
rounding before calculation. Image previews and PNG exports remain 8-bit.
DNG and ordinary image records form separate summary groups. Development
parameters and selected non-location metadata are exported in JSON; key fields
are also included in the measurement CSV. No GPS or owner/artist data is copied
into measurement records.

Limits: DNG 180 MiB, processed size <=28 MP; other images retain the 45 MiB limit.
A cancel control, worker termination and a 120-second timeout bound processing.
Switching images releases the old decoder and prevents a stale job from replacing
the new selection. Unsupported formats produce an explicit error.

Validation: `node tests/raw.test.cjs` covers input detection, unrounded 16-bit
statistics, threshold edge cases, D1 profiles and fixed decode options.
`node tests/raw-integration.test.mjs` runs the actual vendored WASM on generated
uncompressed and Deflate CFA DNGs, checks identical decoded samples, EXIF rotation
and corrupt-file rejection. Browser QA decoded the compressed fixture, applied
D1, confirmed and recorded a measurement, and exported JSON/CSV. The exported
means and ratio matched a separate decode exactly and differed from calculations
on the rounded 8-bit display. This does not validate every camera-specific DNG;
no user-supplied Pixel 10 DNG was available for testing.

## Viewport input validation

`node tests/viewer.test.cjs` checks source-point preservation during anchored
zoom/pinch, bounded panning, second-pointer interruption, the remaining-finger
lock and pointer cancellation. `node tests/editor-input.test.cjs` executes the
actual application event handlers against a small in-memory DOM: tap gating,
curved lasso commit, one-shot draw mode, rollback of a partially drawn rectangle
on pinch, confirmation restoration, undo/redo and unchanged geometry during
view-only pan. Browser QA checks zoom/pan without changed metrics, explicit
drawing, undo/redo, focus view and switching back to the D1 tab.

## Prepared PNG / JSON exports

The export controls open a modal and prepare a snapshot before exposing a real
user-clicked download link. No async callback attempts an automatic download.
The prepared Blob URL stays usable across repeated saves and modal reopenings;
replacement, a new source image or page unload releases it. A request token
prevents late work from an older source overwriting a newer export. Controls
show progress, failures and an explicit retry; PNG encoding has a 45s timeout.
No success claim is made about the browser saving a file after a download click.

PNG has a preview and a new-tab fallback; file sharing is offered only when the
browser reports support. JSON has a read-only preview and full-text copy with
manual-selection fallback. PNG filenames include the output dimensions. Standard
mode resamples only the illustration (pixel-center nearest-neighbor), projects
ROI outlines to that size and retains the original means and D1 source-row
labels. It avoids allocating an original-size output canvas for a large DNG.
The original-resolution option remains available. JSON always retains source
dimensions, source-coordinate polygons and unrounded results.

`node tests/exports.test.cjs` covers URL lifecycle, stale-job cancellation, empty
files, encoder failures/timeouts, bounded dimensions and unchanged result labels.
`node tests/export-ui.test.cjs` covers visible failure/retry, ready-file reuse,
JSON/copy fallback and late callbacks after image replacement. Browser QA saves
PNG and JSON, retries saving a prepared file, and prepares a 4000x3000 fixture at
standard and original sizes, with the standard PNG inspected after download; its JSON retains B=150, R=50, Lph=3 and original
region coordinates.

## Central sampling (2026-11-04)

Automatic detection and the D1 tab now analyse a central vertical strip, default
25% of the selected hair area's bounding width, rather than the full hair width.
H and D1 share this x interval. Lab peak, chroma and intersection rules, H vertical
extent, D1 height and RGB B/R calculation are retained. The strip is intersected
with the original freehand mask. The centre is relative to the hair ROI, even if
it is off-centre in the photograph; the user must draw the ROI around the hair.
The 25% width is a tool default, not a value specified in the reference paper.
Width can be set to 1–100% in the D1 tab, with 100% giving full-width profiles.
Original search area is preserved separately from the sampled strip so repeated
detection never compounds cropping. JSON/curve CSV/history retain the sampling
rule and fraction; summaries distinguish widths and older full-width methods.
`node tests/central.test.cjs` verifies off-centre centring, matching H/D1 width,
outer-reflection rejection, repeat detection, width control and export provenance.

## Two bright bands: select the lower band (2026-11-04)

Peak selection now merges nearby local maxima into distinct bright bands and
uses the bottommost confirmed band, even if the upper band is brighter. This
prevents D1 selection between the two visible sides of a reflection ring.
Candidate peaks need >=25% of maximum above-baseline amplitude and >=5 L*
(or >=12 legacy Y), with half-height width >=3 original rows. Separate bands
need distance >=max(3,smoothing width) and valley depth >=max(0.4*minimum
contrast, 20% of the smaller amplitude). Small ripples remain one band. Within
each band the existing Lab score chooses the representative peak. The lower
band's descending fit determines D1; a failed fit does not silently choose an
upper band. Baseline, central width, H extent, D1 height and B/R are retained.
JSON and curve CSV record band count, candidate y positions, chosen y and rules.
The UI reports multiple bands and the lower-band choice. Method versions changed
to keep older detections separate in summaries. `tests/lower-band.test.cjs`
covers a weaker lower band, two-band geometry, single band, small ripples/noise,
RGB automatic detection, manual boundary overrides and export metadata.
