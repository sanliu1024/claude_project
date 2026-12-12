export function findTextMatches(text, query, caseSensitive, offset = 0) {
    if (!query) return [];
    const literal = query.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(literal, caseSensitive ? 'gu' : 'giu');
    return Array.from(text.matchAll(pattern), match => ({
        from: offset + match.index,
        to: offset + match.index + match[0].length
    }));
}

export function createDocumentSearch({ panel, rich, source, reader, getMode, onSourceEdit }) {
    const field = panel.querySelector('#findText');
    const replacement = panel.querySelector('#replacementText');
    const sensitive = panel.querySelector('#findCase');
    const count = panel.querySelector('#findCount');
    const replaceFields = panel.querySelector('#replaceFields');
    let index = -1;
    let userWantsReplace = false;
    let returnFocus;
    let selectedRange;

    function findInReader(query) {
        const walker = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                return node.parentElement.closest('svg, math, style, [aria-hidden="true"]')
                    ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
            }
        });
        const blocks = [];
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const parent = node.parentElement.closest('p,h1,h2,h3,h4,h5,h6,pre,li,td,th,figcaption,blockquote') ?? reader;
            if (blocks.at(-1)?.parent !== parent) blocks.push({ parent, text: '', nodes: [] });
            const block = blocks.at(-1);
            block.nodes.push({ node, offset: block.text.length });
            block.text += node.data;
        }
        let offset = 0;
        return blocks.flatMap(block => {
            const matches = findTextMatches(block.text, query, sensitive.checked).map(({ from, to }) => {
                const start = block.nodes.findLast(part => part.offset <= from);
                const end = block.nodes.findLast(part => part.offset < to);
                return { from: offset + from, to: offset + to, start, end,
                    startOffset: from - start.offset, endOffset: to - end.offset };
            });
            offset += block.text.length + 1;
            return matches;
        });
    }

    function find() {
        const query = field.value;
        if (!query) return [];
        const mode = getMode();
        if (mode === 'source') return findTextMatches(source.value, query, sensitive.checked);
        if (mode === 'read') return findInReader(query);
        const matches = [];
        rich.state.doc.descendants((node, pos) => {
            if (!node.isTextblock) return true;
            const text = node.textBetween(0, node.content.size, '', '\uFFFC');
            matches.push(...findTextMatches(text, query, sensitive.checked, pos + 1));
            return false;
        });
        return matches;
    }

    function showCount(total) {
        count.textContent = field.value ? (index >= 0 ? (index + 1) + ' / ' : '') + total + ' 项' : '';
    }

    function refresh(clearIndex = true) {
        if (panel.hidden) return;
        replaceFields.hidden = !userWantsReplace || getMode() === 'read';
        if (clearIndex) {
            index = -1;
            selectedRange = undefined;
        }
        showCount(find().length);
    }

    function select(match) {
        const mode = getMode();
        selectedRange = match;
        if (mode === 'source') {
            source.focus({ preventScroll: true });
            source.setSelectionRange(match.from, match.to);
        } else if (mode === 'write') {
            rich.chain().focus().setTextSelection(match).scrollIntoView().run();
        } else {
            const range = document.createRange();
            range.setStart(match.start.node, match.startOffset);
            range.setEnd(match.end.node, match.endOffset);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            match.start.node.parentElement.scrollIntoView({ block: 'center' });
        }
    }

    function navigate(direction) {
        if (panel.hidden) open(false);
        const matches = find();
        if (!matches.length) return;
        const currentPosition = getMode() === 'source' ? source.selectionStart :
            getMode() === 'write' ? rich.state.selection.from : 0;
        if (index >= 0) index = (index + direction + matches.length) % matches.length;
        else if (direction > 0) index = Math.max(0, matches.findIndex(match => match.from >= currentPosition));
        else if (getMode() === 'read') index = matches.length - 1;
        else {
            const previous = matches.findLastIndex(match => match.from <= currentPosition);
            index = previous < 0 ? matches.length - 1 : previous;
        }
        select(matches[index]);
        showCount(matches.length);
    }

    function replace(all) {
        if (getMode() === 'read') return;
        const matches = find();
        if (!matches.length) return;
        const current = matches.find(match => match.from === selectedRange?.from && match.to === selectedRange?.to);
        const targets = all ? matches : [current ?? matches[0]];
        const text = replacement.value;
        if (getMode() === 'source') {
            const first = targets[0].from;
            const last = targets.at(-1).to;
            let result = '';
            let start = first;
            for (const target of targets) {
                result += source.value.slice(start, target.from) + text;
                start = target.to;
            }
            source.focus({ preventScroll: true });
            source.setSelectionRange(first, last);
            const command = result ? 'insertText' : 'delete';
            if (!document.execCommand(command, false, result)) {
                source.setRangeText(result, first, last, 'end');
                onSourceEdit(source.value);
            }
        } else {
            let transaction = rich.state.tr;
            for (const match of [...targets].reverse()) transaction = transaction.insertText(text, match.from, match.to);
            rich.view.dispatch(transaction);
        }
        index = -1;
        refresh();
        if (!all && find().length) navigate(1);
    }

    function open(showReplace) {
        if (panel.hidden) returnFocus = document.activeElement;
        const selected = getMode() === 'source' ? source.value.slice(source.selectionStart, source.selectionEnd) :
            getMode() === 'write' ? rich.state.doc.textBetween(rich.state.selection.from, rich.state.selection.to, '\n') : '';
        if (!field.value && selected && !selected.includes('\n')) field.value = selected;
        userWantsReplace = showReplace;
        panel.hidden = false;
        refresh();
        field.focus();
        field.select();
    }

    function close() {
        if (panel.hidden) return;
        panel.hidden = true;
        if (returnFocus?.isConnected && !returnFocus.closest('[hidden]')) returnFocus.focus();
    }

    field.oninput = () => refresh();
    sensitive.onchange = () => refresh();
    panel.querySelector('#findNext').onclick = () => navigate(1);
    panel.querySelector('#findPrevious').onclick = () => navigate(-1);
    panel.querySelector('#findClose').onclick = close;
    panel.querySelector('#replaceOne').onclick = () => replace(false);
    panel.querySelector('#replaceAll').onclick = () => replace(true);
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            close();
        }
        if (event.key === 'Enter' && (event.target === field || event.target === replacement)) {
            event.preventDefault();
            if (event.target === field) navigate(event.shiftKey ? -1 : 1);
            else replace(false);
        }
    });
    return { open, close, refresh, navigate };
}
