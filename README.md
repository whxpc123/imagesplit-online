# ImageSplit

ImageSplit is a browser-based image splitter, image merger, and poster printing tool. Cut a photo into equal pieces, stitch screenshots into a long image, or turn one large image into a multi-page PDF for a home printer. Image processing runs on your device.

**Official website** · [https://www.imagesplit.online/](https://www.imagesplit.online/)

[简体中文](https://www.imagesplit.online/zh/) · [Worked examples](https://www.imagesplit.online/guides/)

![ImageSplit workbench with an image preview and cut settings](public/social/split-preview.jpg)

## Tools

| Tool | What you can do |
| --- | --- |
| [Image splitter](https://www.imagesplit.online/) | Make a grid, place custom cut lines at exact pixels, cut strips, create carousel slides, crop, or use shape presets. Preview the result and download individual pieces or a ZIP. |
| [Image merger](https://www.imagesplit.online/merger/) | Combine photos side by side, stack screenshots vertically, or fill a grid or custom layout. Reorder images and export the result. |
| [Poster printing](https://www.imagesplit.online/split-image-for-printing/) | Preview how one image fits across multiple sheets and download a print-ready PDF. Set the poster size, margins, overlap, and optional cut marks or row and column labels. The English tool supports A4 and US Letter. |

The tools support PNG, JPEG, and WebP images. The splitter accepts up to 20 MiB and 40 megapixels per image, and a grid can contain up to 400 tiles. The English and Simplified Chinese splitters can restore the most recently exported reusable settings from the same browser. They store the settings only, so you choose an image again.

## Try it in three steps

1. Open the [image splitter](https://www.imagesplit.online/) and select **Try sample** or drop in your own image.
2. Pick **3 × 3** for nine tiles, or choose **Carousel** for a panorama and preview the seams.
3. Download a piece or the full ZIP. For a paper poster, use the [poster printing tool](https://www.imagesplit.online/split-image-for-printing/) and print its PDF at **Actual size / 100%** with the same paper size and orientation.

See complete examples for a [nine-piece grid](https://www.imagesplit.online/guides/split-image-into-nine/), [printing a photo across two sheets](https://www.imagesplit.online/guides/print-image-on-two-a4-pages/), and [stitching scrolling screenshots](https://www.imagesplit.online/guides/stitch-scrolling-screenshots/).

## Run locally

Use Node.js 22 or later and npm.

```sh
git clone https://github.com/whxpc123/imagesplit-online.git
cd imagesplit-online
npm ci
npm run build
npm test
npm start
```

Open [http://127.0.0.1:8805](http://127.0.0.1:8805). Set the `PORT` environment variable to use a different port. The build writes a static site to `dist/` and includes the splitter, merger, and print tool in 11 languages.

## Project structure

| Path | Purpose |
| --- | --- |
| `public/` | Browser modules for image geometry, Canvas previews, ZIP exports, and PDF generation. |
| `scripts/build-tools.mjs` | Builds the static HTML, localized pages, sitemap, and browser assets. |
| `scripts/build-gefeisites.mjs` | Exports a GeFeiSites import bundle. |
| `tests/` | Tests for geometry, localized markup, input handling, and output files. |

## Privacy and attribution

Images are processed in the browser. The hosted site's measurement and ads are described in its [privacy notice](https://www.imagesplit.online/privacy/). The analytics script activates only on the official HTTPS hostname.

[Sample photo attribution](https://www.imagesplit.online/about/) and the [bundled pdf-lib license](public/vendor/pdf-lib.LICENSE.md) are available here.
