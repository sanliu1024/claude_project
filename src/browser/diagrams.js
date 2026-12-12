import mermaid from 'mermaid';
import DOMPurify from 'dompurify';

let diagramSequence = 0;

export async function renderDiagrams(article) {
    const diagrams = [...article.querySelectorAll('pre > code.language-mermaid')];
    if (!diagrams.length) return;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, htmlLabels: false,
        theme: ['dark', 'slate'].includes(document.documentElement.dataset.theme) ? 'dark' : 'neutral' });

    for (const code of diagrams) {
        const block = code.parentElement;
        try {
            const { svg } = await mermaid.render('markdown-diagram-' + (++diagramSequence), code.textContent);
            if (code.parentElement !== block) continue;
            const figure = document.createElement('figure');
            figure.className = 'diagram';
            figure.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } });
            block.replaceWith(figure);
        } catch {
            block.classList.add('diagram-error');
        }
    }
}
