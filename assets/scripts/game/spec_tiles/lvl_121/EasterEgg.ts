import { _decorator, EventTouch, isValid, Node, sp, Sprite, Vec2 } from 'cc';
import { Field } from '../../Field';
import { SpecTileBase } from '../SpecTileBase';

const { ccclass, property } = _decorator;

@ccclass('EasterEgg')
export class EasterEgg extends SpecTileBase {

    @property(sp.Skeleton)
    eggSpine: sp.Skeleton = null;

    private changeColor: string = '';
    private availableColors: string[] = [];

    private readonly eggColors: string[] = [
        'blue', 'green', 'red', 'yellow', 'purple'
    ];

    private isResolving: boolean = false;
    private animationState: string = 'idle';
    private animationVersion: number = 0;

    init(row: number, col: number, tileType: string): void {
        super.init(row, col, tileType);

        this.isShifts = true;
        this.strength = 1;

        this.changeColor = '';
        this.isResolving = false;
        this.animationState = 'idle';
        this.animationVersion++;

        this.removeEggListeners();

        this.node.on(Node.EventType.TOUCH_END, this.onEggTouched, this);
        this.node.on('touch_feedback', this.playEggTouch, this);
        this.node.on('egg_color_changed', this.playEggHit, this);

        this.showStaticEgg();

        const version = this.animationVersion;

        this.scheduleOnce(() => {
            if(
                !isValid(this, true) ||
                !isValid(this.node, true) ||
                this.isResolving ||
                this.animationState !== 'idle' ||
                version !== this.animationVersion
            ) {
                return;
            }

            this.showStaticEgg();
        }, 0);
    }

    private getEggColor(): string {
        const color = this.tileType.toLowerCase().split('_')[1];

        return this.eggColors.includes(color) ? color : '';
    }

    private getEggSkin(): string {
        const color = this.getEggColor();

        if(color === 'purple') return 'violet';

        return color || 'grey';
    }

    private prepareEggSpine(): boolean {
        const spine = this.eggSpine;

        if(!isValid(spine, true) || !spine.skeletonData) {
            return false;
        }

        spine.node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        return true;
    }

    private showStaticEgg(): void {
        if(this.isResolving || !this.prepareEggSpine()) return;

        const spine = this.eggSpine;

        if(!spine.findAnimation('tauch')) return;

        this.animationVersion++;
        this.animationState = 'idle';

        spine.clearTracks();
        spine.setSkin(this.getEggSkin());
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, 'tauch', false);

        if(!entry) return;

        entry.trackTime = 0;
        entry.timeScale = 0;

        spine.updateAnimation(0);

        spine.setAttachment('blue_destroy_1', 'egg_color_0');

        spine.setAttachment('egg_color_1', '');

        const oldSprite = this.node.getComponent(Sprite);

        if(oldSprite) {
            oldSprite.enabled = false;
        }
    }

    private onEggTouched(event: EventTouch): void {
        const start = event.getUIStartLocation();
        const end = event.getUILocation();

        if(Vec2.distance(start, end) > 12) return;

        this.playEggTouch();
    }

    private playEggTouch(): void {
        if(
            this.isResolving ||
            this.isDamaged ||
            this.strength <= 0 ||
            this.animationState !== 'idle'
        ) {
            return;
        }

        this.playEggAnimation('tauch');
    }

    public playEggHit(): void {
        if(!this.getEggColor() || this.isResolving) return;

        this.playEggAnimation('hit');
    }

    private playEggAnimation(animation: string): void {
        if(!this.prepareEggSpine()) return;

        const spine = this.eggSpine;

        if(!spine.findAnimation(animation)) {
            this.showStaticEgg();
            return;
        }

        const version = ++this.animationVersion;

        this.animationState = animation;

        spine.clearTracks();
        spine.setSkin(this.getEggSkin());
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, animation, false);

        if(!entry) {
            this.showStaticEgg();
            return;
        }

        entry.timeScale = 1;

        spine.updateAnimation(0);

        if(animation === 'hit') {
            spine.setAttachment('blue_destroy_1', '');
        }

        spine.setTrackCompleteListener(entry, () => {
            if(
                !isValid(this, true) ||
                !isValid(this.node, true) ||
                this.isResolving ||
                version !== this.animationVersion
            ) {
                return;
            }

            this.showStaticEgg();
        });
    }

    getDamage(damageType: string): void {
        if(this.isResolving || this.strength <= 0) return;

        const currentColor = this.getEggColor();

        if(currentColor) {
            if(damageType === 'bonus') {
                this.strength--;
            } else if(damageType === currentColor && !this.isDamaged) {
                this.strength--;
                this.setAsDamaged();
            }

            return;
        }

        if(this.isDamaged) return;

        if(damageType === 'bonus') {
            const colors = this.availableColors.filter(color =>
                this.eggColors.includes(color)
            );

            this.changeColor = colors.length > 0
                ? colors[Math.floor(Math.random() * colors.length)]
                : 'random';

        } else {
            if(!this.eggColors.includes(damageType)) return;

            this.changeColor = damageType;
        }

        this.strength--;
        this.setAsDamaged();
    }

    isReadyToDestroy(): boolean {
        return this.strength <= 0;
    }

    startDestroyConsequences(): void {
        if(this.isResolving) return;

        this.isResolving = true;
        this.animationVersion++;

        const currentColor = this.getEggColor();

        if(!currentColor) {
            if(!this.changeColor) return;

            this.node.emit(
                'change',
                this.row,
                this.col,
                'easteregg_' + this.changeColor
            );

            this.hideEggVisual();

            return;
        }

        try {
            if(isValid(this.eggSpine, true)) {
                this.node.emit(
                    'egg_dragon_visual',
                    this.eggSpine.node,
                    this.getEggSkin()
                );
            }
        } finally {
            this.hideEggVisual();

            this.node.emit('goal', 'easteregg');
        }
    }

    private hideEggVisual(): void {
        if(isValid(this.eggSpine, true)) {
            this.eggSpine.clearTracks();
            this.eggSpine.enabled = false;
        }

        const sprite = this.node.getComponent(Sprite);

        if(sprite) {
            sprite.enabled = false;
        }
    }

    subscribeOnFieldEvents(field: Node): void {
        if(this.isSubscribed) return;

        super.subscribeOnFieldEvents(field);

        const fieldComp = field.getComponent(Field);

        this.availableColors = fieldComp.getAvailableColors();
    }

    private removeEggListeners(): void {
        if(!this.node?.isValid) return;

        this.node.off(Node.EventType.TOUCH_END, this.onEggTouched, this);
        this.node.off('touch_feedback', this.playEggTouch, this);
        this.node.off('egg_color_changed', this.playEggHit, this);
    }

    destroyTile(delay: number): void {
        this.removeEggListeners();

        super.destroyTile(delay);
    }

    destroyClear(): void {
        this.isResolving = true;
        this.animationVersion++;

        this.removeEggListeners();

        super.destroyClear();
    }

    onDestroy(): void {
        this.isResolving = true;
        this.animationVersion++;

        this.removeEggListeners();

        super.onDestroy();
    }
}
