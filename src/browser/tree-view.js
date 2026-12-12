function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

function icon(name) {
    const node = element('i');
    node.dataset.lucide = name;
    return node;
}

function button(text, iconName, title) {
    const node = element('button');
    node.type = 'button';
    if (iconName) node.append(icon(iconName));
    if (text) node.append(element('span', '', text));
    if (title) {
        node.title = title;
        node.setAttribute('aria-label', title);
    }
    return node;
}

export function folderNames(files, parentId) {
    const names = [];
    const seen = new Set();
    for (let id = parentId; id && !seen.has(id); id = files.get(id)?.parentId) {
        const folder = files.get(id);
        if (!folder) break;
        seen.add(id);
        names.unshift(folder.name);
    }
    return names;
}

export function renderTree(container, { files, activeId, expanded, query, onOpen, onToggle, onRename, onDelete }) {
    const list = document.createDocumentFragment();
    const children = new Map();
    for (const file of files.values()) {
        const parentId = files.get(file.parentId)?.isFolder ? file.parentId : null;
        if (!children.has(parentId)) children.set(parentId, []);
        children.get(parentId).push(file);
    }

    function renderRow(file, depth, searching) {
        const row = element('div', 'file-row');
        row.style.setProperty('--depth', Math.min(depth, 12));
        row.classList.toggle('active', file.id === activeId);
        const open = file.isFolder && expanded.has(file.id);
        const item = button(file.name, file.isFolder ? (open ? 'folder-open' : 'folder') : 'file-text');
        item.className = 'file-entry';
        if (file.id === activeId) item.setAttribute('aria-current', 'true');
        if (file.isFolder) item.setAttribute('aria-expanded', String(open));
        item.title = file.name;
        item.onclick = () => file.isFolder ? onToggle(file.id) : onOpen(file.id);
        if (searching && file.parentId) {
            const path = folderNames(files, file.parentId).join(' / ');
            if (path) item.append(element('small', 'file-path', path));
        }
        if (file.localOnly) item.append(element('small', 'local-badge', '本机'));
        const actions = element('div', 'row-actions');
        const rename = button('', 'pencil', '重命名 ' + file.name);
        rename.onclick = () => onRename(file.id);
        const remove = button('', 'trash-2', '删除 ' + file.name);
        remove.onclick = () => onDelete(file.id);
        actions.append(rename, remove);
        row.append(item, actions);
        list.append(row);
        return open;
    }

    function renderBranch(parentId, depth) {
        const siblings = children.get(parentId) ?? [];
        siblings.sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, 'zh'));
        for (const file of siblings) {
            if (renderRow(file, depth, false)) renderBranch(file.id, depth + 1);
        }
    }

    if (query) {
        for (const file of files.values()) {
            if (!file.isFolder && file.name.toLocaleLowerCase().includes(query)) renderRow(file, 0, true);
        }
    } else {
        renderBranch(null, 0);
    }

    if (!list.childNodes.length) list.append(element('p', 'empty-list', query ? '没有匹配的文档' : '还没有文档'));
    container.replaceChildren(list);
}

export function renderOutline(container, headings, onJump) {
    const rows = headings.map((heading, index) => {
        const item = button(heading.text || '空标题');
        item.style.setProperty('--depth', heading.level - 1);
        item.onclick = () => onJump(index);
        return item;
    });
    container.replaceChildren(...(rows.length ? rows : [element('p', 'empty-list', '这篇文档还没有标题')]));
}
