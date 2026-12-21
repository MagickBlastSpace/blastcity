import { Node, Sprite, UITransform, Vec3 } from 'cc';

// Same reference profile and responsive scale as TeamTreasure.
export function gamePopupCardBounds(width: number, height: number) {
    const standardScale = width < height
        ? Math.min((width / height < 0.65 ? 0.94 : 0.72) * width / 1560, 0.78 * height / 1960)
        : Math.min(0.58 * width / 1560, 0.8 * height / 1960);
    return {
        width: 1560 * standardScale,
        height: Math.min(2160 * standardScale, height * 0.9),
    };
}

type Child = { node: Node; position: Vec3; scale: Vec3; height: number; width: number };
type Options = { top?: Node | null; bottom?: Node | null; frame?: Node | null; victory?: boolean; briefing?: boolean };
type Fit = { scale: number; centerY: number };
type State = { width: number; height: number; children: Child[]; key: string; fit: Fit };
const layouts = new WeakMap<Node, State>();

function capture(node: Node): Child {
    const transform = node.getComponent(UITransform);
    return { node, position: node.position.clone(), scale: node.scale.clone(),
        height: transform?.height ?? 0, width: transform?.width ?? 0 };
}

/**
 * Normalize the MAIN frame, not the combined stack, to the TeamTreasure profile.
 * Additional panels retain their original aspect ratios and their own content geometry.
 * If the entire stack would overflow the screen, prefer the reference main-frame
 * scale; compact the accessories first, then cap the entire stack uniformly.
 */
export function fitGamePopupCard(card: Node, width: number, height: number, options: Options = {}): Fit {
    let state = layouts.get(card);
    const transform = card.getComponent(UITransform)!;
    if (!state) {
        state = { width: transform.width, height: transform.height,
            children: card.children.map(capture),
            key: '', fit: { scale: 1, centerY: 0 } };
        layouts.set(card, state);
    }

    if (width <= 0 || height <= 0) return state.fit;
    const topActive = !!options.top?.active;
    const bottomActive = !!options.bottom?.active;
    // The alternate event banners have their own artwork; the blue backing belongs
    // to the Athena gift. Never resize or scale individual event banner children.
    const bottom = options.bottom;
    const altEvent = !!(options.briefing && bottomActive &&
        (bottom?.getChildByName('Lightning')?.active || bottom?.getChildByName('SkyRace')?.active));
    if (options.briefing && bottom) {
        const backing = bottom.getComponent(Sprite);
        if (backing) backing.enabled = !altEvent;
    }
    const key = [width, height, topActive, bottomActive, altEvent].join(':');
    if (state.key === key) return state.fit;

    const bounds = gamePopupCardBounds(width, height);
    const referenceScale = bounds.width / state.width;
    // Do not deduct any accessory height here. Preserve the reference aspect ratio.
    const mainHeight = bounds.height / referenceScale;
    const ratio = mainHeight / state.height;
    const baseWidth = state.width;
    transform.setContentSize(baseWidth, mainHeight);
    options.frame?.getComponent(UITransform)?.setContentSize(baseWidth, mainHeight);

    let upper = mainHeight / 2;
    let lower = -mainHeight / 2;
    let left = -baseWidth / 2;
    let right = baseWidth / 2;
    for (const child of state.children) {
        const { node, position, scale: source } = child;
        if (!node.isValid || node === options.top || node === options.bottom || node === options.frame) continue;
        let y = position.y;
        let x = position.x;
        if (options.victory && node.name === 'PlayBtn') y = -485;
        // Match the ribbon position without shrinking the title, buttons, goals or boosters.
        y *= ratio;
        if (options.briefing && node.name === 'GoldBow') {
            // Decor can protrude above the frame, but not outside the phone viewport.
            const halfWidth = child.width * Math.abs(source.x) / 2;
            if (width < height) x = Math.max(x, -width * 0.49 / referenceScale + halfWidth);
            upper = Math.max(upper, y + child.height * Math.abs(source.y) / 2);
            left = Math.min(left, x - halfWidth);
            right = Math.max(right, x + halfWidth);
        }
        node.setPosition(x, y, position.z);
        // Keep the approved original size of ALL inner elements. The root alone
        // controls the uniform viewport scale. Avoid changing button press scale.
    }

    function getSlot(node: Node | null | undefined, active: boolean, sign: number) {
        const original = state!.children.find(s => s.node === node);
        if (!active || !original) return null;
        const h = original.height * Math.abs(original.scale.y);
        // Retain original placement relative to the frame edge (the source art
        // includes transparent padding on the lower event/pass sprites).
        const offset = Math.max(0, sign * original.position.y - state!.height / 2);
        return { original, offset, extent: offset + h / 2 };
    }
    const top = getSlot(options.top, topActive, 1);
    const foot = getSlot(options.bottom, bottomActive, -1);
    // Only the accessory group can become compact; its background, text and
    // icons all receive the SAME uniform scale. No UITransform height mutations.
    const spare = height * 0.98 / referenceScale - (upper - lower);
    const reserve = (top?.extent ?? 0) + (foot?.extent ?? 0);
    const accessoryScale = reserve > 0 ? Math.max(0.74, Math.min(1, spare / reserve)) : 1;

    function place(slot: ReturnType<typeof getSlot>, sign: number) {
        if (!slot) return;
        const { node, position, scale } = slot.original;
        const center = sign * (mainHeight / 2 + slot.offset * accessoryScale);
        node.setPosition(position.x, center, position.z);
        node.setScale(scale.x * accessoryScale, scale.y * accessoryScale, scale.z);
        const edge = sign * (mainHeight / 2 + slot.extent * accessoryScale);
        if (sign > 0) upper = Math.max(upper, edge);
        else lower = Math.min(lower, edge);
        const halfWidth = slot.original.width * Math.abs(scale.x) * accessoryScale / 2;
        left = Math.min(left, position.x - halfWidth);
        right = Math.max(right, position.x + halfWidth);
    }
    place(top, 1);
    place(foot, -1);

    // Keep the frame tall on ALL aspect ratios. The only final fallback is a
    // single proportional scale for the entire stack, never horizontal squeezing.
    const scale = Math.min(referenceScale, height * 0.98 / (upper - lower),
        width * 0.98 / (2 * Math.max(Math.abs(left), Math.abs(right))));
    state.key = key;
    state.fit = { scale, centerY: -(upper + lower) / 2 };
    return state.fit;
}
