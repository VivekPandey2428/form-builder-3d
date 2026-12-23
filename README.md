# 3D Form Builder

Build a form out of physical blocks on a 3D pin screen, add rules, try it, then export it as JSON or a standalone React component.

- **Build:** drag fields onto the pins or add them by keyboard, reorder, edit, undo and redo.
- **Rules:** show or require a field based on another answer. The builder never offers a rule that would loop.
- **Try it:** an accessible HTML form, mirrored live in 3D. Fields hidden by a rule sink into the pins.
- **Export:** typed React code with the same rules and checks written out, or JSON.

## How it is made

| File | What it does |
|---|---|
| `src/form.ts` | The form model: fields, rules, checks, undo. Plain functions, no React |
| `src/exporters.ts` | JSON and React code generation |
| `src/pins.ts` | The WebGL2 pin screen, written without a 3D library |
| `src/App.tsx` | The React interface |

The 3D view is an extra: every action also works from the panel, with a keyboard, and without WebGL.
The tests compile the exported React code, render it and fill it in, to prove it follows the same rules as the builder.

## Commands

```bash
npm install
npm run dev
npm test
npm run build   # writes to ../portfolio/form-builder
```
