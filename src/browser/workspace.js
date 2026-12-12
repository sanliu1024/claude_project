import './workspace.css';
import 'katex/dist/katex.min.css';
import {
    createIcons, PanelLeft, Feather, PenLine, CodeXml, BookOpen, Maximize, Moon, Download,
    Files, ListTree, Plus, FilePlus, FolderPlus, Upload, Search, FileText, Save, Undo2, Redo2,
    Bold, Italic, Strikethrough, Code, List, ListOrdered, ListChecks, Quote, ChevronDown,
    Link, Image, Table, SquareCode, Sigma, Radical, Minus, Folder, FolderOpen, Pencil, Trash2, TextCursor
} from 'lucide';
import DOMPurify from 'dompurify';
import { EditorState } from '@tiptap/pm/state';
import { createFile, listFiles, removeFile, updateFile } from './files-api.js';
import { createDocumentSearch } from './document-search.js';
import { showHelp, useClipboard } from './editor-actions.js';
import { cacheDrafts, cacheFiles, readCachedFiles, readDrafts, readPreference, writePreference } from './local-state.js';
import { createMenubar, menus } from './menubar.js';
import { createRichEditor, markdownHeadings, needsSourceMode, renderMarkdown, runFormat } from './rich-editor.js';
import { folderNames, renderOutline, renderTree } from './tree-view.js';

const icons = { PanelLeft, Feather, PenLine, CodeXml, BookOpen, Maximize, Moon, Download, Files,
    ListTree, Plus, FilePlus, FolderPlus, Upload, Search, FileText, Save, Undo2, Redo2, Bold,
    Italic, Strikethrough, Code, List, ListOrdered, ListChecks, Quote, ChevronDown, Link, Image,
    Table, SquareCode, Sigma, Radical, Minus, Folder, FolderOpen, Pencil, Trash2, TextCursor };
const byId = id => document.getElementById(id);
const source = byId('sourceEditor');
const richHost = byId('richEditor');
const reader = byId('readingFallback');
const stats = byId('documentStats');
const status = byId('saveStatus');
const search = byId('search');
const fileTree = byId('fileTree');
const parentSelect = byId('parentSelect');
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const formatButtons = [...document.querySelectorAll('button[data-format][aria-pressed]')];
const readFormats = [...document.querySelectorAll('#formatBar button[data-format], #formatBar select')];
const drafts = readDrafts();
const storedExpansion = readPreference('folderState', {});
const expanded = new Set(Object.keys(storedExpansion).filter(id => storedExpansion[id]));
const files = new Map();
const saveQueues = new Map();
const mobile = window.matchMedia('(max-width: 760px)');
const themes = new Set(['light', 'paper', 'dark', 'slate']);
const themeColors = { light: '#f6f7f2', paper: '#f3e9d7', dark: '#1a211d', slate: '#222a36' };
const commands = new Map(menus.flatMap(menu => menu.sections.flat()).map(item => [item.id, item]));

let activeId = null;
let saveTimer;
let mode = 'write';
let panel = 'files';
let readerVersion = 0;
let loadedMarkdown = null;
let initialized = false;
let sourceOnly = false;
let documentAvailable = false;
let focusBlock;
let caretFrame;
let toolbarVisible = readPreference('markdown-editor:toolbar', false) === true;
let zoom = 100;

const iconify = () => createIcons({ icons, attrs: { 'aria-hidden': 'true' } });
const editor = createRichEditor(richHost, {
    onUpdate: recordChange,
    onSelection(currentEditor) {
        for (const button of formatButtons) {
            button.setAttribute('aria-pressed', String(currentEditor.isActive(button.dataset.format)));
        }

        byId('blockType').value = String(currentEditor.getAttributes('heading').level ?? 0);
        byId('tableTools').hidden = mode !== 'write' || !currentEditor.isActive('table');
        updateCaretView(currentEditor);
    },
    onCodeLanguage: () => runFormat(editor, 'codeLanguage')
});
const documentSearch = createDocumentSearch({
    panel: byId('documentSearch'), rich: editor, source, reader,
    getMode: () => mode, onSourceEdit: recordChange
});

function activeFile() {
    return files.get(activeId);
}

function setStatus(text, warning = false) {
    status.textContent = text;
    status.classList.toggle('warning', warning);
}

function activeMarkdown() {
    return activeFile()?.content ?? '';
}

function setTextSideEffects() {
    const markdown = activeMarkdown();
    const words = markdown.match(/[\p{Script=Han}]|[\p{L}\p{N}]+/gu) ?? [];
    const characters = [...markdown.replace(/\s/gu, '')].length;
    stats.textContent = words.length + ' 词 · ' + characters + ' 字符';
    if (panel === 'outline') refreshOutline();
}

function refreshOutline() {
    let headings;
    if (mode === 'write') {
        headings = [...richHost.querySelectorAll('h1,h2,h3,h4,h5,h6')]
            .map(node => ({ level: Number(node.tagName.slice(1)), text: node.textContent }));
    } else if (mode === 'read') {
        headings = [...reader.querySelectorAll('h1,h2,h3,h4,h5,h6')]
            .map(node => ({ level: Number(node.tagName.slice(1)), text: node.textContent }));
    } else {
        headings = markdownHeadings(activeMarkdown());
    }

    renderOutline(byId('outline'), headings, index => {
        if (mode === 'source') setMode('read');
        const surface = mode === 'write' ? richHost : reader;
        surface.querySelectorAll('h1,h2,h3,h4,h5,h6')[index]?.scrollIntoView({ block: 'start' });
        if (mobile.matches) setSidebar(false);
    });
}

function setPanel(next) {
    panel = next;
    for (const tab of document.querySelectorAll('[data-panel]')) {
        tab.setAttribute('aria-pressed', String(tab.dataset.panel === next));
    }
    byId('filesPanel').hidden = next !== 'files';
    byId('outlinePanel').hidden = next !== 'outline';
    if (next === 'outline') refreshOutline();
}

function setSidebar(open) {
    document.body.classList.toggle('sidebar-closed', !open);
    byId('sidebarToggle').setAttribute('aria-expanded', String(open));
}

function setFocusMode(on) {
    document.body.classList.toggle('focus-mode', on);
    byId('focusToggle').setAttribute('aria-pressed', String(on));
    updateCaretView(editor);
}

function setTypewriterMode(on) {
    document.body.classList.toggle('typewriter-mode', on);
    byId('typewriterToggle').setAttribute('aria-pressed', String(on));
    updateCaretView(editor);
}

function updateCaretView(currentEditor) {
    if (mode !== 'write') return;
    const follow = document.body.classList.contains('typewriter-mode');
    const focus = document.body.classList.contains('focus-mode');
    if (!follow && !focus) return;
    cancelAnimationFrame(caretFrame);
    caretFrame = requestAnimationFrame(() => {
        if (mode !== 'write' || !currentEditor.isFocused) return;
        const selection = currentEditor.state.selection;
        const dom = currentEditor.view.domAtPos(selection.head).node;
        let block = dom.nodeType === Node.TEXT_NODE ? dom.parentElement : dom;
        while (block && block.parentElement !== currentEditor.view.dom) {
            if (block === currentEditor.view.dom) { block = null; break; }
            block = block.parentElement;
        }
        if (focus && block !== focusBlock) {
            focusBlock?.classList.remove('focus-block');
            focusBlock = block;
            focusBlock?.classList.add('focus-block');
        }
        if (follow) {
            const scroll = byId('documentScroll');
            const caret = currentEditor.view.coordsAtPos(selection.head);
            scroll.scrollTop += caret.top - scroll.getBoundingClientRect().top - scroll.clientHeight / 2;
        }
    });
}

function setTheme(theme) {
    if (!themes.has(theme)) theme = 'light';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = themeColors[theme];
    byId('themeToggle').setAttribute('aria-pressed', String(theme === 'dark' || theme === 'slate'));
    writePreference('theme', theme);
    if (mode === 'read') void renderReader();
}

function setToolbar(visible) {
    toolbarVisible = visible;
    writePreference('markdown-editor:toolbar', visible);
    byId('formatBar').hidden = mode !== 'write' || !documentAvailable || !visible;
}

function setZoom(percent) {
    zoom = Number.isFinite(percent) ? Math.min(160, Math.max(70, percent)) : 100;
    document.documentElement.style.setProperty('--document-scale', String(zoom / 100));
    writePreference('markdown-editor:zoom', zoom);
    byId('zoomDisplay').textContent = zoom + '%';
}

function refreshTree() {
    renderTree(fileTree, {
        files, activeId, expanded, query: search.value.trim().toLocaleLowerCase(),
        onOpen: selectFile,
        onToggle(id) {
            if (expanded.has(id)) expanded.delete(id);
            else expanded.add(id);
            writePreference('folderState', Object.fromEntries([...expanded].map(id => [id, true])));
            refreshTree();
        },
        onRename: renameFile,
        onDelete: deleteFile
    });

    const selected = parentSelect.value;
    const folders = [...files.values()].filter(file => file.isFolder);
    const options = folders.map(folder => {
        const name = [...folderNames(files, folder.parentId), folder.name].join(' / ');
        return new Option(name, folder.id);
    });
    options.sort((a, b) => a.text.localeCompare(b.text, 'zh'));
    parentSelect.replaceChildren(new Option('根目录', ''), ...options);
    if (files.get(selected)?.isFolder) parentSelect.value = selected;
    iconify();
}

function loadRich(markdown) {
    if (markdown === loadedMarkdown) return;
    editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false });
    editor.commands.setTextSelection(1);
    loadedMarkdown = markdown;
}

function clearEditHistory(markdown) {
    // Replacing content from another document must not make its text reachable via undo.
    loadedMarkdown = null;
    loadRich(sourceOnly ? '' : markdown);
    editor.view.updateState(EditorState.create({ doc: editor.state.doc, plugins: editor.state.plugins }));
}

async function renderReader() {
    const version = ++readerVersion;
    const current = activeMarkdown();
    if (sourceOnly) {
        reader.innerHTML = renderMarkdown(current);
    } else {
        loadRich(current);
        reader.innerHTML = DOMPurify.sanitize(editor.view.dom.innerHTML);
        for (const input of reader.querySelectorAll('input')) input.disabled = true;
    }
    if (panel === 'outline') refreshOutline();
    documentSearch.refresh();
    if (reader.querySelector('code.language-mermaid')) {
        const { renderDiagrams } = await import('./diagrams.js');
        if (version === readerVersion) await renderDiagrams(reader);
    }
}

function setMode(next) {
    if (!documentAvailable) return;
    const markdown = activeMarkdown();
    if (mode === 'source' || next === 'write') sourceOnly = needsSourceMode(markdown);
    mode = next === 'write' && sourceOnly ? 'source' : next;
    byId('sourceNote').hidden = !sourceOnly || mode !== 'source';
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    richHost.hidden = mode !== 'write';
    source.hidden = mode !== 'source';
    reader.hidden = mode !== 'read';
    byId('formatBar').hidden = mode !== 'write' || !toolbarVisible;
    byId('tableTools').hidden = mode !== 'write' || !editor.isActive('table');
    for (const control of readFormats) control.disabled = mode !== 'write';
    editor.setEditable(mode === 'write', false);
    if (mode === 'write') loadRich(markdown);
    if (mode === 'source') source.value = markdown;
    if (mode === 'read') void renderReader();
    else documentSearch.refresh();
    setTextSideEffects();
}

function selectFile(id) {
    if (id === activeId || !files.has(id) || files.get(id).isFolder) return;
    clearTimeout(saveTimer);
    if (activeId) void saveDocument(activeId);
    activeId = id;
    writePreference('markdown-editor:current', id);
    const file = activeFile();
    sourceOnly = needsSourceMode(file.content);
    documentAvailable = true;
    const next = sourceOnly && mode === 'write' ? 'source' : mode;
    byId('documentName').textContent = file.name;
    byId('saveFile').disabled = false;
    const scroll = byId('documentScroll');
    scroll.scrollTop = 0;
    clearEditHistory(file.content);
    setMode(next);
    refreshTree();
    if (mobile.matches) setSidebar(false);
    setStatus(file.localOnly ? '本机草稿' : drafts.has(id) ? '待同步' : '已保存', Boolean(file.localOnly || drafts.has(id)));
}

function recordChange(markdown) {
    if (!initialized || !activeId || mode === 'read') return;
    const file = activeFile();
    if (!file || file.content === markdown) return;
    file.content = markdown;
    file.updatedAt = new Date().toISOString();
    if (mode === 'write') loadedMarkdown = markdown;
    drafts.set(file.id, markdown);
    const cached = cacheDrafts(drafts) && cacheFiles(files);
    setStatus(cached ? '本机已记录，待同步' : '浏览器存储不足，请及时导出', !cached);
    setTextSideEffects();
    documentSearch.refresh();
    clearTimeout(saveTimer);
    const id = activeId;
    saveTimer = setTimeout(() => void saveDocument(id), 800);
}

async function uploadFile(file) {
    const parent = files.get(file.parentId);
    if (parent?.localOnly) {
        await uploadFile(parent);
        parent.localOnly = false;
    }
    try {
        await createFile(file);
    } catch (error) {
        if (error.status !== 409) throw error;
        await updateFile(file.id, file);
    }
    file.localOnly = false;
    file.recoverOnly = false;
}

function saveDocument(id, explicitly = false) {
    const previous = saveQueues.get(id) ?? Promise.resolve();
    const operation = previous.then(async () => {
        const file = files.get(id);
        if (!file || (!drafts.has(id) && !file.localOnly)) return;
        if (file.recoverOnly && !explicitly) return;

        const content = file.content;
        try {
            if (file.localOnly) await uploadFile({ ...file, content });
            else await updateFile(id, { content });
            file.localOnly = false;
            file.recoverOnly = false;
            if (file.content === content) drafts.delete(id);
            cacheDrafts(drafts);
            cacheFiles(files);
            if (id === activeId && !drafts.has(id)) setStatus('已保存');
        } catch {
            if (id === activeId) setStatus('同步失败 · 可导出备份', true);
        }
    });
    saveQueues.set(id, operation);
    void operation.finally(() => {
        if (saveQueues.get(id) === operation) saveQueues.delete(id);
    });
    return operation;
}

function newId() {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}

async function addDocument(name, { isFolder = false, content = '', parentId = null } = {}) {
    const folders = folderNames(files, parentId);
    const file = {
        id: (isFolder ? 'folder_' : 'file_') + newId(),
        name, content, isFolder, parentId,
        path: folders.length ? '/' + folders.join('/') + '/' : '/',
        updatedAt: new Date().toISOString(),
        localOnly: true
    };
    files.set(file.id, file);
    if (parentId) {
        let id = parentId;
        while (id && !expanded.has(id)) {
            expanded.add(id);
            id = files.get(id)?.parentId;
        }
        writePreference('folderState', Object.fromEntries([...expanded].map(id => [id, true])));
    }
    cacheFiles(files);
    if (!isFolder) selectFile(file.id);
    await saveDocument(file.id, true);
    refreshTree();
}

async function renameFile(id) {
    const file = files.get(id);
    const name = window.prompt('重命名', file.name)?.trim();
    if (!name || name === file.name) return;
    try {
        await saveQueues.get(id);
        if (!file.localOnly) await updateFile(id, { name });
        file.name = name;
        if (id === activeId) byId('documentName').textContent = name;
        cacheFiles(files);
        refreshTree();
    } catch {
        setStatus('重命名失败，请重试', true);
    }
}

async function deleteFile(id) {
    const file = files.get(id);
    const name = file.name;
    if (!window.confirm(file.isFolder ? '删除文件夹「' + name + '」及其中的全部文档？' : '删除文档「' + name + '」？')) return;
    const removed = new Set([id]);
    for (const parentId of removed) {
        for (const entry of files.values()) if (entry.parentId === parentId) removed.add(entry.id);
    }
    try {
        if (removed.has(activeId)) clearTimeout(saveTimer);
        for (const removedId of removed) await saveQueues.get(removedId);
        if (!file.localOnly) await removeFile(id);
        for (const removedId of removed) {
            files.delete(removedId);
            drafts.delete(removedId);
            expanded.delete(removedId);
        }
        cacheFiles(files);
        cacheDrafts(drafts);
        if (removed.has(activeId)) {
            activeId = null;
            const next = [...files.values()].find(entry => !entry.isFolder);
            if (next) selectFile(next.id);
            else showEmptyDocument();
        }
        refreshTree();
    } catch {
        setStatus('删除失败，请重试', true);
    }
}

function showEmptyDocument() {
    documentAvailable = false;
    documentSearch.close();
    byId('documentName').textContent = '未命名.md';
    byId('saveFile').disabled = true;
    editor.commands.clearContent(false);
    editor.setEditable(false, false);
    source.value = '';
    reader.replaceChildren();
    byId('sourceNote').hidden = true;
    byId('tableTools').hidden = true;
    byId('formatBar').hidden = true;
    setStatus('新建或导入 Markdown 文档');
    setTextSideEffects();
}

function newDocument(isFolder) {
    byId('createMenu').open = false;
    const name = window.prompt(isFolder ? '文件夹名称' : '文档名称', isFolder ? '新文件夹' : '未命名.md')?.trim();
    if (!name) return;
    const filename = isFolder || /\.(md|markdown|txt)$/i.test(name) ? name : name + '.md';
    void addDocument(filename, { isFolder, parentId: parentSelect.value || null });
}

function download(name, content, mimeType) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportDocument(format) {
    byId('exportMenu').open = false;
    const file = activeFile();
    if (!file) return;
    const stem = file.name.replace(/\.(md|markdown|txt)$/i, '');
    if (format === 'markdown') {
        download(stem + '.md', file.content, 'text/markdown;charset=utf-8');
        return;
    }

    if (format === 'print') {
        const previousMode = mode;
        setMode('read');
        await renderReader();
        window.addEventListener('afterprint', () => setMode(previousMode), { once: true });
        window.print();
        return;
    }

    await renderReader();
    const title = document.createElement('title');
    title.textContent = stem;
    const meta = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
    const style = '<style>body{max-width:48rem;margin:3rem auto;padding:0 1.5rem;font:17px/1.7 system-ui;color:#17221b}img,svg{max-width:100%;height:auto}pre{padding:1rem;overflow:auto;background:#f3f5f1}table{border-collapse:collapse}th,td{border:1px solid #bcc8be;padding:.5rem}blockquote{margin-left:0;padding-left:1em;border-left:3px solid #367358}.katex-html{display:none}</style>';
    download(stem + '.html', '<!doctype html><html lang="zh-CN"><head>' + meta + title.outerHTML +
        style + '</head><body>' + reader.innerHTML + '</body></html>', 'text/html;charset=utf-8');
}

function commandEnabled(item) {
    const rich = documentAvailable && mode === 'write';
    const editable = documentAvailable && mode !== 'read';
    if (item.id === 'copy' || item.id === 'cut') {
        return editable && (mode === 'source' ? source.selectionStart !== source.selectionEnd : !editor.state.selection.empty);
    }
    if (mode === 'write' && (item.id === 'undo' || item.id === 'redo')) return rich && editor.can()[item.id]();
    if (item.id === 'indent' || item.id === 'outdent') {
        const type = editor.isActive('taskItem') ? 'taskItem' : 'listItem';
        return rich && (item.id === 'indent' ? editor.can().sinkListItem(type) : editor.can().liftListItem(type));
    }
    if (item.id === 'unlink') return rich && editor.isActive('link');
    if (item.requires === 'document') return documentAvailable;
    if (item.requires === 'editable') return editable;
    if (item.requires === 'rich') return rich;
    if (item.requires === 'table') return rich && editor.isActive('table');
    if (item.requires === 'code') return rich && editor.isActive('codeBlock');
    if (item.requires === 'fullscreen') return document.fullscreenEnabled;
    return true;
}

function commandChecked(id) {
    if (themes.has(id)) return document.documentElement.dataset.theme === id;
    if (['write', 'source', 'read'].includes(id)) return mode === id;
    if (id === 'sidebar') return !document.body.classList.contains('sidebar-closed');
    if (id === 'toolbar') return toolbarVisible;
    if (id === 'focus') return document.body.classList.contains('focus-mode');
    if (id === 'typewriter') return document.body.classList.contains('typewriter-mode');
    if (id === 'fullscreen') return Boolean(document.fullscreenElement);
    if (id.startsWith('heading')) return (editor.getAttributes('heading').level ?? 0) === Number(id.slice(7));
    return editor.isActive(id);
}

async function runCommand(id) {
    const item = commands.get(id);
    if (!item || !commandEnabled(item)) return;
    if (themes.has(id)) { setTheme(id); return; }
    if (['write', 'source', 'read'].includes(id)) { setMode(id); return; }
    if (['html', 'markdown', 'print'].includes(id)) { await exportDocument(id); return; }
    if (['shortcuts', 'syntax', 'about'].includes(id)) { showHelp(byId('helpDialog'), id); return; }
    if (['cut', 'copy', 'copyMarkdown', 'paste'].includes(id)) {
        try {
            const hasSelection = mode === 'source' ? source.selectionStart !== source.selectionEnd : !editor.state.selection.empty;
            if (id === 'copyMarkdown' && !hasSelection) await navigator.clipboard.writeText(activeMarkdown());
            else await useClipboard(id, { source: mode === 'source' ? source : undefined, editor });
        } catch {
            setStatus('浏览器未授予剪贴板访问权限，请使用键盘复制或粘贴', true);
        }
        return;
    }
    switch (id) {
        case 'new': newDocument(false); break;
        case 'folder': newDocument(true); break;
        case 'import': picker.click(); break;
        case 'save': await saveDocument(activeId, true); break;
        case 'rename': await renameFile(activeId); break;
        case 'delete': await deleteFile(activeId); break;
        case 'duplicate': {
            const file = activeFile();
            const name = window.prompt('副本名称', file.name.replace(/\.(md|markdown|txt)$/i, '') + ' 副本.md')?.trim();
            if (name) await addDocument(name, { parentId: file.parentId, content: file.content });
            break;
        }
        case 'find': documentSearch.open(false); break;
        case 'replace': documentSearch.open(true); break;
        case 'nextMatch': documentSearch.navigate(1); break;
        case 'previousMatch': documentSearch.navigate(-1); break;
        case 'selectAll':
            if (mode === 'source') { source.focus(); source.select(); }
            else editor.chain().focus().selectAll().run();
            break;
        case 'sidebar': setSidebar(!commandChecked('sidebar')); break;
        case 'files':
        case 'outline':
            if (commandChecked('focus')) setFocusMode(false);
            setSidebar(true);
            setPanel(id);
            break;
        case 'toolbar':
            if (!toolbarVisible && commandChecked('focus')) setFocusMode(false);
            setToolbar(!toolbarVisible);
            break;
        case 'focus': setFocusMode(!commandChecked('focus')); break;
        case 'typewriter': setTypewriterMode(!commandChecked('typewriter')); break;
        case 'fullscreen':
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
            } catch { setStatus('当前浏览器无法进入全屏', true); }
            break;
        case 'zoomIn': setZoom(zoom + 10); break;
        case 'zoomOut': setZoom(zoom - 10); break;
        case 'zoomReset': setZoom(100); break;
        default:
            if (mode === 'source' && (id === 'undo' || id === 'redo')) {
                source.focus();
                document.execCommand(id);
            } else runFormat(editor, id);
    }
}

createMenubar(byId('menubar'), { enabled: commandEnabled, checked: commandChecked, execute: runCommand });

for (const button of modeButtons) button.onclick = () => setMode(button.dataset.mode);
for (const button of document.querySelectorAll('[data-panel]')) button.onclick = () => setPanel(button.dataset.panel);
for (const button of document.querySelectorAll('[data-format]')) {
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => {
        if (mode !== 'write' || !documentAvailable) return;
        byId('insertMenu').open = false;
        runFormat(editor, button.dataset.format);
    };
}
for (const button of document.querySelectorAll('[data-export]')) button.onclick = () => void exportDocument(button.dataset.export);
byId('blockType').onchange = event => {
    runFormat(editor, 'heading' + event.target.value);
};
byId('sidebarToggle').onclick = () => setSidebar(document.body.classList.contains('sidebar-closed'));
byId('themeToggle').onclick = () => setTheme(['dark', 'slate'].includes(document.documentElement.dataset.theme) ? 'light' : 'dark');
byId('focusToggle').onclick = () => setFocusMode(!document.body.classList.contains('focus-mode'));
byId('typewriterToggle').onclick = () => setTypewriterMode(!document.body.classList.contains('typewriter-mode'));
byId('newFile').onclick = () => newDocument(false);
byId('newFolder').onclick = () => newDocument(true);
byId('saveFile').onclick = () => { if (activeId) void saveDocument(activeId, true); };
const picker = byId('filePicker');
byId('importFile').onclick = () => picker.click();
picker.onchange = async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    try {
        await addDocument(file.name, { content: await file.text() });
    } catch {
        setStatus('无法读取文件', true);
    }
};
search.oninput = refreshTree;
source.oninput = () => recordChange(source.value);
document.addEventListener('click', event => {
    for (const menu of document.querySelectorAll('details[open]')) {
        if (!menu.contains(event.target)) menu.open = false;
    }
});
document.addEventListener('keydown', event => {
    if (event.defaultPrevented || byId('helpDialog').open) return;
    if (event.key === 'Escape') {
        for (const menu of document.querySelectorAll('details[open]')) menu.open = false;
        documentSearch.close();
    }
    if (event.key === 'F10' && !event.shiftKey) {
        event.preventDefault();
        byId('menubar').querySelector('button[tabindex="0"]').focus();
        return;
    }
    let command = { F8: 'focus', F9: 'typewriter', F3: event.shiftKey ? 'previousMatch' : 'nextMatch' }[event.key];
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && event.altKey && /^Digit[0-6]$/.test(event.code)) command = 'heading' + event.code.at(-1);
    if (mod && !event.altKey) {
        const inOtherField = event.target.matches?.('input, textarea') && event.target !== source;
        command = {
            '/': mode === 'source' ? 'write' : 'source',
            s: event.shiftKey ? 'markdown' : 'save', o: 'import', n: 'new', p: 'print',
            f: 'find', h: 'replace', k: inOtherField ? undefined : 'link',
            c: event.shiftKey && !inOtherField ? 'copyMarkdown' : undefined
        }[key];
    }
    if (!command || !commandEnabled(commands.get(command))) return;
    event.preventDefault();
    void runCommand(command);
});

async function start() {
    setSidebar(!mobile.matches);
    mobile.addEventListener('change', event => setSidebar(!event.matches));
    setTheme(readPreference('theme', 'light'));
    setZoom(readPreference('markdown-editor:zoom', 100));
    iconify();
    const cached = readCachedFiles();
    try {
        const remote = await listFiles();
        for (const file of remote) files.set(file.id, file);
        for (const file of cached) {
            if (!files.has(file.id) && (file.localOnly || !remote.length || drafts.has(file.id))) {
                files.set(file.id, { ...file, localOnly: true, recoverOnly: true });
            }
        }
    } catch {
        for (const file of cached) files.set(file.id, file);
    }
    for (const [id, markdown] of drafts) {
        if (files.has(id) && typeof markdown === 'string') files.get(id).content = markdown;
    }
    if (!files.size) {
        const id = 'welcome_' + newId();
        files.set(id, {
            id, name: '开始写作.md', parentId: null, path: '/', isFolder: false,
            localOnly: true, recoverOnly: true,
            content: '# 开始写作\n\n在这里直接编辑 Markdown。用左上角菜单排版，或者输入熟悉的 Markdown 符号。\n\n## 试试看\n\n- 在「格式」中选择 **粗体** 或 *斜体*\n- 在「段落」中插入表格、代码块或公式\n- 在「视图」中打开大纲，跳到任意标题\n\n> 用 Ctrl / Cmd + / 随时查看 Markdown 源码。'
        });
        cacheFiles(files);
    }
    initialized = true;
    const savedId = readPreference('markdown-editor:current', null);
    const first = files.get(savedId)?.isFolder === false
        ? files.get(savedId) : [...files.values()].find(file => !file.isFolder);
    if (first) selectFile(first.id);
    else showEmptyDocument();
    refreshTree();
}

void start();
