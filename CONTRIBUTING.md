# Contributing

Run `npm install`, `npm test`, and `npm run build` before opening a pull request. Keep parsers independent of React, validate offsets and lengths against the appropriate image and table bounds, cap loops, and retain unknown bytes instead of guessing their meaning. Add synthetic regression fixtures for new table layouts; do not commit third-party ROMs. Record structure versions, units, upstream references, and confidence limitations. Add UI translations in src/i18n/index.js. Check license compatibility before importing upstream code.
