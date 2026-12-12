import { Editor } from '@tiptap/core';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { Image } from '@tiptap/extension-image';
import { Mathematics } from '@tiptap/extension-mathematics';
import { TableKit } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Markdown } from '@tiptap/markdown';
import { StarterKit } from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const lowlight = createLowlight(common);

export function needsSourceMode(markdown) {
    if (/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)/.test(markdown)) return true;
    const tokens = marked.lexer(markdown);
    if (Object.keys(tokens.links).length) return true;
    let sourceOnly = false;
    marked.walkTokens(tokens, token => {
        if ((token.type === 'html' && (token.block || !/^<\/?u>$/i.test(token.raw))) ||
            (token.type !== 'code' && token.type !== 'codespan' &&
            typeof token.text === 'string' && /\[\^[^\]]+\]/.test(token.text))) sourceOnly = true;
    });
    return sourceOnly;
}

export function markdownHeadings(markdown) {
    const headings = [];
    marked.walkTokens(marked.lexer(markdown), token => {
        if (token.type === 'heading') headings.push({ level: token.depth, text: token.text });
    });
    return headings;
}

export function renderMarkdown(markdown) {
    return DOMPurify.sanitize(marked.parse(markdown));
}

export function createRichEditor(element, { onUpdate, onSelection, onCodeLanguage }) {
    let editor;

    function editMath(node, pos, block) {
        if (!editor.isEditable) return;
        const latex = window.prompt('编辑 LaTeX 公式', node.attrs.latex);
        if (latex === null) return;
        if (block) editor.commands.updateBlockMath({ latex, pos });
        else editor.commands.updateInlineMath({ latex, pos });
    }

    editor = new Editor({
        element,
        content: '',
        contentType: 'markdown',
        extensions: [
            StarterKit.configure({
                codeBlock: false,
                link: { openOnClick: false }
            }),
            Markdown.configure({ markedOptions: { gfm: true } }),
            Image.configure({ inline: true }),
            TableKit.configure({ table: { resizable: false } }),
            TaskList,
            TaskItem.configure({ nested: true }),
            CodeBlockLowlight.configure({ lowlight }),
            Mathematics.configure({
                katexOptions: { throwOnError: false, trust: false },
                inlineOptions: { onClick: (node, pos) => editMath(node, pos, false) },
                blockOptions: { onClick: (node, pos) => editMath(node, pos, true) }
            })
        ],
        editorProps: {
            attributes: {
                class: 'prose',
                'aria-label': 'Markdown 富文本编辑器',
                role: 'textbox',
                'aria-multiline': 'true'
            },
            handleDoubleClick(_view, _pos, event) {
                if (!editor.isEditable || !event.target.closest('pre')) return false;
                onCodeLanguage();
                return true;
            }
        },
        onUpdate: ({ editor }) => onUpdate(editor.getMarkdown()),
        onTransaction: ({ editor }) => onSelection(editor)
    });
    return editor;
}

function promptUrl(label, protocols, value = '') {
    const address = window.prompt(label, value)?.trim();
    if (!address) return;
    try {
        if (protocols.includes(new URL(address, document.baseURI).protocol)) return address;
    } catch {
        // Let the user correct an invalid URL.
    }
    window.alert('请输入有效的网址');
}

export function runFormat(editor, action) {
    const chain = editor.chain().focus();
    const commands = {
        undo: 'undo', redo: 'redo', bold: 'toggleBold', italic: 'toggleItalic', underline: 'toggleUnderline',
        strike: 'toggleStrike', code: 'toggleCode', bulletList: 'toggleBulletList',
        orderedList: 'toggleOrderedList', taskList: 'toggleTaskList',
        blockquote: 'toggleBlockquote', rule: 'setHorizontalRule', lineBreak: 'setHardBreak',
        clearMarks: 'unsetAllMarks',
        addRowAfter: 'addRowAfter', addColumnAfter: 'addColumnAfter',
        deleteRow: 'deleteRow', deleteColumn: 'deleteColumn', deleteTable: 'deleteTable'
    };
    if (commands[action]) return chain[commands[action]]().run();
    if (action.startsWith('heading')) {
        const level = Number(action.slice(7));
        return level ? chain.setHeading({ level }).run() : chain.setParagraph().run();
    }
    if (action === 'unlink') return chain.extendMarkRange('link').unsetLink().run();
    if (action === 'indent' || action === 'outdent') {
        const type = editor.isActive('taskItem') ? 'taskItem' : 'listItem';
        return action === 'indent' ? chain.sinkListItem(type).run() : chain.liftListItem(type).run();
    }

    if (action === 'table') return chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    if (action === 'link') {
        const href = promptUrl('输入链接地址', ['https:', 'http:', 'mailto:', 'tel:'], editor.getAttributes('link').href);
        if (!href) return false;
        if (editor.state.selection.empty && !editor.isActive('link')) {
            return chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        }
        return chain.extendMarkRange('link').setLink({ href }).run();
    }
    if (action === 'image') {
        const src = promptUrl('输入图片网址', ['https:', 'http:']);
        if (!src) return false;
        const alt = window.prompt('图片说明', '') ?? '';
        return chain.setImage({ src, alt }).run();
    }
    if (action === 'codeBlock' || action === 'codeLanguage') {
        const language = window.prompt('代码语言（例如 javascript、python、mermaid）',
            editor.getAttributes('codeBlock').language ?? '')?.trim();
        if (language === undefined) return false;
        if (editor.isActive('codeBlock')) return chain.updateAttributes('codeBlock', { language }).run();
        return chain.setCodeBlock({ language }).run();
    }
    if (action === 'inlineMath' || action === 'blockMath') {
        const latex = window.prompt('输入 LaTeX 公式')?.trim();
        if (!latex) return false;
        return action === 'inlineMath' ? chain.insertInlineMath({ latex }).run() : chain.insertBlockMath({ latex }).run();
    }
    return false;
}
