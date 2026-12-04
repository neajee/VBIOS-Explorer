# v3 interaction acceptance baseline

Reference: the maintainer-supplied VBIOS Explorer v3 HTML (fieldsPanel, detailRow, setPage, applyTheme).

| Action | v3 behavior | React acceptance |
| --- | --- | --- |
| Initial field view | All details collapsed | Same |
| Click row value, title or description | Toggle that row; other rows remain open | Same |
| Offset button | Jump to hex without toggling | Same |
| BIT parent to child | Open details, then follow the Token child button; child rows start collapsed | Same |
| Theme switch | Keep open rows; no table re-render | Same |
| Search / clear search / filter / pagination | Rebuild visible table; collapse detail rows | Same (intentional) |
| Navigation including current section | Rebuild visible table; reset filters/details | Same |
| Language switch | Not present in v3 | Preserve the same field identities and open state in React |

The release workflow checks the production HTML through a file URL in offline Chromium. Test fixtures are never bundled. This validates interaction and offline operation in Chromium, not hardware capability or every browser.

## 4.0.7 table directory

The main view now groups fields by table; native dialogs provide table and record selectors, local search, bounded pagination, raw bytes and offset navigation. Theme/language switches inside dialogs preserve the selected table and record. Escape closes the dialog. Structured comparison groups changed fields by table. JSON export is unchanged.
