<div align="center">

# FileForge

**Turn a folder of photos into a web-ready image pack.**

[![Test and publish](https://github.com/Divyansh-777-TM/fileforge/actions/workflows/pages.yml/badge.svg)](https://github.com/Divyansh-777-TM/fileforge/actions/workflows/pages.yml)
![Processing](https://img.shields.io/badge/processing-on_device-167552)
![Runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-633bf0)

### [Open FileForge ↗](https://divyansh-777-tm.github.io/fileforge/)

JPG · PNG · WebP &nbsp; / &nbsp; No sign-in &nbsp; / &nbsp; Works offline

![FileForge workspace with image drop zone and output controls](empty.png)

</div>

## Try it in a minute

1. Open the [live app](https://divyansh-777-tm.github.io/fileforge/) and select **Try sample images**.
2. Choose **WebP**, set **Quality** to 82%, and enable **Resize** with a 500 × 500 maximum.
3. Enable **Rename**, enter `demo`, then process the batch.
4. Click a thumbnail to compare the result with the original. Download one image or save all three as a ZIP.

Save these settings as a workflow to reuse them with your own images. The app keeps the original files untouched.

## How it works

```mermaid
flowchart LR
    A[Choose images] --> B[Check file headers]
    B -->|Valid| C[Resize and encode]
    B -->|Unsupported| D[Show reason]
    C --> E[Compare previews]
    E --> F[Single image]
    E --> G[ZIP archive]
    classDef accent fill:#eee8ff,stroke:#7542ef,color:#301466
    class C,E accent
```

| Engineering decision | Why it matters |
| --- | --- |
| One browser worker | Decoding, encoding and ZIP creation run off the interface thread. Processing one image at a time limits peak memory. |
| Header validation | Checks the file signature and dimensions before decoding. A bad file can be skipped while other files continue. |
| Local previews | Switch between original and output images without uploading either to a server. |
| ZIP writer | Uses UTF-8 filenames, incremental CRC-32 checks and stored entries to avoid recompressing encoded media. |
| Single-file build | The build embeds icons, styles, scripts and a content security policy. The downloaded app can run offline. |

## Limits and privacy

Up to **500 still images** per batch, **25 MB** per file and **250 MB** of input in total. Each image may contain up to 32 million pixels, with at most 16,384 pixels per side. The batch output limit is 300 MB before ZIP headers. Use smaller batches on low-memory devices.

Original keeps the input format but re-encodes the pixels. JPG fills transparency with white. Image metadata, colour profiles and precision may change. Some outputs can be larger than their inputs.

Image files stay in browser memory. Only saved settings and the theme use local storage. Reloading clears the queue. Download results before changing settings or adding new inputs.

## Run and develop

Download [index.html](index.html) from the repository or open a local copy in Chrome or Edge. The app requires no server.

Edit [template.html](template.html), [app.css](app.css), [app.js](app.js) or [worker.js](worker.js). Run the build with Node.js 22 or later and commit the regenerated `index.html` with your changes.

```sh
node build.mjs
```

## Test and publish

The browser tests need Chrome, Python 3.11+ and the following development dependencies.

```sh
npm install --no-save --ignore-scripts playwright-core@1.56.1
python -m pip install Pillow
python run_tests.py
```

Use `python run_tests.py msedge` to run against Microsoft Edge. [Playwright tests](test.cjs) drive the interface, then [Python checks](verify.py) open the downloaded ZIPs and decode the images independently.

The suite covers rotation, transparency, duplicate names, malformed inputs, cancellation, saved workflows, a 500-image synthetic batch and checks for unexpected HTTP requests.

[GitHub Actions](https://github.com/Divyansh-777-TM/fileforge/actions) checks the build and runs the suite. Only successful runs on `main` can deploy the static app to GitHub Pages.
