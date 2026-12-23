import { _decorator, Component, isValid, Mask, Node, sp, tween, Tween, UITransform, Vec2, Vec3 } from 'cc';
import { Field } from '../game/Field';
import { StatusBase } from '../game/statuses/StatusBase';
import { TileBase } from '../game/TileBase';
import { AudioController } from '../utils/AudioController';
import { UIDiscoballLineRenderer } from './effects/UIDiscoballLineRenderer';
import { UITile } from './UITile';
const { ccclass, property } = _decorator;

@ccclass('UIField')
export class UIField extends Component {

    @property(Node)
    field: Node = null;

    @property
    tileSpacing: number = 5;
    @property
    xOffset: number = -150;
    @property
    yOffset: number = -175;

    @property
    tileSize: number = 40;

    @property([Node])
    tilesLayouts: Node[] = [];
    @property([Node])
    statusLayouts: Node[] = [];
    @property([Node])
    tutorialLayouts: Node[] = [];
    @property(Node)
    tilesLayout: Node = null;
    @property(Node)
    emptyTilesLayout: Node = null;
    @property(Node)
    statusLayout: Node = null;
    @property(Node)
    animationsLayout: Node = null;
    @property(Node)
    tutorialLayout: Node = null;

    @property(UIDiscoballLineRenderer)
    lr: UIDiscoballLineRenderer = null;

    @property(sp.Skeleton)
    boostersAnimation: sp.Skeleton = null;

    @property(sp.Skeleton)
    wandAnimation: sp.Skeleton = null;

    @property
    wandLengthMultiplier: number = 1.45;

    @property
    wandWidthScale: number = 1;

    @property(sp.Skeleton)
    wandSparksAnimation: sp.Skeleton = null;

    @property
    wandScale: number = 0.8;

    @property
    wandFlightTime: number = 0.45;

    @property
    wandFlightDelay: number = 0.2;

    @property
    wandOffsetX: number = 0;

    @property
    wandOffsetY: number = 0;

    @property(sp.Skeleton)
    stampAnimation: sp.Skeleton = null;

    @property
    stampScale: number = 1;

    @property
    stampOffsetX: number = 0;

    @property
    stampOffsetY: number = 0;

    @property(sp.Skeleton)
    broomAnimation: sp.Skeleton = null;

    @property(sp.Skeleton)
    broomPathAnimation: sp.Skeleton = null;

    @property
    broomScale: number = 0.8;

    @property
    broomPathLengthMultiplier: number = 1;

    @property
    broomPathHeightScale: number = 1;

    @property
    broomOffsetY: number = 0;

    @property
    broomPathOffsetX: number = 0;

    @property
    broomPathOffsetY: number = 0;

    @property(sp.Skeleton)
    wandCastAnimation: sp.Skeleton = null;

    @property
    wandCastWidthScale: number = 1;

    @property
    wandCastLengthMultiplier: number = 1;

    @property
    wandCastOffsetX: number = 0;

    @property
    wandCastOffsetY: number = 0;

    @property
    wandCastFallDelay: number = 2.34;

    @property(sp.Skeleton)
    tornadoAnimation: sp.Skeleton = null;

    @property
    tornadoScale: number = 2.6;

    @property
    tornadoPlaybackSpeed: number = 1.15;

    @property
    tornadoTravelTime: number = 2.05;

    @property
    tornadoTravelPadding: number = 80;

    @property
    tornadoOffsetY: number = -220;

    private highPriorityStatuses: string[] = ["dynamite", "bubble"];
    private refillClip: Node | null = null;
    private refillTiles: Node | null = null;
    private refillClipGeometry = '';


    start() {
        this.field.on("refresh", (tiles, statuses) => this.refresh(tiles, statuses));
        this.field.on("progressive_fall", this.previewProgressiveFall, this);
        this.field.on("init_tile", (tile, isStatus, tileType) => this.init(tile, isStatus, tileType));
        this.field.on("init_status", (status, tileType) => this.initStatus(status, tileType));
        this.field.on("init_tutorial_item", (item, row, col) => this.initTutorialItem(item, row, col));
        this.field.on("booster", (boosterType, row, col) => this.playBoosterAnimation(boosterType, row, col));
        this.field.on("shuffle", () => this.playShuffleSound());

        this.animationsLayout.on('goal_effect_positioned', (goalType, x, y, token?: object) => {
            this.node.emit('goal_effect_positioned', goalType, x, y, token);
        });

        this.animationsLayout.on('goal_flight_started', (token: object) => {
            this.node.emit('goal_flight_started', token);
        });

        this.animationsLayout.on('goal_flight_finished', (token: object) => {
            this.node.emit('goal_flight_finished', token);
        });

        if (this.boostersAnimation) {
            this.boostersAnimation.node.active = false;
        }

        if(this.wandAnimation) {
            this.wandAnimation.node.active = false;
        }

        if(this.wandCastAnimation) {
            this.wandCastAnimation.node.active = false;
        }

        if(this.wandSparksAnimation) {
            this.wandSparksAnimation.node.active = false;
        }

        if(this.tornadoAnimation) {
            this.tornadoAnimation.node.active = false;
        }

        for (const spine of [
            this.stampAnimation,
            this.broomAnimation,
            this.broomPathAnimation
        ]) {
            if (spine) spine.node.active = false;
        }
    }

    init(tile: Node, isStatus: boolean, tileType: string) {
        if(tile === null) {
            return;
        }

        const tileComponent = tile.getComponent(TileBase);
        const tileUi = tile.getComponent(UITile);

        this.tilesLayout.addChild(tile);
        let layout = tileComponent.isEmptyTile() ? this.emptyTilesLayout : this.tilesLayouts[tileComponent.getRow()];

        if(isStatus) {
            layout.addChild(tile);
        }

        let isDoubleWidth = tileComponent.isSpecialTile() ? tileComponent.isDoubleWidth() : false;
        let isDoubleHeight = tileComponent.isSpecialTile() ? tileComponent.isDoubleHeight() : false;

        let isTripleWidth = tileComponent.isSpecialTile() ? tileComponent.isTripleWidth() : false;
        let isTripleHeight = tileComponent.isSpecialTile() ? tileComponent.isTripleHeight() : false;

        let posX = tileComponent.getCol() * (this.tileSize + this.tileSpacing) + this.xOffset;
        let posY = tileComponent.getRow() * (this.tileSize + this.tileSpacing) + this.yOffset;

        posX = isDoubleWidth ? posX + this.tileSize / 2 : posX;
        posY = isDoubleHeight ? posY + this.tileSize / 2 : posY;

        posX = isTripleWidth ? posX + this.tileSize / 2 : posX;
        posY = isTripleHeight ? posY + this.tileSize / 2 : posY;

        const step = this.tileSize + this.tileSpacing;
        const board = this.field.getComponent(Field);
        const startY = tileComponent.isEmptyTile()
            ? posY
            : this.computeFieldSpawnY(board, tile, tileComponent, posY, step);
        // Preserve the actual start positions and column spacing. Only the
        // incoming visuals are clipped until they land/reparent to their row.
        if(!tileComponent.isEmptyTile() && startY > posY + 0.001) {
            this.getRefillLayer(board, step).addChild(tile);
        }
        tileUi.init(posX, posY, layout, false, tileType, startY, step, this.tilesLayout);
        tileUi.setAnimationsLayout(this.animationsLayout);

        tile.on('render_line', (start: Vec2, end: Vec2, skinName: string = 'blue', animationName: 'light_color_1' | 'light_color_2' = 'light_color_1',
            onFinished?: (reached: boolean) => void, fadeAfterImpact?: number,
            onCloseReady?: (close: () => void) => void ) => {
            this.renderLine(start, end, skinName, animationName, onFinished, fadeAfterImpact, onCloseReady, tile);
        });

        tile.on('get_discoball_light_duration', (receive: (seconds: number) => void) => {
            receive(this.lr?.getMaxLineDuration() ?? 2.0333);
        });

        tile.on('clear_lines', () => this.clearLines(tile));
        tile.on('clear_white_lines', () => {this.lr?.clearWhiteLines();});
    }

    initStatus(status: Node, tileType: string) {
        if(status === null) {
            return;
        }

        this.statusLayout.addChild(status);

        const statusComponent = status.getComponent(StatusBase);
        const tileUi = status.getComponent(UITile);

        let layout = this.highPriorityStatuses.includes(statusComponent.getStatusType().split("_")[0]) ? this.statusLayout : this.statusLayouts[statusComponent.getRow()];
        layout = tileType === "tutorial_finger" ? this.tutorialLayout : layout;

        let posX = statusComponent.getCol() * (this.tileSize + this.tileSpacing) + this.xOffset;
        let posY = statusComponent.getRow() * (this.tileSize + this.tileSpacing) + this.yOffset;

        tileUi.init(posX, posY, layout, true, tileType);
        tileUi.setAnimationsLayout(this.animationsLayout);
    }

    initTutorialItem(item: Node, row: number, col: number) {
        if(item === null) {
            return;
        }

        this.tutorialLayout.addChild(item);

        const tileUi = item.getComponent(UITile);

        let layout = this.tutorialLayouts[row];

        let posX = col * (this.tileSize + this.tileSpacing) + this.xOffset;
        let posY = row * (this.tileSize + this.tileSpacing) + this.yOffset;

        tileUi.init(posX, posY, layout, true, "tutorial");
        tileUi.setAnimationsLayout(this.animationsLayout);
    }

    refresh(tiles: Node[][], statuses: Node[][]) {
        const numRows: number = tiles.length;
        const numCols: number = tiles.length > 0 ? tiles[0].length : 0;

        const visited = new Set<Node>();
        for(let i = 0; i < numRows; i++) {
            for(let j = 0; j < numCols; j++) {

                if(tiles[i][j] === null) {
                    continue;
                }

                const tile = tiles[i][j];
                if(visited.has(tile) || !tile.isValid) continue;
                visited.add(tile);
                let tileComponent = tile.getComponent(TileBase);

                let newLayout = this.tilesLayouts[tileComponent.getRow()];

                if(tileComponent.isEmptyTile()) {
                    continue;
                }


                let isDoubleWidth = tileComponent.isSpecialTile() ? tileComponent.isDoubleWidth() : false;
                let isDoubleHeight = tileComponent.isSpecialTile() ? tileComponent.isDoubleHeight() : false;
                let isTripleWidth = tileComponent.isSpecialTile() ? tileComponent.isTripleWidth() : false;
                let isTripleHeight = tileComponent.isSpecialTile() ? tileComponent.isTripleHeight() : false;

                let posX = tileComponent.getCol() * (this.tileSize + this.tileSpacing) + this.xOffset;
                let posY = tileComponent.getRow() * (this.tileSize + this.tileSpacing) + this.yOffset;
                posX = isDoubleWidth ? posX + this.tileSize / 2 : posX;
                posY = isDoubleHeight ? posY + this.tileSize / 2 : posY;
                posX = isTripleWidth ? posX + this.tileSize / 2 : posX;
                posY = isTripleHeight ? posY + this.tileSize / 2 : posY;

                let tileUiComponent = tile.getComponent(UITile);
                if(statuses[i][j] !== null && !tileUiComponent.isVisualMoving() &&
                    tile.parent !== newLayout) {
                    tile.setParent(newLayout, true);
                }
                tileUiComponent.moveTo(posX, posY, newLayout, this.tileSize + this.tileSpacing);
            }
        }
    }

    private previewProgressiveFall(moves: {tile: Node; row: number; col: number}[]): void {
        const step = this.tileSize + this.tileSpacing;
        for(const {tile, row, col} of moves) {
            if(!tile?.isValid) continue;
            const ui = tile.getComponent(UITile);
            const layout = this.tilesLayouts[row];
            const posY = this.yOffset + row * step;
            if(!ui || !layout?.isValid || posY >= ui.getFieldTargetY() - 0.001) continue;
            ui.moveTo(this.xOffset + col * step, posY, layout, step);
        }
    }

    private getRefillLayer(board: Field, step: number): Node {
        if(!isValid(this.refillClip, true) || !isValid(this.refillTiles, true)) {
            const clip = new Node('RefillTopClip');
            clip.layer = this.tilesLayout.layer;
            this.tilesLayout.addChild(clip);
            clip.addComponent(UITransform);
            const mask = clip.addComponent(Mask);
            mask.type = Mask.Type.GRAPHICS_RECT;
            mask.inverted = false;

            const layer = new Node('RefillTiles');
            layer.layer = clip.layer;
            clip.addChild(layer);
            layer.addComponent(UITransform);
            this.refillClip = clip;
            this.refillTiles = layer;
            this.refillClipGeometry = '';
        }
        const clip = this.refillClip!;
        const layer = this.refillTiles!;
        if(!board.layersForCleanup.includes(layer)) board.layersForCleanup.push(layer);

        // Whole rows of authored empty cells are outside the visible frame.
        // Null cells are still playable holes/refill targets, not borders.
        const grid = board.getTilesArray();
        let topRow = board.getNumRows() - 1;
        while(topRow > 0 && grid[topRow]?.length &&
            grid[topRow].every(tile => isValid(tile, true) && tile.getComponent(TileBase)?.isEmptyTile())) {
            topRow--;
        }
        const top = this.yOffset + topRow * step + this.tileSize / 2;
        const bottom = this.yOffset - step * 3;
        const left = this.xOffset - step * 3;
        const right = this.xOffset + (board.getNumCols() - 1) * step + step * 3;
        const cx = (left + right) / 2;
        const cy = (bottom + top) / 2;
        const geometry = [left, right, bottom, top].join(':');
        if(this.refillClipGeometry !== geometry) {
            this.refillClipGeometry = geometry;
            clip.getComponent(UITransform)!.setContentSize(right - left, top - bottom);
            // Keep the child coordinate system identical to TilesContainer, even
            // when the new level has a different size or the canvas is rescaled.
            clip.setPosition(cx, cy, 0);
            layer.setPosition(-cx, -cy, 0);
        }
        return layer;
    }

    private fieldFootprint(tile: TileBase): { width: number; height: number } {
        if(!tile.isSpecialTile()) return {width: 1, height: 1};
        return {
            width: tile.isTripleWidth() ? 3 : tile.isDoubleWidth() ? 2 : 1,
            height: tile.isTripleHeight() ? 3 : tile.isDoubleHeight() ? 2 : 1
        };
    }

    private computeFieldSpawnY(board: Field, node: Node, comp: TileBase,
        targetY: number, step: number): number {
        const footprint = this.fieldFootprint(comp);
        // First new tile starts a cell above the highest field row.
        let startY = this.yOffset + board.getNumRows() * step +
            (footprint.height - 1) * step / 2;
        const grid = board.getTilesArray();
        const seen = new Set<Node>();
        for(let r = 0; r < comp.getRow(); r++) {
            for(let c = comp.getCol(); c < comp.getCol() + footprint.width; c++) {
                const lower = grid[r]?.[c];
                if(!lower?.isValid || lower === node || seen.has(lower)) continue;
                seen.add(lower);
                const lowerComp = lower.getComponent(TileBase);
                const lowerUi = lower.getComponent(UITile);
                if(!lowerComp || !lowerUi || lowerComp.isEmptyTile()) continue;
                const distance = (footprint.height + this.fieldFootprint(lowerComp).height) * step / 2;
                startY = Math.max(startY, lowerUi.getFieldVisualY() + distance);
            }
        }
        // A replacement in the middle of a column is not an ordinary
        // top refill. Do not send it through an already occupied upper cell.
        // On true refills the upper scan finds nothing (rows fill bottom-up).
        let upperLimit = Infinity;
        for(let r = comp.getRow() + footprint.height; r < grid.length; r++) {
            for(let c = comp.getCol(); c < comp.getCol() + footprint.width; c++) {
                const upper = grid[r]?.[c];
                if(!upper?.isValid || upper === node) continue;
                const upperComp = upper.getComponent(TileBase);
                const upperUi = upper.getComponent(UITile);
                if(!upperComp || !upperUi || upperComp.isEmptyTile()) continue;
                const distance = Math.min(upperUi.getFieldTargetY() - targetY,
                    (footprint.height + this.fieldFootprint(upperComp).height) * step / 2);
                if(distance > 0) upperLimit = Math.min(upperLimit, upperUi.getFieldVisualY() - distance);
            }
        }
        return Math.max(targetY, Math.min(Math.max(startY, targetY + step), upperLimit));
    }

    lateUpdate(dt: number): void {
        const board = this.field?.getComponent(Field);
        const grid = board?.getTilesArray();
        if(!grid?.length) return;

        const step = this.tileSize + this.tileSpacing;
        if(this.refillTiles?.isValid && this.refillTiles.children.length) {
            this.getRefillLayer(board, step);
        }
        const seen = new Set<Node>();
        // The logical board is traversed from bottom to top. Each footprint
        // contributes its post-update visual position to all covered columns.
        const lowerByColumn = new Map<number, {y: number; targetY: number; height: number}>();
        for(const row of grid) {
            for(const tile of row) {
                if(!tile?.isValid || !tile.activeInHierarchy || seen.has(tile)) continue;
                seen.add(tile);
                const comp = tile.getComponent(TileBase);
                const ui = tile.getComponent(UITile);
                if(!comp || !ui || comp.isEmptyTile()) continue;
                const footprint = this.fieldFootprint(comp);
                let minY = -Infinity;
                const targetY = ui.getFieldTargetY();
                for(let col = comp.getCol(); col < comp.getCol() + footprint.width; col++) {
                    const lower = lowerByColumn.get(col);
                    if(!lower) continue;
                    const gap = Math.min(targetY - lower.targetY,
                        (footprint.height + lower.height) * step / 2);
                    if(gap > 0) minY = Math.max(minY, lower.y + gap);
                }

                ui.advanceFieldFall(dt, minY);

                // A shuffle/swap is not a gravity obstacle in transit.
                if(ui.isVisualMoving() && !ui.isFieldFalling()) continue;
                for(let col = comp.getCol(); col < comp.getCol() + footprint.width; col++) {
                    lowerByColumn.set(col, {
                        y: ui.getFieldVisualY(),
                        targetY,
                        height: footprint.height
                    });
                }
            }
        }
    }

    renderLine(
        start: Vec2,
        end: Vec2,
        skinName: string = 'blue',
        animationName: 'light_color_1' | 'light_color_2' = 'light_color_1',
        onFinished?: (reached: boolean) => void,
        fadeAfterImpact?: number,
        onCloseReady?: (close: () => void) => void,
        owner?: Node
    ): void {
        if (!this.lr || !this.lr.isValid) {
            console.warn('[DISCO LINE] Renderer missing');
            onFinished?.(false);
            return;
        }

        const step = this.tileSize + this.tileSpacing;

        const start_pos_X = start.y * step + this.xOffset;
        const start_pos_Y = start.x * step + this.yOffset;

        const end_pos_X = end.y * step + this.xOffset;
        const end_pos_Y = end.x * step + this.yOffset;

        this.lr.renderDiscoballLine(
            new Vec3(start_pos_X, start_pos_Y, 0),
            new Vec3(end_pos_X, end_pos_Y, 0),
            skinName,
            animationName,
            onFinished,
            fadeAfterImpact,
            onCloseReady,
            owner
        );
    }

    clearLines(owner?: Node) {
        this.lr?.clear(owner);
    }

    playBoosterAnimation(boosterType: string, row: number, col: number) {
        console.log('[NEW BOOSTERS DEBUG]', {
            boosterType,
            row,
            col,

            stampAssigned: !!this.stampAnimation,
            stampData: !!this.stampAnimation?.skeletonData,
            stampAnimationFound: !!this.stampAnimation?.findAnimation('stamp_hit'),

            broomAssigned: !!this.broomAnimation,
            broomData: !!this.broomAnimation?.skeletonData,
            broomAnimationFound: !!this.broomAnimation?.findAnimation('broom'),

            broomPathAssigned: !!this.broomPathAnimation,
            broomPathData: !!this.broomPathAnimation?.skeletonData,
            broomPathAnimationFound: !!this.broomPathAnimation?.findAnimation('path'),

            broomSameNode:
                this.broomAnimation?.node === this.broomPathAnimation?.node,

            numCols: this.field?.getComponent(Field)?.getNumCols()
        });

        if (boosterType === 'hammer' && this.playStampAnimation(row, col)) {
            this.playBoosterSound('hammer');
            return;
        }

        if ((boosterType === 'arrow' || boosterType === 'bow') &&
            this.playBroomAnimation(row)) {
            this.playBoosterSound('bow');
            return;
        }

        if(boosterType === 'cannon' && this.playWandCastAnimation(col)) {
            this.playBoosterSound(boosterType);
            return;
        }

        if(boosterType === 'jesterhat') {
            if(!this.playTornadoAnimation()) {
                console.error(
                    '[TORNADO] Failed to play tornado_shuffle'
                );
            }
            return;
        }

        try {
            if(this.boostersAnimation) {
                const spineNode = this.boostersAnimation.node;
                spineNode.active = true;

                let posX = col * (this.tileSize + this.tileSpacing) + this.xOffset;
                let posY = row * (this.tileSize + this.tileSpacing) + this.yOffset;

                spineNode.setPosition(posX, posY);

                this.boostersAnimation.setCompleteListener(() => {
                    spineNode.active = false;
                });

                this.boostersAnimation.setAnimation(0, boosterType, false);

                this.playBoosterSound(boosterType);
            }
        } catch (error) {
            console.error('Error setting boosters spine animation:', error);
        }
    }

    private canPlayBoosterSpine(spine: sp.Skeleton, name: string): boolean {
        return !!(spine?.node?.isValid && spine.skeletonData && name );
    }

    private startNewBoosterSpine(
        spine: sp.Skeleton,
        name: string,
        position: Vec3,
        scale: Vec3
    ): boolean {
        if (!this.canPlayBoosterSpine(spine, name)) {
            console.warn('[BOOSTER SPINE] Missing component or data:', name);
            return false;
        }

        const node = spine.node;

        Tween.stopAllByTarget(node);

        node.setPosition(position);
        node.setScale(scale);

        node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        if (!node.activeInHierarchy) {
            console.warn('[BOOSTER SPINE] Parent is inactive:', name);

            node.active = false;
            return false;
        }

        const animation = spine.findAnimation(name);

        if (!animation) {
            console.warn('[BOOSTER SPINE] Animation not found:', name);

            node.active = false;
            return false;
        }

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, name, false);

        if (!entry) {
            console.warn('[BOOSTER SPINE] Track not created:', name);

            node.active = false;
            return false;
        }

        entry.timeScale = 1;

        spine.updateAnimation(0);

        spine.setTrackCompleteListener(entry, () => {
            if (node.isValid) {
                Tween.stopAllByTarget(node);
                node.active = false;
            }
        });

        console.log('[BOOSTER SPINE] Playing:', name);

        return true;
    }

    private playStampAnimation(row: number, col: number): boolean {
        const step = this.tileSize + this.tileSpacing;
        const scale = this.tileSize / 168 * this.stampScale;
        return this.startNewBoosterSpine(
            this.stampAnimation,
            'stamp_hit',
            new Vec3(
                col * step + this.xOffset + this.stampOffsetX,
                row * step + this.yOffset + this.stampOffsetY,
                0
            ),
            new Vec3(scale, scale, 1)
        );
    }

    private playBroomAnimation(row: number): boolean {
        const broom = this.broomAnimation;

        if(!this.canPlayBoosterSpine(broom, 'broom')) {
            return false;
        }

        const fieldComponent = this.field.getComponent(Field);
        const cols = fieldComponent?.getNumCols() ?? 0;

        if(cols !== 9) {
            console.error('[BROOM] New animation requires exactly 9 columns', { cols });
            return false;
        }

        const step = this.tileSize + this.tileSpacing;
        const centerX = this.xOffset + (cols - 1) * step / 2;
        const y = row * step + this.yOffset + this.broomOffsetY;
        const scale = step / 145 * this.broomScale;
        const node = broom.node;

        Tween.stopAllByTarget(node);

        node.setPosition(new Vec3(centerX, y, 0));
        node.setScale(new Vec3(scale, scale, 1));
        node.active = true;

        broom.enabled = true;
        broom.timeScale = 1;
        broom.clearTracks();
        broom.setToSetupPose();

        const entry = broom.setAnimation(0, 'broom', false);

        if(!entry) {
            node.active = false;
            return false;
        }

        entry.timeScale = 1;

        broom.setTrackCompleteListener(entry, () => {
            if(node.isValid) {
                node.active = false;
            }
        });

        broom.updateAnimation(0);

        return true;
    }

    private playWandCastAnimation(col: number): boolean {
        const spine = this.wandCastAnimation;

        if(!spine?.skeletonData || !spine.node.isValid) {
            return false;
        }

        const fieldComponent = this.field.getComponent(Field);
        const rows = fieldComponent?.getNumRows() ?? 0;
        const cols = fieldComponent?.getNumCols() ?? 0;

        if(rows <= 0 || col < 0 || col >= cols) {
            return false;
        }

        const step = this.tileSize + this.tileSpacing;
        const columnHeight = (rows - 1) * step + this.tileSize;

        const scaleX = this.tileSize / 146 * this.wandCastWidthScale;
        const scaleY = columnHeight / 1330 * this.wandCastLengthMultiplier;

        const x = col * step + this.xOffset + this.wandCastOffsetX;
        const y = (rows - 1) * step / 2 + this.yOffset + 8.5 * scaleY + this.wandCastOffsetY;

        try {
            if(!this.startNewBoosterSpine(
                spine,
                'wand_cast',
                new Vec3(x, y, 0),
                new Vec3(scaleX, scaleY, 1)
            )) {
                return false;
            }
        } catch(error) {
            if(spine.node.isValid) {
                Tween.stopAllByTarget(spine.node);
                spine.node.active = false;
            }

            console.error('[WAND CAST] Failed', error);
            return false;
        }

        this.field.emit('booster_visual_wait', this.wandCastFallDelay);

        console.log('[WAND CAST] Playing', {
            col,
            rows,
            columnHeight,
            scaleX,
            scaleY,
            fallDelay: this.wandCastFallDelay
        });

        return true;
    }

    private playTornadoAnimation(): boolean {
        const spine = this.tornadoAnimation;

        if(!this.canPlayBoosterSpine(spine, 'tornado_shuffle')) {
            console.error('[TORNADO] Spine is not ready', {
                assigned: !!spine,
                skeletonData: !!spine?.skeletonData,
                animationFound:
                    !!spine?.findAnimation('tornado_shuffle')
            });

            return false;
        }

        const fieldComponent = this.field.getComponent(Field);

        const rows = fieldComponent?.getNumRows() ?? 0;
        const cols = fieldComponent?.getNumCols() ?? 0;

        if(rows <= 0 || cols <= 0) {
            console.error('[TORNADO] Invalid field size', {
                rows,
                cols
            });

            return false;
        }

        const step = this.tileSize + this.tileSpacing;

        const left =
            this.xOffset -
            this.tornadoTravelPadding;

        const right =
            this.xOffset +
            (cols - 1) * step +
            this.tornadoTravelPadding;

        const centerY =
            this.yOffset +
            ((rows - 1) * step) / 2 +
            this.tornadoOffsetY;

        const node = spine.node;

        Tween.stopAllByTarget(node);

        node.setPosition(
            new Vec3(
                left,
                centerY,
                0
            )
        );

        node.setScale(
            new Vec3(
                this.tornadoScale,
                this.tornadoScale,
                1
            )
        );

        node.active = true;

        spine.enabled = true;
        spine.timeScale = 1;

        spine.clearTracks();
        spine.setToSetupPose();

        const entry =
            spine.setAnimation(
                0,
                'tornado_shuffle',
                false
            );

        if(!entry) {
            node.active = false;
            return false;
        }

        entry.timeScale =
            this.tornadoPlaybackSpeed;

        console.log('[TORNADO] Playing', {
            rows,
            cols,
            left,
            right,
            centerY,
            scale: this.tornadoScale,
            speed: this.tornadoPlaybackSpeed,
            travelTime: this.tornadoTravelTime
        });

       tween(node)
            .to(
                this.tornadoTravelTime,
                {
                    position: new Vec3(
                        right,
                        centerY,
                        0
                    )
                },
                {
                    easing: 'sineInOut'
                }
            )
            .start();

        spine.setTrackCompleteListener(
            entry,
            () => {

                if(!node.isValid) {
                    return;
                }

                Tween.stopAllByTarget(node);

                node.active = false;

                console.log('[TORNADO] Complete');
            }
        );

        return true;
    }

    private playWandAnimation(row: number, col: number): boolean {
        const spine = this.wandAnimation;

        if(!spine?.skeletonData || !spine.node.isValid) {
            return false;
        }

        const fieldComponent =
            this.field.getComponent('Field') as Field;

        const numRows = fieldComponent?.getNumRows() ?? 9;

        if(numRows <= 0) return false;

        const spineNode = spine.node;

        spineNode.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        if(!spine.findAnimation('activate')) {
            console.warn('[WAND] activate animation not found');

            spineNode.active = false;
            return false;
        }

        const cellStep = this.tileSize + this.tileSpacing;

        const columnHeight =
            (numRows - 1) * cellStep + this.tileSize;

        const referenceHeight = 1341;

        const posX = col * cellStep + this.xOffset;

        const posY =
            ((numRows - 1) / 2) * cellStep +
            this.yOffset;

        const scaleY =
            (columnHeight / referenceHeight) *
            this.wandLengthMultiplier;

        spineNode.setPosition(posX, posY, 0);

        spineNode.setScale(
            this.wandWidthScale,
            scaleY,
            1
        );

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(
            0,
            'activate',
            false
        );

        if(!entry) {
            spineNode.active = false;
            return false;
        }

        entry.timeScale = 1;

        this.playWandSparksAnimation(col, numRows);

        spine.setTrackCompleteListener(entry, () => {
            if(spineNode.isValid) {
                spineNode.active = false;
            }
        });

        console.log('[WAND SIZE DEBUG]', {
            numRows,
            tileSize: this.tileSize,
            tileSpacing: this.tileSpacing,
            columnHeight,
            referenceHeight,
            lengthMultiplier: this.wandLengthMultiplier,
            scaleY,
            actualScale: spineNode.scale.clone(),
            worldScale: spineNode.worldScale.clone(),
            parentScale: spineNode.parent?.worldScale.clone(),
            skeletonScale: spine.skeletonData.scale
        });

        return true;
    }

    private playWandSparksAnimation(
        col: number,
        numRows: number
    ): void {

        const spine = this.wandSparksAnimation;

        if(!spine?.skeletonData || !spine.node.isValid) {
            return;
        }

        const spineNode = spine.node;

        Tween.stopAllByTarget(spineNode);

        spineNode.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        if(!spine.findAnimation('sparks')) {
            console.warn('[WAND] sparks animation not found');

            spineNode.active = false;
            return;
        }

        const cellStep = this.tileSize + this.tileSpacing;

        const posX = col * cellStep + this.xOffset + this.wandOffsetX;

        const startY = (numRows - 1) * cellStep + this.yOffset + this.wandOffsetY;

        const endY = this.yOffset + this.wandOffsetY;

        spineNode.setPosition(posX, startY, 0);

        spineNode.setScale( this.wandScale, this.wandScale, 1 );

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(
            0,
            'sparks',
            true
        );

        if(!entry) {
            spineNode.active = false;
            return;
        }

        entry.timeScale = 1;

        spine.updateAnimation(0);

        tween(spineNode)
            .delay(this.wandFlightDelay)
            .to(
                this.wandFlightTime,
                {
                    position: new Vec3(
                        posX,
                        endY,
                        0
                    )
                },
                {
                    easing: 'linear'
                }
            )
            .call(() => {
                if(!spineNode.isValid) return;

                spine.clearTracks();
                spineNode.active = false;
            })
            .start();
    }

    playBoosterSound(booster: string) {
        switch(booster) {
            case "hammer":
                AudioController.instance.playHammerSound();
                break;
            case "bow":
                AudioController.instance.playBowSound();
                break;
            case "cannon":
                AudioController.instance.playCannonSound();
                break;
        }
    }

    playShuffleSound() {
        AudioController.instance.playShuffleSound();
    }
}


