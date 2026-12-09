import { _decorator, Component, Node, Vec2 } from 'cc';
import { TileBase } from '../game/TileBase';
import { UIField } from '../ui/UIField';
const { ccclass, property } = _decorator;

@ccclass('Centraitor')
export class Centraitor extends Component {
    @property(Vec2)
    startPosition: Vec2 = null;

    @property(Node)
    field: Node = null;

    @property
    tileSize: number = 40;

    private numRows: number = 0;
    private numCols: number = 0;

    private availableArea: {
        centerX: number;
        centerY: number;
        width: number;
        height: number;
        maxScale?: number;
    } | null = null;

    private boardGeometry: {
        centerX: number;
        centerY: number;
        width: number;
        height: number;
    } | null = null;

    start() {
        this.field.on("centrate", (tiles) => this.centrateField(tiles));
    }

    public setAvailableArea(centerX: number, centerY: number, width: number, height: number, maxScale?: number): void {
        if(!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
            return;
        }

        this.availableArea = {
            centerX,
            centerY,
            width,
            height,
            maxScale
        };

        this.applyFieldLayout();
    }

    private applyFieldLayout(): void {
        if(!this.availableArea || !this.boardGeometry) {
            return;
        }

        const area = this.availableArea;
        const board = this.boardGeometry;

        const scale = Math.min(
            area.width / board.width,
            area.height / board.height,
            area.maxScale ?? Infinity
        );

        if(!Number.isFinite(scale) || scale <= 0) {
            return;
        }

        this.field.setScale(scale, scale, 1);

        const posX = area.centerX - board.centerX * scale;

        const posY =  area.centerY - board.centerY * scale;

        this.field.setPosition( posX, posY, this.field.position.z );

        console.log('[BOARD LAYOUT]', {
            cols: this.numCols,
            rows: this.numRows,
            availableWidth: area.width,
            availableHeight: area.height,
            boardWidth: board.width,
            boardHeight: board.height,
            scale,
            posX,
            posY
        });
    }

    centrateField(field: Node[][]): void {

        this.numRows = field.length;
        this.numCols = field.length > 0 ? field[0].length : 0;

        this.boardGeometry = null;

        if(!this.numRows || !this.numCols) {
            return;
        }

        const upperEmptySpaces = this.countUpperEmptySpaces(field);

        const bottomEmptySpaces = this.countBottomEmptySpaces(field);

        const leftEmptySpaces = this.countLeftEmptySpaces(field);

        const rightEmptySpaces = this.countRightEmptySpaces(field);

        const activeRows = this.numRows - upperEmptySpaces - bottomEmptySpaces;

        const activeCols = this.numCols - leftEmptySpaces - rightEmptySpaces;

        if(activeRows > 0 && activeCols > 0) {

            const uiField = this.field.getComponent(UIField);

            const tileSize = uiField?.tileSize ?? this.tileSize;
            const spacing = uiField?.tileSpacing ?? 0;

            const xOffset = uiField?.xOffset ?? -660;
            const yOffset = uiField?.yOffset ?? -660;

            const step = tileSize + spacing;

            const centerCol = leftEmptySpaces + (activeCols - 1) / 2;

            const centerRow = bottomEmptySpaces + (activeRows - 1) / 2;

            this.boardGeometry = {

                centerX: xOffset + centerCol * step,
                centerY: yOffset + centerRow * step,

                width:
                    this.numCols * tileSize +
                    (this.numCols - 1) * spacing,

                height:
                    this.numRows * tileSize +
                    (this.numRows - 1) * spacing
            };

            this.applyFieldLayout();
        }

        this.node.emit('render_borders', field, upperEmptySpaces, rightEmptySpaces, bottomEmptySpaces, leftEmptySpaces );
    }

    move(posX: number, posY: number) {
        this.node.setPosition(posX, posY);
    }

    countUpperEmptySpaces(field: Node[][]): number {
        let empty = 0;

        for(let i = this.numRows - 1; i >= 0; i--) {
            for(let j = 0; j < this.numCols; j++) {
                if(field[i][j] === null || field[i][j] === undefined) {
                    return empty;
                }

                let tileComp = field[i][j].getComponent(TileBase);
                if(!tileComp.isEmptyTile()) {
                    return empty;
                }
            }

            empty = empty + 1;
        }

        return empty;
    }

    countBottomEmptySpaces(field: Node[][]): number {
        let empty = 0;

        for(let i = 0; i < this.numRows; i++) {
            for(let j = 0; j < this.numCols; j++) {
                if(field[i][j] === null || field[i][j] === undefined) {
                    return empty;
                }

                let tileComp = field[i][j].getComponent(TileBase);
                if(!tileComp.isEmptyTile()) {
                    return empty;
                }
            }

            empty = empty + 1;
        }

        return empty;
    }

    countLeftEmptySpaces(field: Node[][]): number {
        let empty = 0;

        for(let j = 0; j < this.numCols; j++) {
            for(let i = 0; i < this.numRows; i++) {
                if(field[i][j] === null || field[i][j] === undefined) {
                    return empty;
                }

                let tileComp = field[i][j].getComponent(TileBase);
                if(!tileComp.isEmptyTile()) {
                    return empty;
                }
            }

            empty = empty + 1;
        }

        return empty;
    }

    countRightEmptySpaces(field: Node[][]): number {
        let empty = 0;

        for(let j = this.numCols - 1; j >= 0; j--) {
            for(let i = 0; i < this.numRows; i++) {
                if(field[i][j] === null || field[i][j] === undefined) {
                    return empty;
                }

                let tileComp = field[i][j].getComponent(TileBase);
                if(!tileComp.isEmptyTile()) {
                    return empty;
                }
            }

            empty = empty + 1;
        }

        return empty;
    }
}


