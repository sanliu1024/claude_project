const item = (id, label, shortcut, requires = '') => ({ id, label, shortcut, requires });
const toggle = (id, label, shortcut, requires) => ({ ...item(id, label, shortcut, requires), role: 'menuitemcheckbox' });
const choice = (id, label, shortcut, requires) => ({ ...item(id, label, shortcut, requires), role: 'menuitemradio' });

export const menus = [
    { id: 'file', label: '文件', sections: [
        [item('new', '新建文档…', 'Mod+N'), item('folder', '新建文件夹…'), item('import', '打开本地文件…', 'Mod+O')],
        [item('save', '保存', 'Mod+S', 'document'), item('duplicate', '创建副本…', '', 'document'),
            item('rename', '重命名…', '', 'document'), item('delete', '删除当前文档…', '', 'document')],
        [item('markdown', '导出 Markdown', 'Mod+Shift+S', 'document'), item('html', '导出 HTML', '', 'document'),
            item('print', '打印 / 保存 PDF…', 'Mod+P', 'document')]
    ] },
    { id: 'edit', label: '编辑', sections: [
        [item('undo', '撤销', 'Mod+Z', 'editable'), item('redo', '重做', 'Mod+Shift+Z', 'editable')],
        [item('cut', '剪切', 'Mod+X', 'editable'), item('copy', '复制纯文本', 'Mod+C', 'editable'),
            item('copyMarkdown', '复制为 Markdown', 'Mod+Shift+C', 'editable'),
            item('paste', '粘贴纯文本', '', 'editable'), item('selectAll', '全选', 'Mod+A', 'editable')],
        [item('find', '查找…', 'Mod+F', 'document'), item('replace', '查找与替换…', 'Mod+H', 'editable'),
            item('nextMatch', '下一个匹配', 'F3', 'document'), item('previousMatch', '上一个匹配', 'Shift+F3', 'document')]
    ] },
    { id: 'paragraph', label: '段落', sections: [
        [choice('heading0', '正文', 'Mod+Alt+0', 'rich'),
            ...Array.from({ length: 6 }, (_, i) => choice('heading' + (i + 1), '标题 ' + (i + 1), 'Mod+Alt+' + (i + 1), 'rich'))],
        [toggle('blockquote', '引用', '', 'rich'), toggle('bulletList', '无序列表', 'Mod+Shift+8', 'rich'),
            toggle('orderedList', '有序列表', 'Mod+Shift+7', 'rich'), toggle('taskList', '任务清单', '', 'rich'),
            item('indent', '增加列表缩进', '', 'rich'), item('outdent', '减少列表缩进', '', 'rich')],
        [item('codeBlock', '代码块…', '', 'rich'), item('codeLanguage', '设置代码语言…', '', 'code'),
            item('blockMath', '独立公式…', '', 'rich'), item('table', '插入表格', '', 'rich'),
            item('rule', '分隔线', '', 'rich'), item('lineBreak', '段内换行', 'Shift+Enter', 'rich')],
        [item('addRowAfter', '下方加行', '', 'table'), item('addColumnAfter', '右侧加列', '', 'table'),
            item('deleteRow', '删除行', '', 'table'), item('deleteColumn', '删除列', '', 'table'),
            item('deleteTable', '删除表格', '', 'table')]
    ] },
    { id: 'format', label: '格式', sections: [
        [toggle('bold', '粗体', 'Mod+B', 'rich'), toggle('italic', '斜体', 'Mod+I', 'rich'),
            toggle('underline', '下划线', 'Mod+U', 'rich'), toggle('strike', '删除线', '', 'rich'),
            toggle('code', '行内代码', '', 'rich'), item('clearMarks', '清除文字格式', '', 'rich')],
        [item('link', '插入或修改链接…', 'Mod+K', 'rich'), item('unlink', '移除链接', '', 'rich'),
            item('image', '插入图片链接…', '', 'rich'), item('inlineMath', '行内公式…', '', 'rich')]
    ] },
    { id: 'view', label: '视图', sections: [
        [choice('write', '富文本编辑', '', 'document'), choice('source', 'Markdown 源码', 'Mod+/', 'document'),
            choice('read', '阅读模式', '', 'document')],
        [toggle('sidebar', '显示侧栏'), item('files', '显示文件列表'), item('outline', '显示文档大纲'),
            toggle('toolbar', '显示格式工具栏'), toggle('focus', '专注模式', 'F8'),
            toggle('typewriter', '打字机模式', 'F9'), toggle('fullscreen', '全屏', '', 'fullscreen')],
        [item('zoomIn', '放大文档'), item('zoomOut', '缩小文档'), item('zoomReset', '恢复文档大小')]
    ] },
    { id: 'theme', label: '主题', sections: [
        [choice('light', '浅色'), choice('paper', '暖纸'), choice('dark', '深色'), choice('slate', '石板') ]
    ] },
    { id: 'help', label: '帮助', sections: [
        [item('shortcuts', '键盘快捷键…'), item('syntax', 'Markdown 语法速查…'), item('about', '关于墨页…')]
    ] }
];

export function createMenubar(element, { enabled, checked, execute }) {
    const platformMod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
    const triggers = [];
    let popup;
    let openIndex = -1;
    let returnFocus;

    const formatShortcut = shortcut => shortcut.replace('Mod', platformMod);
    const validItems = () => [...popup.querySelectorAll('button:not([disabled])')];

    function close(focus = false) {
        if (openIndex < 0) return;
        const index = openIndex;
        openIndex = -1;
        triggers[index].setAttribute('aria-expanded', 'false');
        popup.remove();
        popup = null;
        if (focus) triggers[index].focus();
    }

    function place() {
        if (!popup) return;
        const anchor = triggers[openIndex].getBoundingClientRect();
        popup.style.top = anchor.bottom + 5 + 'px';
        popup.style.left = Math.max(5, Math.min(anchor.left, innerWidth - popup.offsetWidth - 5)) + 'px';
        popup.style.maxHeight = Math.max(120, innerHeight - anchor.bottom - 13) + 'px';
    }

    function setTrigger(index) {
        for (const [i, trigger] of triggers.entries()) trigger.tabIndex = i === index ? 0 : -1;
    }

    function show(index, first = 'first') {
        if (openIndex < 0) returnFocus = document.activeElement;
        close();
        openIndex = index;
        setTrigger(index);
        const trigger = triggers[index];
        const menu = menus[index];
        trigger.setAttribute('aria-expanded', 'true');
        popup = document.createElement('div');
        popup.id = 'menu-popup-' + menu.id;
        popup.className = 'command-menu';
        popup.setAttribute('role', 'menu');
        popup.setAttribute('aria-labelledby', trigger.id);

        for (const [sectionIndex, section] of menu.sections.entries()) {
            if (sectionIndex) {
                const separator = document.createElement('div');
                separator.className = 'command-separator';
                separator.setAttribute('role', 'separator');
                popup.append(separator);
            }
            for (const item of section) {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.command = item.id;
                button.tabIndex = -1;
                button.disabled = !enabled(item);
                button.setAttribute('role', item.role ?? 'menuitem');
                if (item.role) button.setAttribute('aria-checked', String(checked(item.id)));
                const label = document.createElement('span');
                label.textContent = item.label;
                button.append(label);
                if (item.shortcut) {
                    const hint = document.createElement('kbd');
                    hint.textContent = formatShortcut(item.shortcut);
                    button.append(hint);
                }
                button.onclick = () => {
                    close();
                    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
                    execute(item.id);
                };
                popup.append(button);
            }
        }
        element.append(popup);
        place();
        const buttons = validItems();
        (first === 'last' ? buttons.at(-1) : buttons[0])?.focus({ preventScroll: true });
        if (!buttons.length) trigger.focus();
    }

    for (const [index, menu] of menus.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'menu-trigger-' + menu.id;
        button.className = 'command-trigger';
        button.textContent = menu.label;
        button.tabIndex = index ? -1 : 0;
        button.setAttribute('role', 'menuitem');
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-controls', 'menu-popup-' + menu.id);
        button.onpointerdown = event => {
            if (event.pointerType === 'mouse') event.preventDefault();
        };
        button.onclick = () => openIndex === index ? close(true) : show(index);
        button.onpointerenter = event => {
            if (event.pointerType === 'mouse' && openIndex >= 0 && openIndex !== index) show(index);
        };
        triggers.push(button);
        element.append(button);
    }

    element.addEventListener('keydown', event => {
        const trigger = triggers.indexOf(event.target);
        const inMenu = trigger < 0 && openIndex >= 0;
        const index = inMenu ? openIndex : trigger;
        if (index < 0) return;

        if (event.key === 'Tab') {
            const tabTrigger = triggers[index];
            if (inMenu) tabTrigger.focus();
            close();
            return;
        }
        if (event.key === 'Escape' && openIndex >= 0) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
            return;
        }

        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft' ||
            (!inMenu && (event.key === 'Home' || event.key === 'End'))) {
            event.preventDefault();
            const direction = event.key === 'ArrowLeft' ? -1 : 1;
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? triggers.length - 1 :
                (index + direction + triggers.length) % triggers.length;
            if (inMenu) show(next);
            else {
                close();
                setTrigger(next);
                triggers[next].focus();
            }
            return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' ||
            (inMenu && (event.key === 'Home' || event.key === 'End'))) {
            event.preventDefault();
            const direction = event.key === 'ArrowUp' ? -1 : 1;
            if (!inMenu) {
                show(index, direction < 0 ? 'last' : 'first');
                return;
            }
            const buttons = validItems();
            const current = buttons.indexOf(event.target);
            const target = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1) :
                buttons[(current + direction + buttons.length) % buttons.length];
            target?.focus();
        }
    });

    document.addEventListener('pointerdown', event => {
        if (!element.contains(event.target)) close();
    });
    window.addEventListener('resize', place);
}
