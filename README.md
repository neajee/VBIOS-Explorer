# VBIOS Explorer

[English](README.md) · [简体中文](docs-cn/README.md) · [Security](SECURITY.md)

[![CI](https://github.com/neajee/VBIOS-Explorer/actions/workflows/ci.yml/badge.svg)](https://github.com/neajee/VBIOS-Explorer/actions/workflows/ci.yml)

A lightweight, open-source GPU VBIOS workbench built with **React, JavaScript, and Vite**. Analyze firmware locally in your browser, with no account, backend, or ROM uploads. The production build is a single self-contained HTML file.

**Release:** [v4.1.2 — single-file HTML](https://github.com/neajee/VBIOS-Explorer/releases/tag/v4.1.2) · [Release notes](docs-cn/release-v4.1.2.md)

## Screenshots

**A/B/C overview**

![Automatic multi-ROM overview](docs/screenshots/overview.png)

**Light theme**

![Light theme – expandable BIT fields](docs/screenshots/light.png)

**Graphite dark theme**

![Dark theme – expandable BIT fields](docs/screenshots/dark.png)

Screenshots from the built HTML in Chromium using a test-only synthetic fixture. No demonstration ROM is bundled.

## Features

- NVIDIA PCI option ROM, BIT and DCB inspection, with file offsets and source references.
- Memory types, straps, clock tables, timings, voltage, power and thermal settings where layouts are supported.
- Extended Pascal power and memory structures, modern VFE layouts and RTX 5060 image mapping.
- Automatic chart-only Overview: A/B/C comparison, firmware image layout, supported power limits, performance clock encodings and fan curves.
- Horizontal record matrices with pinned headings, pagination and linked-record navigation.
- Falcon firmware metadata, bounded candidate FUC5 instruction previews and classic initialization scripts (inspection only).
- Hexadecimal viewer, byte inspection, offset jumps, byte search, A/B and A/C comparison, top-bar ROM selection and JSON export.
- English and Simplified Chinese interface, light/dark themes. English decoder terminology coverage is incremental; unknown or untranslated legacy descriptions remain visible.
- Worker-based parsing, file-size limits, pagination, and cancellable imports.

## Getting started

Requires Node.js 22.12+ and npm.

```sh
npm install
npm run dev
npm test
npm run build
```

Open `dist/index.html` directly in a modern browser after building, or serve the `dist/` directory with a static hosting service. CI uploads the built HTML as a workflow artifact when the workflow succeeds. No CDN assets are required at runtime.

## TOML build and deployment

The standard build is `npm run build`. Optionally run `python scripts/build.py` (Python 3.11+) to execute the pipeline defined in [build.toml](build.toml), including dependency installation, tests, and the single-file build. Use `--skip-install` to reuse installed dependencies.

[netlify.toml](netlify.toml) specifies the Netlify build command and publish directory. Hosting requires separate setup; GitHub Pages is not enabled by this configuration. See the [Chinese build guide](docs-cn/build.md).

## Project structure

```text
src/
  core/         ROM parser, subtable decoders, worker, comparison
  components/   React field table, hex inspector and ROM comparison
  i18n/         UI translations and decoder terminology
  App.jsx       application state, file import and navigation
  main.jsx      React entry point
  styles.css    responsive theme
tests/          regression tests and test-only fixtures
scripts/        TOML build runner and single-file verification
docs-cn/        Chinese documentation
build.toml      local build pipeline
netlify.toml    Netlify deployment configuration
```

## Scope and safety

This is a read-only research tool, not a flashing utility, signature verifier, or physical GPU/fuse detector. It does not execute firmware instructions. A valid checksum or in-range pointer does not establish authenticity or hardware capability. Unsupported and private structures remain undecoded. Selected Pascal and newer layouts have been tested on real ROMs; private field meanings and untested layouts remain unresolved. AMD and Intel decoders are not implemented.

ROM bytes stay in memory; only language and theme preferences are stored locally. The production HTML includes a restrictive CSP. See [SECURITY.md](SECURITY.md) for limitations.

## Related projects & acknowledgements

Thanks to the independent GPU firmware and Linux graphics communities for their public documentation and research.

| Project | Maintainer / community | Relevance |
| --- | --- | --- |
| [envytools](https://github.com/envytools/envytools) | [@envytools](https://github.com/envytools) | `nvbios`, `rnndb`, hardware documentation and ROM decoding |
| [open-gpu-doc](https://github.com/NVIDIA/open-gpu-doc) | [@NVIDIA](https://github.com/NVIDIA) | Official public BIT and hardware specifications |
| [Nouveau BIOS parsers](https://github.com/torvalds/linux/tree/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios) | [Nouveau community](https://nouveau.freedesktop.org/) | Version-specific memory, clock, display and initialization tables |
| [Nova-core VBIOS documentation](https://docs.kernel.org/gpu/nova/core/vbios.html) | Linux Nova community | Modern VBIOS and Falcon firmware lookup; not a Pascal layout specification |

These are references, not bundled dependencies or endorsements. Each upstream project retains its own license. See [decoder coverage](docs-cn/decoder-coverage.md).


Existing repository license: Apache-2.0. See [LICENSE](LICENSE). Upstream projects retain their own licenses. The migrated decoder is based on public layout references; review provenance and compatibility before incorporating upstream source code.
