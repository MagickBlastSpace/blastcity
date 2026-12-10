import { _decorator, Component, Node, sp, tween, Tween, Vec2, Vec3 } from 'cc';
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

    private highPriorityStatuses: string[] = ["dynamite", "bubble"];


    start() {
        this.field.on("refresh", (tiles, statuses) => this.refresh(tiles, statuses));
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

        if(this.wandSparksAnimation) {
            this.wandSparksAnimation.node.active = false;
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

        tileUi.init(posX, posY, layout, false, tileType);
        tileUi.setAnimationsLayout(this.animationsLayout);

        tile.on('render_line', (start: Vec2, end: Vec2, skinName: string = 'blue', animationName: 'line_color_1' | 'line_color_2' = 'line_color_1',
            onFinished?: (reached: boolean) => void ) => { this.renderLine(start, end, skinName, animationName, onFinished); });

        tile.on('get_discoball_line_duration', (receive: (seconds: number) => void) => {
            receive(this.lr?.getMaxLineDuration() ?? 0.87);
        });

        tile.on('clear_lines', () => this.clearLines());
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

        for(let i = 0; i < numRows; i++) {
            for(let j = 0; j < numCols; j++) {

                if(tiles[i][j] === null) {
                    continue;
                }

                const tile = tiles[i][j];
                let tileComponent = tile.getComponent(TileBase);

                let newLayout = this.tilesLayouts[tileComponent.getRow()];

                if(tileComponent.isEmptyTile()) {
                    continue;
                }

                if(statuses[i][j] !== null) {
                    newLayout.addChild(tile);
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
                tileUiComponent.moveTo(posX, posY, newLayout);
            }
        }
    }

    renderLine(
        start: Vec2,
        end: Vec2,
        skinName: string = 'blue',
        animationName: 'line_color_1' | 'line_color_2' = 'line_color_1',
        onFinished?: (reached: boolean) => void
    ): void {
        if(!this.lr || !this.lr.isValid) {
            console.warn('[DISCO LINE] Renderer missing');
            onFinished?.(false);
            return;
        }

        const start_pos_X = start.y * (this.tileSize + this.tileSpacing) + this.xOffset;
        const start_pos_Y = start.x * (this.tileSize + this.tileSpacing) + this.xOffset;

        const end_pos_X = end.y * (this.tileSize + this.tileSpacing) + this.xOffset;
        const end_pos_Y = end.x * (this.tileSize + this.tileSpacing) + this.xOffset;

        this.lr.renderDiscoballLine(
            new Vec3(start_pos_X, start_pos_Y, 0),
            new Vec3(end_pos_X, end_pos_Y, 0),
            skinName,
            animationName,
            onFinished
        );
    }

    clearLines() {
        this.lr.clear();
    }

    playBoosterAnimation(boosterType: string, row: number, col: number) {
        console.log('[BOOSTER ACTIVATION]', {
            boosterType,
            row,
            col
        });

        if(boosterType === 'cannon' && this.wandAnimation) {
            if(this.playWandAnimation(row, col)) {
                this.playBoosterSound(boosterType);
                return;
            }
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


