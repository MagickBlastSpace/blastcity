import { _decorator, Component, Node } from 'cc';
import { UserData } from '../../data/UserData';
import { UIBoosterActivationFrame } from '../../ui/game/UIBoosterActivationFrame';
import { Booster } from './Booster';
const { ccclass, property } = _decorator;

@ccclass('Boosters')
export class Boosters extends Component {
    @property(Booster)
    hammer: Booster = null;
    @property(Booster)
    arrow: Booster = null;
    @property(Booster)
    cannon: Booster = null;
    @property(Booster)
    jester: Booster = null;

    @property(UIBoosterActivationFrame)
    activationFrame: UIBoosterActivationFrame = null;

    private activeBooster: string = "";

    private availableBoosters = ["hammer", "cannon", "arrow"];

    private respawnDelay: number = 0.35;

    private timeArrow: number = 0;
    private timeHammer: number = 0.34;
    private timeCannon: number = 0.2;

    private consumeBooster(
        resource: string,
    ) {
        if (UserData.instance.isDevMode()) {
            return;
        }

        UserData.instance.subResource(
            resource,
            1,
        );
    }


    start() {
        this.hammer.node.on("activate", () => this.setActiveBooster("hammer"));
        this.arrow.node.on("activate", () => this.setActiveBooster("arrow"));
        this.cannon.node.on("activate", () => this.setActiveBooster("cannon"));
        this.jester.node.on("activate", () => this.setActiveBooster("jester"));

        this.deactivateAll();
    }


    setActiveBooster(booster: string) {
        this.activeBooster = this.activeBooster !== booster ? booster : "";

        this.activationFrame.refresh(this.activeBooster);
    }

    getActiveBooster(): string {
        return this.activeBooster;
    }

    isBoosterActive(): boolean {
        return this.availableBoosters.includes(this.activeBooster);
    }


    setShuffleEvent() {
        this.node.emit("booster_activation", "jesterhat", 4, 4);

        this.node.emit("shuffle");

        this.consumeBooster("jester");

        this.deactivateAll();
    }


    deactivateAll() {
        this.activeBooster = "";

        this.activationFrame.refresh(this.activeBooster);
    }


    useActiveBooster(field: Node[][], row: number, col: number, isCurrent: () => boolean = () => true) {
        switch(this.activeBooster) {
            case "hammer":
                this.node.emit("booster_activation", this.activeBooster, row, col);

                this.scheduleOnce(() => {
                    if(!isCurrent()) return;
                    this.singleExtraHit(row, col);
                }, this.timeHammer);

                this.consumeBooster("hammer");

                break;
            case "arrow": {
                this.node.emit("booster_activation", this.activeBooster, row, col);

                const numCols = field.length > 0 ? field[0].length : 0;

                const authoredHitTimes = [
                    0.466667,
                    0.6,
                    0.7,
                    1.133333,
                    1.266667,
                    1.366667,
                    1.8,
                    1.933333,
                    2.033333
                ];

                const sweepStart = authoredHitTimes[0];
                const sweepEnd = authoredHitTimes[authoredHitTimes.length - 1];

                for(let i = 0; i < numCols; i++) {
                    const hitTime = numCols === authoredHitTimes.length
                        ? authoredHitTimes[i]
                        : sweepStart + (sweepEnd - sweepStart) *
                            (numCols > 1 ? i / (numCols - 1) : 0);

                    this.scheduleOnce(() => {
                        if(!isCurrent()) return;
                        console.log('[BROOM] HIT', {
                            row,
                            col: i,
                            time: hitTime
                        });

                        this.node.emit("extra_hit", row, i, true, 0);
                    }, hitTime);
                }

                this.node.emit("respawn", 0);
                this.consumeBooster("bow");

                break;
            }
            case "cannon": {
                this.node.emit("booster_activation", this.activeBooster, row, col);

                const numRows = field.length;

                const authoredHitTimes = [
                    0.5,
                    0.6,
                    0.7,
                    0.86667,
                    0.96667,
                    1.06667,
                    1.16667,
                    1.26667
                ];

                const sweepStart = authoredHitTimes[0];
                const sweepEnd = authoredHitTimes[authoredHitTimes.length - 1];

                for(let i = 0; i < numRows; i++) {
                    const hitRow = numRows - 1 - i;

                    const hitTime = numRows === authoredHitTimes.length
                        ? authoredHitTimes[i]
                        : sweepStart + (sweepEnd - sweepStart) * (numRows > 1 ? i / (numRows - 1) : 0);

                    this.scheduleOnce(() => {
                        if(!isCurrent()) return;
                        console.log('[WAND CAST] HIT', {
                            row: hitRow,
                            col,
                            time: hitTime
                        });

                        this.node.emit("extra_hit", hitRow, col, true, 0);
                    }, hitTime);
                }

                this.node.emit("respawn", 0);
                this.consumeBooster("cannon");

                break;
            }
        }

        this.deactivateAll();
    }


    singleExtraHit(row: number, col: number) {
        this.node.emit("extra_hit", row, col, false);
        this.node.emit("respawn", 0);
    }

    rowExtraHit(field: Node[][], row: number, col: number) {
        const numCols: number = field.length > 0 ? field[0].length : 0;

        const totalTime = this.respawnDelay / 2;

        for(let j = 0; j < numCols; j++) {
            this.node.emit("extra_hit", row, j, true, totalTime / numCols * j);
        }

        this.node.emit("respawn", 0);
    }

    colExtraHit(field: Node[][], row: number, col: number) {
        const numRows: number = field.length;

        const totalTime = this.respawnDelay / 2;

        for(let j = 0; j < numRows; j++) {
            this.node.emit("extra_hit", j, col, true, totalTime / numRows * j);
        }

        this.node.emit("respawn", 0);
    }
}


