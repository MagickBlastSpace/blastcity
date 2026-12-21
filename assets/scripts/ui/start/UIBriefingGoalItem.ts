import { _decorator, Component, Node, Label, Sprite, SpriteFrame, assetManager } from 'cc';
import { GoalData } from '../../data/GameData';
const { ccclass, property } = _decorator;

@ccclass('UIBriefingGoalItem')
export class UIBriefingGoalItem extends Component {

    @property(Sprite)
    icon: Sprite = null;

    @property(Node)
    isComplete: Node = null;
    @property(Node)
    isFailed: Node = null;

    private iconRequest = 0;
    private loadedId = '';

    refresh(goal: GoalData) {
        const request = ++this.iconRequest;
        const id = goal.id.toLowerCase();
        this.node.active = id !== 'common';
        if (!this.node.active) return;

        this.isComplete.active = goal.count === 0 && id !== 'coin';
        this.isFailed.active = goal.count > 0;
        const path = id + '_goal/spriteFrame';
        const cached = assetManager.getBundle('goals')?.get(path, SpriteFrame);
        if (cached?.isValid && cached.texture?.isValid) {
            this.icon.spriteFrame = cached;
            this.loadedId = id;
            return;
        }
        if (this.loadedId !== id || !this.icon.spriteFrame?.texture?.isValid) {
            this.icon.spriteFrame = null;
            this.loadedId = '';
        }
        const current = () => this.isValid && this.icon?.isValid && request === this.iconRequest;
        assetManager.loadBundle('goals', (error, bundle) => {
            if (!current()) return;
            if (error || !bundle) {
                console.error('[Briefing] goals bundle', error);
                return;
            }
            bundle.load(path, SpriteFrame, (err, frame) => {
                if (!current()) return;
                if (err || !frame?.isValid) {
                    console.error('[Briefing] goal icon', path, err);
                    return;
                }
                this.icon.spriteFrame = frame;
                this.loadedId = id;
            });
        });
    }
}
