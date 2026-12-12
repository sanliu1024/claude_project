import { menus } from './menubar.js';

export async function useClipboard(command, { source, editor }) {
    const snapshot = source ? source.value : editor.state.doc;
    const range = source ? { from: source.selectionStart, to: source.selectionEnd } : editor.state.selection;
    if (command === 'paste') {
        const text = await navigator.clipboard.readText();
        if (source) {
            if (source.value !== snapshot || source.hidden) return;
            source.focus();
            source.setSelectionRange(range.from, range.to);
            if (!document.execCommand('insertText', false, text)) {
                source.setRangeText(text, range.from, range.to, 'end');
                source.dispatchEvent(new Event('input', { bubbles: true }));
            }
        } else if (editor.isEditable && editor.state.doc === snapshot) {
            editor.commands.setTextSelection(range);
            editor.view.pasteText(text);
        }
        return;
    }

    if (range.from === range.to) return;
    const text = source ? source.value.slice(range.from, range.to) :
        command === 'copyMarkdown'
            ? editor.markdown.serialize({ type: 'doc', content: range.content().content.toJSON() })
            : editor.state.doc.textBetween(range.from, range.to, '\n');
    await navigator.clipboard.writeText(text);
    if (command !== 'cut') return;

    if (source && source.value === snapshot && !source.hidden) {
        source.focus();
        source.setSelectionRange(range.from, range.to);
        if (!document.execCommand('delete')) {
            source.setRangeText('', range.from, range.to, 'end');
            source.dispatchEvent(new Event('input', { bubbles: true }));
        }
    } else if (!source && editor.isEditable && editor.state.doc === snapshot) {
        editor.commands.deleteRange(range);
    }
}

const syntax = [
    ['标题', '# 标题'], ['粗体 / 斜体', '**粗体** / *斜体*'], ['删除线', '~~删除线~~'],
    ['下划线', '<u>下划线</u>'], ['引用', '> 引用'], ['任务清单', '- [ ] 待办'],
    ['链接', '[文字](https://example.com)'], ['图片', '![说明](图片地址)'],
    ['代码块', '\x60\x60\x60javascript … \x60\x60\x60（围栏各占一行）'],
    ['行内 / 独立公式', '$x^2$ / $$…$$'], ['Mermaid', '\x60\x60\x60mermaid（在阅读模式渲染）']
];

export function showHelp(dialog, command) {
    const headings = { shortcuts: '键盘快捷键', syntax: 'Markdown 语法速查', about: '关于墨页' };
    dialog.querySelector('h2').textContent = headings[command];
    const content = dialog.querySelector('#helpContent');
    if (command === 'about') {
        const description = document.createElement('p');
        description.textContent = '墨页是一个网页 Markdown 编辑器。支持富文本、源码和阅读模式。已上传的文档保存在当前共享工作区。';
        content.replaceChildren(description);
    } else {
        const shortcutRows = () => menus.flatMap(menu => menu.sections.flat()
            .filter(item => item.shortcut)
            .map(item => [item.label.replace('…', ''), item.shortcut]));
        const entries = command === 'syntax' ? syntax : shortcutRows();
        const list = document.createElement('dl');
        const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
        for (const [label, value] of entries) {
            const term = document.createElement('dt');
            term.textContent = label;
            const definition = document.createElement('dd');
            const code = document.createElement(command === 'syntax' ? 'code' : 'kbd');
            code.textContent = value.replace('Mod', mod);
            definition.append(code);
            list.append(term, definition);
        }
        content.replaceChildren(list);
    }
    dialog.showModal();
}
