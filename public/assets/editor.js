import { listFiles, createFile, updateFile, removeFile } from './files-api.js';

const input = document.getElementById('input');
const output = document.getElementById('output');
const fileInput = document.getElementById('fileInput');
const filenameEl = document.getElementById('filename');
const fileListEl = document.getElementById('fileList');
const renameModal = document.getElementById('renameModal');
const renameInput = document.getElementById('renameInput');
const searchBox = document.getElementById('searchBox');
const statusEl = document.getElementById('status');

let currentFilename = '未命名.md';
let fileHandle = null;
let files = {};
let currentFileId = null;
let renameTargetId = null;
let saveTimeout = null;
let pendingSave = Promise.resolve(true);
const unsavedFiles = new Set();
let currentTheme = 'light';
let editMode = false; // 编辑模式状态
let selectedParentId = null; // 选中的父文件夹ID

// 从云端加载文件
async function loadFilesFromCloud() {
    try {
        const cloudFiles = await listFiles();
        if (cloudFiles.length > 0) {
            files = Object.fromEntries(cloudFiles.map(file => [file.id, file]));
        } else {
            await createDefaultFiles();
        }
    } catch (error) {
        console.error('加载文件失败，使用本地存储:', error);
        const saved = localStorage.getItem('mdFiles');
        if (saved) {
            files = JSON.parse(saved);
        }
    }
}

// 创建默认文件
async function createDefaultFiles() {
    const defaultFiles = [
        {
            id: 'welcome',
            name: '欢迎使用.md',
            content: '# 欢迎使用技术博客编辑器\n\n这是一个支持 Markdown 的实时预览编辑器。\n\n## 功能特性\n\n- **实时预览**：左侧编辑，右侧实时渲染\n- **云端存储**：所有文件保存在云端数据库\n- **深色主题**：支持深色/浅色主题切换\n- **代码高亮**：支持代码语法高亮\n\n## 代码示例\n\n```javascript\nfunction hello() {\n    console.log("Hello, World!");\n}\n```\n\n## 快捷键\n\n| 快捷键 | 功能 |\n|--------|------|\n| Ctrl+S | 保存 |\n| Ctrl+N | 新建 |\n| Ctrl+O | 打开 |\n\n开始你的写作之旅吧！',
            isFolder: false,
            parentId: null,
            path: '/'
        },
        {
            id: 'tutorial',
            name: 'Markdown 教程.md',
            content: '# Markdown 基础教程\n\n## 标题\n\n使用 `#` 来创建标题，支持 1-6 级。\n\n## 文本样式\n\n- **粗体**：使用 `**文本**`\n- *斜体*：使用 `*文本*`\n- ~~删除线~~：使用 `~~文本~~`\n\n## 列表\n\n- 无序列表项 1\n- 无序列表项 2\n\n1. 有序列表项 1\n2. 有序列表项 2\n\n## 代码\n\n行内代码：`code`\n\n代码块：\n\n```python\ndef hello():\n    print("Hello, World!")\n```\n\n## 链接和图片\n\n[链接文本](https://example.com)\n\n## 引用\n\n> 这是一段引用文本。',
            isFolder: false,
            parentId: null,
            path: '/'
        }
    ];

    for (const file of defaultFiles) {
        try {
            await createFile(file);
            files[file.id] = { ...file, updatedAt: new Date().toISOString() };
        } catch (error) {
            console.error('创建默认文件失败:', error);
        }
    }
}

// 保存当前文件到云端
async function saveCurrentFile() {
    clearTimeout(saveTimeout);
    const id = currentFileId;
    const file = files[id];
    if (!id || !file) return false;

    const content = input.value;
    if (file.content === content && !unsavedFiles.has(id)) return true;
    file.content = content;
    file.updatedAt = new Date().toISOString();
    unsavedFiles.add(id);

    localStorage.setItem('mdFiles', JSON.stringify(files));
    pendingSave = pendingSave.then(async () => {
        if (!files[id] || !unsavedFiles.has(id) || file.content !== content) return true;
        try {
            await updateFile(id, { content });
            if (file.content === content) unsavedFiles.delete(id);
            if (id === currentFileId && input.value === content) {
                statusEl.textContent = '已保存';
                statusEl.classList.add('saved');
            }
            return true;
        } catch (error) {
            console.error('保存失败:', error);
            if (id === currentFileId) {
                statusEl.textContent = '保存失败';
                statusEl.classList.remove('saved');
            }
            return false;
        }
    });
    return pendingSave;
}

// 自动保存
function autoSave() {
    clearTimeout(saveTimeout);
    statusEl.textContent = '保存中...';
    statusEl.classList.remove('saved');
    saveTimeout = setTimeout(() => {
        saveCurrentFile();
    }, 1000);
}

// 渲染文件列表（支持文件夹树形结构）
function renderFileList() {
    const filterText = searchBox.value.toLowerCase();
    fileListEl.innerHTML = '';

    // 按路径组织文件
    const fileArray = Object.values(files);
    const folderState = JSON.parse(localStorage.getItem('folderState') || '{}');

    if (filterText) {
        // 搜索模式：显示所有匹配的文件，显示路径
        const matchedFiles = fileArray.filter(f =>
            !f.isFolder && f.name.toLowerCase().includes(filterText)
        );

        if (matchedFiles.length === 0) {
            fileListEl.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 13px;">未找到匹配的文件</div>';
            return;
        }

        matchedFiles
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
            .forEach(file => renderFile(file, fileListEl, getFilePath(file)));
    } else {
        // 正常模式：显示树形结构
        const rootItems = fileArray.filter(f => !f.parentId || f.parentId === null);
        renderItems(rootItems, fileListEl, folderState);
    }
}

// 获取文件完整路径
function getFilePath(file) {
    const names = [];
    const visited = new Set([file.id]);
    let parent = files[file.parentId];
    while (parent && !visited.has(parent.id)) {
        visited.add(parent.id);
        names.unshift(parent.name);
        parent = files[parent.parentId];
    }
    return '/' + names.join('/');
}

function renderItems(items, container, folderState) {
    items.sort((a, b) => Number(b.isFolder ?? false) - Number(a.isFolder ?? false) ||
        new Date(b.updatedAt ?? 0) - new Date(a.updatedAt ?? 0));
    for (const item of items) {
        if (item.isFolder) renderFolder(item, container, folderState);
        else renderFile(item, container);
    }
}

function bindItemActions(row, id) {
    row.querySelector('[data-rename]').onclick = event => {
        event.stopPropagation();
        renameFile(id);
    };
    row.querySelector('[data-delete]').onclick = event => {
        event.stopPropagation();
        deleteFile(id);
    };
}

function renderFolder(folder, container, folderState) {
    const isOpen = folderState[folder.id] !== false; // 默认打开
    const item = document.createElement('div');
    item.className = 'folder-item';

    // 获取子项目
    const children = Object.values(files).filter(f => f.parentId === folder.id);
    const hasChildren = children.length > 0;

    item.innerHTML = `
        <span class="folder-toggle ${isOpen && hasChildren ? 'open' : ''}">${hasChildren ? '▶' : ''}</span>
        <span class="folder-icon">📁</span>
        <span class="folder-name"></span>
        <div class="folder-actions">
            <button class="icon-btn" data-rename title="重命名">✎</button>
            <button class="icon-btn" data-delete title="删除">✕</button>
        </div>
    `;

    item.querySelector('.folder-name').textContent = folder.name;
    bindItemActions(item, folder.id);
    item.onclick = () => toggleFolder(folder.id);
    container.appendChild(item);

    // 渲染子项目
    if (hasChildren) {
        const childContainer = document.createElement('div');
        childContainer.className = `folder-children ${isOpen ? 'open' : ''}`;
        childContainer.id = `folder-${folder.id}`;
        container.appendChild(childContainer);

        renderItems(children, childContainer, folderState);
    }
}

function renderFile(file, container, searchPath) {
    const item = document.createElement('div');
    const isInFolder = file.parentId && searchPath === undefined;
    item.className = `file-item ${file.id === currentFileId ? 'active' : ''} ${isInFolder ? 'in-folder' : ''}`;
    const date = new Date(file.updatedAt).toLocaleDateString('zh-CN');
    item.innerHTML = `
        <span class="file-icon">📄</span>
        <div>
            <div class="file-name"></div>
            <div class="file-meta"></div>
        </div>
        <div class="file-actions">
            <button class="icon-btn" data-rename title="重命名">✎</button>
            <button class="icon-btn" data-delete title="删除">✕</button>
        </div>
    `;
    item.querySelector('.file-name').textContent = file.name;
    item.querySelector('.file-meta').textContent = searchPath ?? date;
    bindItemActions(item, file.id);
    item.onclick = () => switchFile(file.id);
    container.appendChild(item);
}

function toggleFolder(folderId) {
    const folderState = JSON.parse(localStorage.getItem('folderState') || '{}');
    folderState[folderId] = folderState[folderId] === false ? true : false;
    localStorage.setItem('folderState', JSON.stringify(folderState));
    renderFileList();
}

// 新建下拉菜单
function toggleNewMenu() {
    const menu = document.getElementById('newMenu');
    menu.classList.toggle('show');
    if (menu.classList.contains('show')) {
        updateLocationTree();
    }
}

// 点击外部关闭菜单
document.addEventListener('click', function(e) {
    const dropdown = document.querySelector('.new-dropdown');
    if (!dropdown.contains(e.target)) {
        document.getElementById('newMenu').classList.remove('show');
    }
});

// 更新位置选择树
function updateLocationTree() {
    const tree = document.getElementById('locationTree');
    tree.innerHTML = '';

    // 根目录选项
    const rootItem = document.createElement('div');
    rootItem.className = `location-item ${selectedParentId === null ? 'selected' : ''}`;
    rootItem.innerHTML = '<span class="icon">🏠</span> 根目录 (/)';
    rootItem.onclick = (e) => { e.stopPropagation(); selectLocation(null); };
    tree.appendChild(rootItem);

    // 获取所有文件夹
    const folders = Object.values(files).filter(f => f.isFolder);

    // 递归渲染文件夹
    function renderFolderOption(folder, depth = 0) {
        const item = document.createElement('div');
        item.className = `location-item ${selectedParentId === folder.id ? 'selected' : ''}`;
        item.style.paddingLeft = (12 + depth * 16) + 'px';
        item.innerHTML = '<span class="icon">📁</span> ';
        item.append(folder.name);
        item.onclick = (e) => { e.stopPropagation(); selectLocation(folder.id); };
        tree.appendChild(item);

        // 渲染子文件夹
        const children = folders.filter(f => f.parentId === folder.id);
        children.forEach(child => renderFolderOption(child, depth + 1));
    }

    // 渲染根目录下的文件夹
    const rootFolders = folders.filter(f => !f.parentId || f.parentId === null);
    rootFolders.forEach(folder => renderFolderOption(folder));
}

// 选择位置
function selectLocation(parentId) {
    selectedParentId = parentId;
    updateLocationTree();
    // 不关闭菜单，让用户继续创建文件
}

// 切换文件
function switchFile(fileId) {
    if (fileId === currentFileId) return;
    if (currentFileId && files[currentFileId]) saveCurrentFile();

    const file = files[fileId];
    if (file) {
        currentFileId = fileId;
        fileHandle = null;
        currentFilename = file.name;
        input.value = file.content;
        filenameEl.textContent = currentFilename;
        statusEl.textContent = unsavedFiles.has(fileId) ? '待保存' : '已保存';
        statusEl.classList.toggle('saved', !unsavedFiles.has(fileId));
        render();
        renderFileList();
    }
}

// 新建文件
async function newFile() {
    // 关闭下拉菜单
    document.getElementById('newMenu').classList.remove('show');

    if (input.value.trim() !== '' && !confirm('确定要新建文件吗？当前未保存的内容将丢失。')) {
        return;
    }
    const newId = 'file_' + Date.now();
    const newFileName = prompt('请输入文件名:', '新文章.md')?.trim();
    if (!newFileName) return;

    // 使用选中的位置
    const parentId = selectedParentId;

    // 计算路径
    const parentPath = parentId && files[parentId] ? files[parentId].path + files[parentId].name + '/' : '/';
    const newPath = parentPath;

    const newFile = {
        id: newId,
        name: newFileName,
        content: '',
        isFolder: false,
        parentId: parentId,
        path: newPath
    };

    files[newId] = newFile;

    try {
        await createFile(newFile);
    } catch (error) {
        console.error('创建文件失败:', error);
    }

    switchFile(newId);
}

// 新建文件夹
async function newFolder() {
    // 关闭下拉菜单
    document.getElementById('newMenu').classList.remove('show');

    const folderName = prompt('请输入文件夹名称:', '新文件夹')?.trim();
    if (!folderName) return;

    // 使用选中的位置
    const parentId = selectedParentId;

    // 计算路径
    const parentPath = parentId && files[parentId] ? files[parentId].path + files[parentId].name + '/' : '/';
    const newPath = parentPath;

    const newId = 'folder_' + Date.now();
    const newFolder = {
        id: newId,
        name: folderName,
        content: '',
        isFolder: true,
        parentId: parentId,
        path: newPath
    };

    files[newId] = newFolder;

    try {
        await createFile(newFolder);
    } catch (error) {
        console.error('创建文件夹失败:', error);
    }

    renderFileList();
}

// 删除文件或文件夹
async function deleteFile(fileId) {
    const item = files[fileId];
    if (!item) return;

    // 获取子项目数量
    const children = Object.values(files).filter(f => f.parentId === fileId);
    const message = item.isFolder
        ? `确定要删除文件夹 "${item.name}" 吗？${children.length > 0 ? `（包含 ${children.length} 个子项目）` : ''}`
        : `确定要删除文件 "${item.name}" 吗？`;

    if (!confirm(message)) return;

    try {
        await removeFile(fileId);
    } catch (error) {
        console.error('删除失败:', error);
        statusEl.textContent = '删除失败';
        statusEl.classList.remove('saved');
        return;
    }

    const deletedIds = new Set([fileId]);
    const entries = Object.values(files);
    for (const parentId of deletedIds) {
        for (const entry of entries) {
            if (entry.parentId === parentId) deletedIds.add(entry.id);
        }
        delete files[parentId];
        unsavedFiles.delete(parentId);
    }
    if (deletedIds.has(selectedParentId)) selectedParentId = null;
    localStorage.setItem('mdFiles', JSON.stringify(files));

    // 如果删除的是当前文件，切换到其他文件
    if (currentFileId !== null && !files[currentFileId]) {
        const remainingFiles = Object.values(files).filter(f => !f.isFolder);
        if (remainingFiles.length > 0) {
            switchFile(remainingFiles[0].id);
        } else {
            currentFileId = null;
            fileHandle = null;
            currentFilename = '未命名.md';
            input.value = '';
            filenameEl.textContent = currentFilename;
            render();
        }
    }

    renderFileList();
}

// 重命名文件
function renameFile(fileId) {
    const file = files[fileId];
    if (!file) return;

    renameTargetId = fileId;
    showRenameModal();
}

function showRenameModal() {
    renameInput.value = files[renameTargetId].name;
    renameModal.classList.add('show');
    renameInput.focus();
    renameInput.select();
}

function hideRenameModal() {
    renameTargetId = null;
    renameModal.classList.remove('show');
}

async function confirmRename() {
    const newName = renameInput.value.trim();
    if (!newName) return;

    const id = renameTargetId;
    const file = files[id];
    if (file) {
        try {
            await updateFile(id, { name: newName });
            file.name = newName;
            if (id === currentFileId) {
                currentFilename = newName;
                filenameEl.textContent = newName;
            }
            renderFileList();
        } catch (error) {
            console.error('重命名失败:', error);
            statusEl.textContent = '重命名失败';
            statusEl.classList.remove('saved');
        }
    }
    hideRenameModal();
}

// 主题切换
function toggleTheme() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', currentTheme);
    document.getElementById('themeIcon').textContent = currentTheme === 'light' ? '🌙' : '☀️';
    localStorage.setItem('theme', currentTheme);
}

// 编辑模式切换
function toggleEditMode() {
    editMode = !editMode;
    const mainEl = document.querySelector('.main');
    const toggleBtn = document.getElementById('editModeToggle');
    const toggleText = document.getElementById('editModeText');

    if (editMode) {
        mainEl.classList.remove('preview-mode');
        toggleBtn.classList.add('active');
        toggleText.textContent = '预览';
        toggleBtn.querySelector('.icon').textContent = '👁️';
        input.focus();
    } else {
        mainEl.classList.add('preview-mode');
        toggleBtn.classList.remove('active');
        toggleText.textContent = '编辑';
        toggleBtn.querySelector('.icon').textContent = '✏️';
    }

    localStorage.setItem('editMode', editMode);
}

// 初始化编辑模式
function initEditMode() {
    const savedMode = localStorage.getItem('editMode');
    if (savedMode === 'true') {
        editMode = true;
        document.querySelector('.main').classList.remove('preview-mode');
        document.getElementById('editModeToggle').classList.add('active');
        document.getElementById('editModeText').textContent = '预览';
        document.getElementById('editModeToggle').querySelector('.icon').textContent = '👁️';
    } else {
        // 默认预览模式
        document.querySelector('.main').classList.add('preview-mode');
        editMode = false;
    }
}

// 初始化主题
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    currentTheme = savedTheme;
    document.documentElement.setAttribute('data-theme', currentTheme);
    document.getElementById('themeIcon').textContent = currentTheme === 'light' ? '🌙' : '☀️';
}

// 模态框事件
renameInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
        confirmRename();
    } else if (e.key === 'Escape') {
        hideRenameModal();
    }
});

renameModal.addEventListener('click', function(e) {
    if (e.target === renameModal) {
        hideRenameModal();
    }
});

// 初始化
async function init() {
    initTheme();
    initEditMode();
    await loadFilesFromCloud();
    renderFileList();
    const firstFile = Object.values(files).find(file => !file.isFolder);
    if (firstFile) {
        switchFile(firstFile.id);
    }
}


function render() {
    if (globalThis.marked && globalThis.DOMPurify) {
        output.innerHTML = globalThis.DOMPurify.sanitize(globalThis.marked.parse(input.value));
    } else {
        output.textContent = input.value;
    }
}

async function openFile() {
    if ('showOpenFilePicker' in window) {
        try {
            const [handle] = await window.showOpenFilePicker({
                types: [{
                    description: 'Markdown 文件',
                    accept: { 'text/markdown': ['.md'], 'text/plain': ['.txt'] }
                }]
            });
            const file = await handle.getFile();
            const content = await file.text();
            const newId = 'file_' + Date.now();
            const newFile = {
                id: newId,
                name: file.name,
                content: content
            };
            files[newId] = newFile;

            try {
                await createFile(newFile);
            } catch (error) {
                console.error('上传文件到云端失败:', error);
            }

            switchFile(newId);
            fileHandle = handle;
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('打开文件失败:', err);
                fileInput.click();
            }
        }
    } else {
        fileInput.click();
    }
}

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) {
        const content = e.target.result;
        const newId = 'file_' + Date.now();
        const newFile = {
            id: newId,
            name: file.name,
            content: content
        };
        files[newId] = newFile;

        try {
            await createFile(newFile);
        } catch (error) {
            console.error('上传文件到云端失败:', error);
        }

        switchFile(newId);
    };
    reader.readAsText(file);
    fileInput.value = '';
}

async function saveFile() {
    const id = currentFileId;
    const saved = await saveCurrentFile();
    if (id !== currentFileId) return;

    if (fileHandle) {
        try {
            const writable = await fileHandle.createWritable();
            await writable.write(input.value);
            await writable.close();
            return;
        } catch (err) {
            console.warn('保存到本地文件失败，尝试另存为:', err);
        }
    }
    if (confirm(saved ? '文件已保存。是否要导出到本地文件？' : '是否要导出到本地文件？')) {
        await saveAs();
    }
}

function handleSaveClick(event) {
    if (event.shiftKey) {
        saveAs();
    } else {
        saveFile();
    }
}

async function saveAs() {
    if ('showSaveFilePicker' in window) {
        try {
            fileHandle = await window.showSaveFilePicker({
                suggestedName: currentFilename,
                types: [{
                    description: 'Markdown 文件',
                    accept: { 'text/markdown': ['.md'] }
                }]
            });
            const writable = await fileHandle.createWritable();
            await writable.write(input.value);
            await writable.close();
            currentFilename = fileHandle.name;
            filenameEl.textContent = currentFilename;
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('保存失败:', err);
                fallbackSave();
            }
        }
    } else {
        fallbackSave();
    }
}

function fallbackSave() {
    const content = input.value;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 快捷键支持
document.addEventListener('keydown', function(e) {
    if (e.ctrlKey || e.metaKey) {
        if (e.key === 's' && !e.shiftKey) {
            e.preventDefault();
            saveFile();
        } else if (e.key === 'S' && e.shiftKey) {
            e.preventDefault();
            saveAs();
        } else if (e.key === 'o') {
            e.preventDefault();
            openFile();
        } else if (e.key === 'n') {
            e.preventDefault();
            newFile();
        }
    }
});

input.addEventListener('input', function() {
    render();
    autoSave();
});

const actions = { toggleNewMenu, newFile, newFolder, openFile, handleSaveClick,
    toggleEditMode, toggleTheme, hideRenameModal, confirmRename };
for (const control of document.querySelectorAll('[data-action]')) {
    control.addEventListener('click', actions[control.dataset.action]);
}
searchBox.addEventListener('input', renderFileList);
fileInput.addEventListener('change', handleFileSelect);
init();
