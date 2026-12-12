export function collectSubtreeIds(items, rootId) {
    const children = new Map();
    for (const item of items) {
        if (!children.has(item.parent_id)) children.set(item.parent_id, []);
        children.get(item.parent_id).push(item.id);
    }

    const ids = new Set([rootId]);
    for (const id of ids) {
        for (const childId of children.get(id) ?? []) ids.add(childId);
    }
    return ids;
}
