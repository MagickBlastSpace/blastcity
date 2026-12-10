export interface GenerationGroupsData {
    colorGroupColors: string[];
    itemGroups: Record<string, string[]>;
}

type GroupLevel = {
    id?: string | number;
    generationGroups?: GenerationGroupsData | null;
    specialTiles: { id: string; row: number; col: number }[];
    refillPools: string[][];
};

const COLORS = new Set(['yellow', 'red', 'blue', 'green', 'purple']);
const GROUP_ITEMS = new Set(['yellow', 'red', 'blue', 'green', 'purple', 'bomb', 'rocket_horizontal', 'rocket_vertical', 'discoball', 'crystalball', 'crystalball_yellow', 'crystalball_red', 'crystalball_blue', 'crystalball_green', 'crystalball_purple', 'gargoyle', 'hive', 'lamp', 'pumpkin', 'shell']);
const COLOR_REF = /^color_group_([1-6])$/;
const ITEM_REF = /^group_([1-9]|1[01])$/;

function check(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(`[LEVEL GROUPS] ${message}`);
}

export function isGroupReference(id: string): boolean {
    return typeof id === 'string' && (id.startsWith('color_group_') || id.startsWith('group_'));
}

function parseColors(value: unknown, label: string): string[] {
    check(Array.isArray(value) && value.length > 0, `${label}: empty or invalid color list`);
    check(value.every(id => typeof id === 'string' && COLORS.has(id)), `${label}: unsupported color`);
    check(new Set(value).size === value.length, `${label}: duplicate colors require weighted selection`);
    return [...value];
}

export function parseGenerationGroups(raw: unknown): GenerationGroupsData | null {
    if (raw === null || raw === undefined) return null;
    check(typeof raw === 'object' && !Array.isArray(raw), 'invalid generationGroups');
    const data = raw as Record<string, unknown>;
    check(Object.keys(data).every(key => key === 'colorGroupColors' || key === 'itemGroups'), 'unsupported generationGroups fields');
    const palette = parseColors(data.colorGroupColors, 'colorGroupColors');
    check(data.itemGroups !== null && typeof data.itemGroups === 'object' && !Array.isArray(data.itemGroups), 'invalid itemGroups');
    const itemGroups: Record<string, string[]> = {};
    const rawGroups = data.itemGroups as Record<string, unknown>;
    for (const id of Object.keys(rawGroups)) {
        const items = rawGroups[id];
        check(ITEM_REF.test(id), `invalid group ID ${id}`);
        check(Array.isArray(items) && items.length > 0 && items.length <= 10000, `${id}: invalid weighted item list`);
        check(items.every(item => typeof item === 'string' && GROUP_ITEMS.has(item)), `${id}: unsupported group items: ${JSON.stringify(items.filter(item => typeof item !== 'string' || !GROUP_ITEMS.has(item)))}`);
        itemGroups[id] = [...items];
    }
    return { colorGroupColors: palette, itemGroups };
}

export function resolveLevelGroups<T extends GroupLevel>(level: T, random: () => number = Math.random): T {
    const placements = level.specialTiles ?? [];
    const pools = level.refillPools ?? [];
    const refs = placements.map(t => t.id).concat(...pools).filter(isGroupReference);
    if (!refs.length && level.generationGroups == null) return level;

    const data = parseGenerationGroups(level.generationGroups);
    check(data, `level ${level.id ?? ''}: group reference without generationGroups`);
    for (const id of refs) {
        check(COLOR_REF.test(id) || (ITEM_REF.test(id) && Object.prototype.hasOwnProperty.call(data.itemGroups, id)), `unknown group reference ${id}`);
    }

    const pickIndex = (length: number): number => {
        const value = random();
        check(Number.isFinite(value) && value >= 0 && value < 1, 'random value must be in [0, 1)');
        return Math.floor(value * length);
    };
    const palette = data.colorGroupColors;
    const shift = refs.some(id => COLOR_REF.test(id)) ? pickIndex(palette.length) : 0;

    const resolveId = (id: string): string => {
        const match = COLOR_REF.exec(id);
        if (match) return palette[(shift + Number(match[1]) - 1) % palette.length];
        if (ITEM_REF.test(id)) {
            const group = data.itemGroups[id];
            return group[pickIndex(group.length)];
        }
        return id;
    };

    return {
        ...level,
        specialTiles: placements.map(tile => ({ ...tile, id: resolveId(tile.id) })),
        refillPools: pools.map(pool => pool.map(resolveId)),
        generationGroups: null,
    };
}
