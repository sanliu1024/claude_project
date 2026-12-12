import assert from 'node:assert/strict';
import test from 'node:test';
import { findTextMatches } from '../src/browser/document-search.js';
import { needsSourceMode } from '../src/browser/rich-editor.js';

test('document search matches literals and retains UTF-16 offsets', () => {
    assert.deepEqual(findTextMatches('😀 a+b A+B aXb', 'a+b', false, 10), [
        { from: 13, to: 16 }, { from: 17, to: 20 }
    ]);
    assert.deepEqual(findTextMatches('A+B a+b', 'a+b', true), [{ from: 4, to: 7 }]);
    assert.deepEqual(findTextMatches('[a]{b}\\c', '[a]{b}\\c', true), [{ from: 0, to: 8 }]);
    assert.deepEqual(findTextMatches('anything', '', false), []);
});

test('underline round trips through rich mode while other raw HTML stays in source mode', () => {
    assert.equal(needsSourceMode('文字 <u>下划线</u>。'), false);
    assert.equal(needsSourceMode('文字 <u class="x">含属性</u>。'), true);
    assert.equal(needsSourceMode('<details><summary>摘要</summary></details>'), true);
    assert.equal(needsSourceMode('正文 [^1]\n\n[^1]: 注释'), true);
});
