import { _decorator, isValid, sp, Sprite } from 'cc';
import { SpecTileBase } from './SpecTileBase';

const { ccclass, property } = _decorator;

@ccclass('Coin')
export class Coin extends SpecTileBase {

    @property(sp.Skeleton)
    coinSpine: sp.Skeleton = null;

    private hasSpawned: boolean = false;

    private animationState: string = 'idle';
    private animationVersion: number = 0;

    private isCollecting: boolean = false;
    private pendingLand: boolean = false;

    init(row: number, col: number, tileType: string): void {
        super.init(row, col, tileType);

        this.hasSpawned = false;

        this.isShifts = true;
        this.strength = 1;

        this.isCollecting = false;
        this.pendingLand = false;
        this.animationState = 'idle';

        this.animationVersion++;

        this.removeListeners();

        this.node.on('touch_feedback', this.playCoinTouch, this);
        this.node.on('tile_landed', this.playCoinLand, this);
    }

    start(): void {
        const spine = this.coinSpine;

        if(!spine?.skeletonData || !isValid(spine.node, true)) {
            console.warn('[COIN] Spine missing');
            return;
        }

        spine.node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        const oldSprite = this.node.getComponent(Sprite);

        if(oldSprite) {
            oldSprite.enabled = false;
        }

        if(this.hasSpawned || this.isCollecting) return;

        spine.clearTracks();
        spine.setToSetupPose();

        this.animationState = 'waiting_spawn';

        if(spine.findAnimation('spawm')) {
            const entry = spine.setAnimation(0, 'spawm', false);

            if(entry) {
                entry.trackTime = 0;
                entry.timeScale = 0;

                spine.updateAnimation(0);
            }
        } else {
            this.showStaticCoin();
        }
    }

    private showStaticCoin(): void {
        const spine = this.coinSpine;

        if(
            this.isCollecting ||
            !isValid(this.node, true) ||
            !isValid(spine, true) ||
            !spine.skeletonData
        ) {
            return;
        }

        if(!spine.findAnimation('touch')) return;

        this.animationState = 'idle';
        this.animationVersion++;

        spine.node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, 'touch', false);

        if(!entry) return;

        entry.trackTime = 0;
        entry.timeScale = 0;

        spine.updateAnimation(0);
    }

    private playCoinAnimation(animation: string): void {
        const spine = this.coinSpine;

        if(
            this.isCollecting ||
            !isValid(this.node, true) ||
            !isValid(spine, true) ||
            !spine.skeletonData
        ) {
            return;
        }

        if(!spine.findAnimation(animation)) {
            console.warn('[COIN] Animation missing:', animation);

            this.showStaticCoin();
            return;
        }

        const version = ++this.animationVersion;

        this.animationState = animation;

        spine.node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, animation, false);

        if(!entry) {
            this.showStaticCoin();
            return;
        }

        entry.timeScale = 1;

        spine.setTrackCompleteListener(entry, () => {
            if(
                !isValid(this, true) ||
                !isValid(this.node, true) ||
                !isValid(spine, true) ||
                this.isCollecting ||
                version !== this.animationVersion
            ) {
                return;
            }

            if(this.pendingLand) {
                this.pendingLand = false;

                this.playCoinAnimation('land');
                return;
            }

            this.showStaticCoin();
        });
    }

    private playCoinSpawn(): void {
        this.playCoinAnimation('spawm');
    }

    private playCoinTouch(): void {
        if(
            this.isCollecting ||
            this.isDamaged ||
            this.strength <= 0 ||
            this.animationState !== 'idle'
        ) {
            return;
        }

        this.playCoinAnimation('touch');
    }

    private playCoinLand(): void {
        if(this.isCollecting || this.strength <= 0) return;

        if(!this.hasSpawned) {
            this.hasSpawned = true;

            this.playCoinSpawn();

            return;
        }

        if(this.animationState === 'spawm') {
            this.pendingLand = true;
            return;
        }

        this.playCoinAnimation('land');
    }

    getDamage(damageType: string): void {
        if(this.isDamaged || this.isCollecting) return;

        this.strength--;
        this.setAsDamaged();
    }

    isReadyToDestroy(): boolean {
        return this.strength <= 0;
    }

    startDestroyConsequences(): void {
        if(this.isCollecting) return;

        this.isCollecting = true;
        this.pendingLand = false;

        this.animationVersion++;

        this.removeListeners();

        const spine = this.coinSpine;

        if(
            isValid(spine, true) &&
            spine.skeletonData
        ) {
            try {
                this.node.emit('coin_collect_visual', spine.node);
            } catch(error) {
                console.error('[COIN] Collect visual error:', error);
            }

            spine.clearTracks();
            spine.enabled = false;
        }

        this.node.emit('goal_inc', 'coin');
    }

    private removeListeners(): void {
        if(!this.node?.isValid) return;

        this.node.off('touch_feedback', this.playCoinTouch, this);
        this.node.off('tile_landed', this.playCoinLand, this);
    }

    destroyTile(delay: number): void {
        this.removeListeners();

        super.destroyTile(delay);
    }

    destroyClear(): void {
        this.isCollecting = true;
        this.animationVersion++;

        this.removeListeners();

        super.destroyClear();
    }

    onDestroy(): void {
        this.isCollecting = true;
        this.animationVersion++;

        this.removeListeners();

        super.onDestroy();
    }
}
