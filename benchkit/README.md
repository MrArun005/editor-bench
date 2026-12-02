# Benchkit

Developer tools that run entirely in the browser. Paste a token, a timestamp or a blob of JSON on the home page and Benchkit works out what it is and offers the matching tool. Nothing is uploaded: there is no backend.

24 tools in six groups: format & convert (JSON, YAML, CSV, TypeScript), encode & decode (Base64, URL, HTML entities, JWT), generate (UUID, password, hash, lorem ipsum), text (diff, regex, case, lines, counts), time & numbers (Unix time, cron, bases, chmod) and web (colour, URL parser, HTTP status codes).

```bash
npm install
npm run dev            # local dev server
npm test               # unit tests for the tool logic
npm run build          # static site in dist/, with an offline service worker
npm run build:single   # the whole site as one HTML file in dist-single/
```

`dist/` is plain static files with relative paths, so it can be served from any static host or subfolder.

## Adding a tool

1. Put the logic in `src/lib/` as a pure function and test it in `tests/lib.test.ts`.
2. Add the UI: a few lines with `makeTransform` in `src/tools/transforms.tsx` for text-in, text-out tools, or a component in `src/tools/custom.tsx`.
3. Register it in `src/registry.ts`. Search, the home page, favourites and recents pick it up from there.
4. Optionally teach `src/detect.ts` to recognise its input, so pasting on the home page suggests it.

Tool ids are the URL (`#json-format`), so keep them stable.
