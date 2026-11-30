import { _decorator, isValid, sp } from 'cc';
import { UITile } from '../../../ui/UITile';
import { Bottle } from './Bottle';

const { ccclass, property } = _decorator;

@ccclass('Gargoyle')
export class Gargoyle extends Bottle {

    @property(sp.Skeleton)
    gargoyleSpine: sp.Skeleton = null;

    private isTouchPlaying: boolean = false;
    private isLanding: boolean = false;

    onLoad() {
        super.onLoad();

        const uiTile = this.node.getComponent(UITile);

        if(uiTile) {
            uiTile.keepSpineVisible = true;
            uiTile.setSpineDestroyOnly(true);
        }
    }

    init(row: number, col: number, tileType: string) {
        super.init(row, col, tileType);

        this.isTouchPlaying = false;
        this.isLanding = false;

        this.node.off('touch_feedback', this.playGargoyleTouch, this);
        this.node.on('touch_feedback', this.playGargoyleTouch, this);

        if(this.gargoyleSpine?.skeletonData) {
            this.gargoyleSpine.node.active = true;

            const spriteSplash = this.node.getChildByName('SpriteSplash');

            if(spriteSplash) {
                spriteSplash.active = false;
            }

            this.showStaticGargoyle();
        }
    }

    private showStaticGargoyle(): void {
        const spine = this.gargoyleSpine;

        if(this.isLanding || !isValid(spine, true) || !spine.skeletonData) return;

        if(!spine.findAnimation('touch')) return;

        this.isTouchPlaying = false;

        spine.node.active = true;
        spine.timeScale = 1;

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, 'touch', false);

        if(entry) {
            entry.trackTime = 0;
            entry.timeScale = 0;
        }
    }

    private playGargoyleTouch(): void {
        const spine = this.gargoyleSpine;

        if(
            this.isLanding ||
            this.isTouchPlaying ||
            !isValid(this.node, true) ||
            !isValid(spine, true) ||
            !spine.skeletonData ||
            !spine.node.activeInHierarchy
        ) {
            return;
        }

        if(!spine.findAnimation('touch')) return;

        this.isTouchPlaying = true;

        spine.timeScale = 1;
        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, 'touch', false);

        if(!entry) {
            this.isTouchPlaying = false;
            return;
        }

        entry.timeScale = 1;

        spine.setTrackCompleteListener(entry, () => {
            if(this.isLanding || !isValid(this.node, true)) return;

            this.showStaticGargoyle();
        });
    }

    playAnimation(animation: string, isLooped: boolean, timeScale: number): void {
        if(animation === 'destroy') return;

        super.playAnimation(animation, isLooped, timeScale);
    }

    startDestroyConsequences(): void {
        if(this.isLanding) return;

        this.isLanding = true;
        this.isTouchPlaying = false;

        this.node.off('touch_feedback', this.playGargoyleTouch, this);

        const spine = this.gargoyleSpine;
        const uiTile = this.node.getComponent(UITile);

        if(
            isValid(spine, true) &&
            spine.skeletonData &&
            spine.findAnimation('land') &&
            uiTile?.getAnimationsLayout()
        ) {
            spine.timeScale = 1;
            spine.clearTracks();
            spine.setToSetupPose();

            uiTile.playAdditionalAnimation(spine, 'land', null, 'gargoyle');

            spine.node.active = false;
        } else {
            console.warn('[GARGOYLE] Landing animation unavailable');

            this.node.emit('goal_effect', 'gargoyle', this.getRow(), this.getCol());
        }

        const spriteSplash = this.node.getChildByName('SpriteSplash');

        if(spriteSplash) {
            spriteSplash.active = false;
        }

        this.node.emit('goal', 'gargoyle');
    }

    destroyClear(): void {
        this.node.off('touch_feedback', this.playGargoyleTouch, this);

        super.destroyClear();
    }

    onDestroy(): void {
        this.node.off('touch_feedback', this.playGargoyleTouch, this);

        super.onDestroy();
    }
}
