# STATO

Minimal, browser-based editor and step-by-step simulator for finite automata (DFA, NFA, ε-NFA).

## Features
- Add, drag, rename (double-click), and delete states and transitions
- Mark initial and accepting (final) states
- Multi-symbol (`a, b`) and `ε` transitions with inline editing
- Step-by-step DFA / NFA / ε-NFA simulation with input tape playback
- Undo / Redo, pan & zoom, fullscreen mode, keyboard shortcuts (`A`, `T`, `I`, `F`, `M`, `D`, `E`, `Space`, `Esc`)
- Cropped 2× PNG export

## Development

```bash
npm install
npm start          # http://localhost:4200
npm run typecheck  # Strict TypeScript check
npm test           # Vitest unit tests
npm run build      # Production build
```

## License

MIT
