# VBIOS Explorer

A lightweight, open-source GPU VBIOS workbench built with **React, JavaScript, and Vite**. Analyze firmware locally in your browser, with no account, backend, or ROM uploads. The production build is a single self-contained HTML file.

## Features

- NVIDIA PCI option ROM, BIT and DCB inspection, with file offsets and source references.
- Memory types, straps, clock tables, timings, voltage, power and thermal settings where layouts are supported.
- Falcon firmware metadata and selected initialization-script opcodes (inspection only).
- Hexadecimal viewer, byte inspection, offset jumps, byte search, two-ROM comparison and JSON export.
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

## Project structure

```text
src/
  core/         ROM parser, subtable decoders, demo, worker, comparison
  components/   React field table, hex inspector and ROM comparison
  i18n/         UI translations and decoder terminology
  App.jsx       application state, file import and navigation
  main.jsx      React entry point
  styles.css    responsive theme
tests/          parser regression tests
scripts/        single-file build verification
```

## Scope and safety

This is a read-only research tool, not a flashing utility, signature verifier, or physical GPU/fuse detector. It does not execute firmware instructions. A valid checksum or in-range pointer does not establish authenticity or hardware capability. Unsupported and private structures remain undecoded. Pascal and newer firmware layouts still need real-ROM validation. AMD and Intel decoders are not implemented.

ROM bytes stay in memory; only language and theme preferences are stored locally. The production HTML includes a restrictive CSP. See [SECURITY.md](SECURITY.md) for limitations.

## References

- [NVIDIA open-gpu-doc](https://github.com/NVIDIA/open-gpu-doc)
- [Envytools](https://github.com/envytools/envytools)
- [Nouveau BIOS parser](https://github.com/torvalds/linux/tree/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios)
- [Linux Nova VBIOS documentation](https://docs.kernel.org/gpu/nova/core/vbios.html)

Existing repository license: Apache-2.0. See [LICENSE](LICENSE). Upstream projects retain their own licenses. The migrated decoder is based on public layout references; review provenance and compatibility before incorporating upstream source code.
