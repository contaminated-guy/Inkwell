# Inkwell (Tauri 2)

Local-first writing app. Books are folders, chapters are `.txt` files in a vault folder you choose.

    vault/
      My Novel/
        Chapter-1 - Opening.txt
        characters.json
        _notes/outline-1.md

## Run on desktop
1. Install Node 20+, Rust (rustup), and the Tauri prerequisites for your OS: https://tauri.app/start/prerequisites/
2. `npm install`
3. `npm run tauri icon path/to/any-1024px.png`   (generates the icons folder, once)
4. `npm run tauri dev`  (or `npm run tauri build`)

## Mobile
`npm run tauri android init` / `npm run tauri ios init`, then `... dev`. On phones, apps can only reach their own sandbox or folders picked through the system picker, so the vault location will need a mobile-specific step (next task).

## Known gaps
- Not compiled or tested yet. Expect small fixes on first run.
- Folder access is limited to $HOME, Documents, Desktop and Downloads (see src-tauri/capabilities/default.json).
- Plugin system and site publishers are not built yet.

## Features
Three-pane editor, TXT vault, characters, outlines, name generator, **AI** (Anthropic, OpenAI or local Ollama; your own key), **Publish** helper (copy chapter + open site), **Plugins** (see docs/PLUGINS.md).
