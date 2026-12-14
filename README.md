# *markdown-browser*

A lightweight, zero-dependency local Markdown and Mermaid diagram viewer server.

## Features

- **Markdown Rendering**: GitHub-flavored Markdown with code syntax highlighting via Highlight.js.
- **Mermaid Diagrams**: Native rendering of fenced ```mermaid code blocks.
- **File Explorer**: Fast filtering and search across all Markdown files in the target directory.
- **Table of Contents (TOC)**: Right-hand collapsible sidebar with smooth navigation and active scroll spy.
- **Relative Links & Assets**: Automatically resolves relative markdown links and local image paths.
- **Cross-Platform**: Runs on Windows, Linux, and macOS with zero external npm dependencies.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `h` | Toggle File Explorer sidebar |
| `t` | Toggle Table of Contents sidebar |
| `/` | Focus file search box |
| `Esc` | Unfocus search box |

## Usage

### Prerequisites
- Node.js (v14+ recommended). No `npm install` needed.

### Running

**Linux / macOS / Windows:**
```
node server.js
```

**or**
```
npm start
```

### Specifying a Target Directory
By default, the viewer scans the parent directory (`..`). You can pass any directory as an argument:

```bash
node server.js "/path/to/markdown/folder"
```

### Custom Port
Set the `PORT` environment variable (default: `3000`):

```bash
PORT=8080 node server.js "/path/to/markdown/folder"
```

## Important Notes

- **Internet Access**: Client-side libraries (Marked, Highlight.js, Mermaid) are loaded via CDN (`cdn.jsdelivr.net`) when opening the web UI in your browser.
- **Ignored Directories**: Common build and dependency folders (`node_modules`, `.git`, `.vscode`, `dist`, `build`, etc.) are automatically excluded from file discovery.
