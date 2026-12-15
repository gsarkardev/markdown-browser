const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// Default target directory is the parent directory (or pass via CLI: node server.js "C:\path")
const targetArg = process.argv[2];
const ROOT_DIR = targetArg ? path.resolve(targetArg) : path.resolve(__dirname, '..');
const PORT = process.env.PORT || 3000;

// Directories to skip during scanning
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.idea',
  '.vscode',
  'dist',
  'build',
  'target',
  'vendor',
  '.devin'
]);

function getMdFiles(dir, baseDir = dir) {
  let results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results = results.concat(getMdFiles(fullPath, baseDir));
      } else if (entry.isFile() && /\.(md|markdown|mdown)$/i.test(entry.name)) {
        results.push(path.relative(baseDir, fullPath).replace(/\\/g, '/'));
      }
    }
  } catch (err) {
    // Ignore unreadable directories
  }
  return results;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.md': 'text/plain; charset=utf-8',
  '.markdown': 'text/plain; charset=utf-8'
};

const HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>markdown-browser</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/github-markdown-css@5/github-markdown.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11/styles/github.min.css">
  <script src="https://cdn.jsdelivr.net/npm/marked@12/marked.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/highlight.js@11/highlight.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      display: flex;
      height: 100vh;
      overflow: hidden;
      color: #1f2328;
      background: #f6f8fa;
    }
    #sidebar {
      width: 340px;
      min-width: 250px;
      max-width: 500px;
      background: #ffffff;
      border-right: 1px solid #d0d7de;
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    #sidebar.hidden {
      display: none !important;
    }
    #sidebar-header {
      padding: 16px;
      border-bottom: 1px solid #d0d7de;
      background: #f6f8fa;
    }
    #sidebar-header h2 {
      margin: 0 0 10px 0;
      font-size: 15px;
      font-weight: 600;
      color: #24292f;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .header-btn {
      border: 1px solid #d0d7de;
      background: #fff;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      cursor: pointer;
      color: #24292f;
    }
    .header-btn:hover { background: #f3f4f6; }
    #sidebar-toggle {
      background: #f6f8fa;
      border: 1px solid #d0d7de;
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      color: #24292f;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-right: 12px;
    }
    #sidebar-toggle:hover { background: #eaeef2; }
    #root-dir-badge {
      font-size: 11px;
      color: #57606a;
      word-break: break-all;
      margin-bottom: 10px;
    }
    #search-box {
      width: 100%;
      padding: 7px 10px;
      border: 1px solid #d0d7de;
      border-radius: 6px;
      font-size: 13px;
      outline: none;
    }
    #search-box:focus {
      border-color: #0969da;
      box-shadow: 0 0 0 2px rgba(9, 105, 218, 0.2);
    }
    #file-count {
      font-size: 11px;
      color: #656d76;
      margin-top: 6px;
    }
    #file-list-container {
      flex: 1;
      overflow-y: auto;
      padding: 8px 0;
    }
    .file-item {
      padding: 8px 16px;
      cursor: pointer;
      font-size: 13px;
      color: #1f2328;
      word-break: break-all;
      border-left: 3px solid transparent;
      display: block;
      text-decoration: none;
    }
    .file-item:hover {
      background: #f3f4f6;
    }
    .file-item.active {
      background: #ddf4ff;
      border-left-color: #0969da;
      color: #0969da;
      font-weight: 600;
    }
    #main-pane {
      flex: 1;
      display: flex;
      flex-direction: column;
      height: 100%;
      background: #ffffff;
      overflow: hidden;
    }
    #top-bar {
      padding: 12px 24px;
      border-bottom: 1px solid #d0d7de;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    #active-file-title {
      font-size: 14px;
      font-weight: 600;
      color: #24292f;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #content-area {
      flex: 1;
      overflow-y: auto;
      padding: 36px 48px;
    }
    .markdown-body {
      max-width: 960px;
      margin: 0 auto;
    }
    .mermaid {
      display: flex;
      justify-content: center;
      background: #f6f8fa;
      border: 1px solid #d0d7de;
      border-radius: 6px;
      padding: 20px;
      margin: 20px 0;
      overflow-x: auto;
    }
    .mermaid svg {
      max-width: 100%;
      height: auto;
    }
    #loading-state {
      color: #656d76;
      font-style: italic;
    }
    #toc-sidebar {
      width: 280px;
      min-width: 220px;
      max-width: 400px;
      background: #ffffff;
      border-left: 1px solid #d0d7de;
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    #toc-sidebar.hidden {
      display: none !important;
    }
    #toc-header {
      padding: 16px;
      border-bottom: 1px solid #d0d7de;
      background: #f6f8fa;
    }
    #toc-header h2 {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: #24292f;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    #toc-list-container {
      flex: 1;
      overflow-y: auto;
      padding: 10px 0;
    }
    .toc-item {
      display: block;
      padding: 6px 16px;
      font-size: 13px;
      color: #57606a;
      text-decoration: none;
      line-height: 1.4;
      border-left: 3px solid transparent;
      word-break: break-word;
    }
    .toc-item:hover {
      background: #f3f4f6;
      color: #0969da;
    }
    .toc-item.active {
      color: #0969da;
      font-weight: 600;
      border-left-color: #0969da;
      background: #ddf4ff;
    }
    .toc-empty {
      padding: 16px;
      color: #656d76;
      font-size: 13px;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div id="sidebar">
    <div id="sidebar-header">
      <h2>
        <span>Explorer</span>
        <div style="display: flex; gap: 6px;">
          <button class="header-btn" onclick="fetchFiles()" title="Reload files">Reload</button>
          <button class="header-btn" onclick="toggleSidebar(false)" title="Hide sidebar (h)">◀</button>
        </div>
      </h2>
      <div id="root-dir-badge">Root: <strong id="root-dir">Loading...</strong></div>
      <input type="text" id="search-box" placeholder="Filter files... (press / to focus)" oninput="filterFiles()">
      <div id="file-count">0 files</div>
    </div>
    <div id="file-list-container">
      <div id="file-list"></div>
    </div>
  </div>

  <div id="main-pane">
    <div id="top-bar">
      <div style="display: flex; align-items: center; min-width: 0;">
        <button id="sidebar-toggle" onclick="toggleSidebar()" title="Toggle Explorer (h)">☰ Explorer</button>
        <div id="active-file-title">Select a file</div>
      </div>
      <button id="toc-toggle" class="header-btn" onclick="toggleToc()" title="Toggle Table of Contents (t)">📑 TOC</button>
    </div>
    <div id="content-area">
      <div id="markdown-viewer" class="markdown-body">
        <div id="loading-state">Loading file index...</div>
      </div>
    </div>
  </div>

  <div id="toc-sidebar">
    <div id="toc-header">
      <h2>
        <span>Table of Contents</span>
        <button class="header-btn" onclick="toggleToc(false)" title="Hide TOC (t)">▶</button>
      </h2>
    </div>
    <div id="toc-list-container">
      <nav id="toc-list"></nav>
    </div>
  </div>

  <script>
    mermaid.initialize({
      startOnLoad: false,
      theme: 'default',
      securityLevel: 'loose',
      flowchart: { useMaxWidth: true, htmlLabels: true }
    });

    let allFiles = [];
    let currentFile = null;

    // Configure marked to handle mermaid and code highlighting
    const renderer = new marked.Renderer();
    const defaultCodeRenderer = renderer.code.bind(renderer);

    renderer.code = function(codeOrToken, infostring, escaped) {
      let codeStr = '';
      let lang = '';
      if (typeof codeOrToken === 'object' && codeOrToken !== null) {
        codeStr = codeOrToken.text || '';
        lang = codeOrToken.lang || '';
      } else {
        codeStr = codeOrToken || '';
        lang = infostring || '';
      }

      const cleanLang = (lang || '').trim().split(/\s+/)[0];

      if (cleanLang === 'mermaid') {
        return '<div class="mermaid">' + codeStr + '</div>';
      }

      if (cleanLang && typeof hljs !== 'undefined' && hljs.getLanguage(cleanLang)) {
        try {
          const highlighted = hljs.highlight(codeStr, { language: cleanLang }).value;
          return '<pre><code class="hljs language-' + cleanLang + '">' + highlighted + '</code></pre>';
        } catch (e) {}
      }

      if (typeof codeOrToken === 'object' && codeOrToken !== null) {
        return defaultCodeRenderer.call(this, codeOrToken);
      }
      return defaultCodeRenderer.call(this, codeStr, infostring, escaped);
    };

    // Fix relative image links so they resolve against the current file's directory
    const defaultImageRenderer = renderer.image.bind(renderer);
    renderer.image = function(hrefOrToken, title, text) {
      let href = '';
      let imgTitle = title;
      let imgText = text;
      let isObject = false;

      if (typeof hrefOrToken === 'object' && hrefOrToken !== null) {
        isObject = true;
        href = hrefOrToken.href || '';
        imgTitle = hrefOrToken.title;
        imgText = hrefOrToken.text;
      } else {
        href = hrefOrToken || '';
      }

      if (href && !href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('data:') && currentFile) {
        const fileDir = currentFile.includes('/') ? currentFile.substring(0, currentFile.lastIndexOf('/')) : '';
        const resolvedPath = fileDir ? (fileDir + '/' + href).replace(/\\/\\.\\//g, '/') : href;
        href = '/raw/' + resolvedPath;
      }

      if (isObject) {
        return defaultImageRenderer.call(this, { ...hrefOrToken, href });
      }
      return defaultImageRenderer.call(this, href, imgTitle, imgText);
    };

    // Fix relative markdown file links to navigate inside the viewer
    const defaultLinkRenderer = renderer.link.bind(renderer);
    renderer.link = function(hrefOrToken, title, text) {
      let href = '';
      let linkTitle = title;
      let linkText = text;
      let isObject = false;

      if (typeof hrefOrToken === 'object' && hrefOrToken !== null) {
        isObject = true;
        href = hrefOrToken.href || '';
        linkTitle = hrefOrToken.title;
        linkText = hrefOrToken.text;
      } else {
        href = hrefOrToken || '';
      }

      if (href && !href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('#') && currentFile) {
        const [cleanHref, anchor] = href.split('#');
        if (cleanHref.endsWith('.md') || cleanHref.endsWith('.markdown')) {
          const fileDir = currentFile.includes('/') ? currentFile.substring(0, currentFile.lastIndexOf('/')) : '';
          const resolved = fileDir ? (fileDir + '/' + cleanHref).replace(/\\/\\.\\//g, '/') : cleanHref;
          href = buildHash(resolved, anchor ? safeDecode(anchor) : '');
        }
      }

      if (isObject) {
        return defaultLinkRenderer.call(this, { ...hrefOrToken, href });
      }
      return defaultLinkRenderer.call(this, href, linkTitle, linkText);
    };

    marked.setOptions({
      renderer: renderer,
      gfm: true,
      breaks: true
    });

    async function fetchFiles() {
      try {
        const [configRes, filesRes] = await Promise.all([
          fetch('/api/config'),
          fetch('/api/files')
        ]);
        const config = await configRes.json();
        allFiles = await filesRes.json();

        document.getElementById('root-dir').textContent = config.rootDir;
        filterFiles();

        const route = parseHash();
        if (route.file && allFiles.includes(route.file)) {
          loadFile(route.file, route.anchor);
        } else if (allFiles.length > 0) {
          loadFile(allFiles[0]);
        } else {
          document.getElementById('markdown-viewer').innerHTML = '<p>No Markdown files found in root directory.</p>';
        }
      } catch (err) {
        document.getElementById('markdown-viewer').innerHTML = '<p style="color:red">Failed to load files: ' + err.message + '</p>';
      }
    }

    function filterFiles() {
      const query = document.getElementById('search-box').value.toLowerCase().trim();
      const filtered = allFiles.filter(f => f.toLowerCase().includes(query));
      document.getElementById('file-count').textContent = filtered.length + ' of ' + allFiles.length + ' files';

      const fileListEl = document.getElementById('file-list');
      fileListEl.innerHTML = '';

      filtered.forEach(file => {
        const a = document.createElement('a');
        a.className = 'file-item' + (file === currentFile ? ' active' : '');
        a.textContent = file;
        a.href = buildHash(file);
        a.onclick = (e) => {
          e.preventDefault();
          loadFile(file);
        };
        fileListEl.appendChild(a);
      });
    }

    function safeDecode(s) {
      try { return decodeURIComponent(s); } catch (e) { return s; }
    }

    // Route format: #/<encoded-file>[?anchor=<encoded-heading-id>]
    function buildHash(file, anchor) {
      return '#/' + encodeURIComponent(file) + (anchor ? '?anchor=' + encodeURIComponent(anchor) : '');
    }

    function parseHash() {
      const h = location.hash.slice(1);
      if (!h.startsWith('/')) return { file: '', anchor: '' };
      const qIdx = h.indexOf('?');
      const filePart = qIdx === -1 ? h.slice(1) : h.slice(1, qIdx);
      const query = qIdx === -1 ? '' : h.slice(qIdx + 1);
      return { file: safeDecode(filePart), anchor: new URLSearchParams(query).get('anchor') || '' };
    }

    function scrollToAnchor(anchor) {
      if (!anchor) return false;
      const headings = Array.from(document.querySelectorAll('#markdown-viewer [id]'));
      const lower = anchor.toLowerCase();
      const target = headings.find(el => el.id === anchor) || headings.find(el => el.id.toLowerCase() === lower);
      if (!target) return false;
      target.scrollIntoView({ behavior: 'smooth' });
      return true;
    }

    document.getElementById('markdown-viewer').addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      const href = a.getAttribute('href');
      if (href.startsWith('#/')) return;
      e.preventDefault();
      const anchor = safeDecode(href.slice(1));
      if (scrollToAnchor(anchor)) {
        history.replaceState(null, '', buildHash(currentFile, anchor));
      }
    });

    async function loadFile(filePath, anchor) {
      currentFile = filePath;
      location.hash = buildHash(filePath, anchor);
      document.getElementById('active-file-title').textContent = filePath;

      // Update sidebar active selection
      document.querySelectorAll('.file-item').forEach(el => {
        el.classList.toggle('active', el.textContent === filePath);
      });

      const viewer = document.getElementById('markdown-viewer');
      viewer.innerHTML = '<div id="loading-state">Rendering ' + filePath + '...</div>';
      document.getElementById('toc-list').innerHTML = '<div class="toc-empty">Loading...</div>';

      try {
        const res = await fetch('/raw/' + encodeURI(filePath));
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const mdText = await res.text();

        viewer.innerHTML = marked.parse(mdText);

        generateToc();

        // Render mermaid diagrams
        const mermaidNodes = viewer.querySelectorAll('.mermaid');
        if (mermaidNodes.length > 0) {
          await mermaid.run({ nodes: mermaidNodes });
        }

        if (anchor) scrollToAnchor(anchor);
      } catch (err) {
        viewer.innerHTML = '<div style="color:red">Error loading file: ' + err.message + '</div>';
        document.getElementById('toc-list').innerHTML = '<div class="toc-empty">No TOC available</div>';
      }
    }

    function generateToc() {
      const viewer = document.getElementById('markdown-viewer');
      const tocList = document.getElementById('toc-list');
      tocList.innerHTML = '';

      const headings = Array.from(viewer.querySelectorAll('h1, h2, h3, h4, h5, h6'));
      if (headings.length === 0) {
        tocList.innerHTML = '<div class="toc-empty">No headings found</div>';
        return;
      }

      const slugCounts = {};
      headings.forEach((heading, idx) => {
        const text = heading.textContent.trim();
        let slug = text.toLowerCase()
          .replace(/[^\\p{L}\\p{N} _-]/gu, '')
          .trim()
          .replace(/ /g, '-');
        if (!slug) slug = 'heading-' + idx;
        if (slugCounts[slug]) {
          slugCounts[slug]++;
          slug = slug + '-' + slugCounts[slug];
        } else {
          slugCounts[slug] = 1;
        }

        heading.id = slug;
        const level = parseInt(heading.tagName.substring(1), 10);

        const a = document.createElement('a');
        a.className = 'toc-item';
        a.dataset.targetId = slug;
        a.style.paddingLeft = ((level - 1) * 12 + 16) + 'px';
        a.textContent = text;
        a.href = '#' + slug;
        a.title = text;
        a.onclick = (e) => {
          e.preventDefault();
          heading.scrollIntoView({ behavior: 'smooth' });
        };
        tocList.appendChild(a);
      });

      setupTocScrollSpy(headings);
    }

    function setupTocScrollSpy(headings) {
      const contentArea = document.getElementById('content-area');
      const tocItems = document.querySelectorAll('.toc-item');
      if (!headings.length || !tocItems.length) return;

      const itemMap = new Map();
      tocItems.forEach(item => {
        itemMap.set(item.dataset.targetId, item);
      });

      if (contentArea._tocScrollHandler) {
        contentArea.removeEventListener('scroll', contentArea._tocScrollHandler);
      }

      const onScroll = () => {
        const containerTop = contentArea.getBoundingClientRect().top;
        let activeHeading = null;

        for (let i = 0; i < headings.length; i++) {
          const heading = headings[i];
          const rect = heading.getBoundingClientRect();
          if (rect.top - containerTop <= 80) {
            activeHeading = heading;
          } else {
            break;
          }
        }
        if (!activeHeading && headings.length > 0) {
          activeHeading = headings[0];
        }

        tocItems.forEach(item => item.classList.remove('active'));
        if (activeHeading) {
          const activeItem = itemMap.get(activeHeading.id);
          if (activeItem) {
            activeItem.classList.add('active');
          }
        }
      };

      contentArea._tocScrollHandler = onScroll;
      contentArea.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    function toggleToc(forceState) {
      const toc = document.getElementById('toc-sidebar');
      if (typeof forceState === 'boolean') {
        toc.classList.toggle('hidden', !forceState);
      } else {
        toc.classList.toggle('hidden');
      }
      try {
        localStorage.setItem('toc-hidden', toc.classList.contains('hidden') ? 'true' : 'false');
      } catch (e) {}
    }

    function toggleSidebar(forceState) {
      const sidebar = document.getElementById('sidebar');
      if (typeof forceState === 'boolean') {
        sidebar.classList.toggle('hidden', !forceState);
      } else {
        sidebar.classList.toggle('hidden');
      }
      try {
        localStorage.setItem('sidebar-hidden', sidebar.classList.contains('hidden') ? 'true' : 'false');
      } catch (e) {}
    }

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      // Shortcut 'h' or 'H' to toggle Explorer sidebar
      if ((e.key === 'h' || e.key === 'H') && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        toggleSidebar();
      } else if ((e.key === 't' || e.key === 'T') && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        // Shortcut 't' or 'T' to toggle Table of Contents
        e.preventDefault();
        toggleToc();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        // Shortcut '/' to focus search bar and show sidebar if hidden
        e.preventDefault();
        toggleSidebar(true);
        const searchBox = document.getElementById('search-box');
        searchBox.focus();
        searchBox.select();
      } else if (e.key === 'Escape') {
        if (document.activeElement?.id === 'search-box') {
          document.activeElement.blur();
        }
      }
    });

    window.addEventListener('hashchange', () => {
      const { file, anchor } = parseHash();
      if (!file || !allFiles.includes(file)) return;
      if (file !== currentFile) loadFile(file, anchor);
      else if (anchor) scrollToAnchor(anchor);
    });

    try {
      if (localStorage.getItem('sidebar-hidden') === 'true') {
        document.getElementById('sidebar').classList.add('hidden');
      }
      if (localStorage.getItem('toc-hidden') === 'true') {
        document.getElementById('toc-sidebar').classList.add('hidden');
      }
    } catch (e) {}

    fetchFiles();
  </script>
</body>
</html>
`;

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // API: Get current config (root directory)
  if (pathname === '/api/config') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ rootDir: ROOT_DIR }));
  }

  // API: List all markdown files
  if (pathname === '/api/files') {
    const files = getMdFiles(ROOT_DIR, ROOT_DIR);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(files));
  }

  // Raw file serving (markdown files and images)
  if (pathname.startsWith('/raw/')) {
    const relativePath = pathname.slice('/raw/'.length);
    const safePath = path.normalize(path.join(ROOT_DIR, relativePath));

    // Ensure path traversal stays within ROOT_DIR
    if (!safePath.startsWith(ROOT_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      return res.end('Forbidden');
    }

    if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
      const ext = path.extname(safePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      return fs.createReadStream(safePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('File not found: ' + relativePath);
    }
  }

  // Serve Main SPA UI
  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(HTML_TEMPLATE);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

function openBrowser(targetUrl) {
  const startCmd = process.platform === 'win32'
    ? `start "" "${targetUrl}"`
    : process.platform === 'darwin'
    ? `open "${targetUrl}"`
    : `xdg-open "${targetUrl}"`;

  exec(startCmd, (err) => {
    if (err) {
      // Non-fatal if browser cannot be launched automatically
    }
  });
}

server.listen(PORT, () => {
  const serverUrl = 'http://localhost:' + PORT;
  console.log('========================================================');
  console.log('  markdown-browser server started');
  console.log('========================================================');
  console.log('  Target directory : ' + ROOT_DIR);
  console.log('  Browser URL      : ' + serverUrl);
  console.log('========================================================');

  openBrowser(serverUrl);
});
