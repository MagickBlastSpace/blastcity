import { _decorator, Component, isValid, sp, Sprite, tween, Vec2, Vec3 } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('UIRewardEffect')
export class UIRewardEffect extends Component {

    @property(sp.Skeleton)
    coinSpine: sp.Skeleton = null;

    @property(Sprite)
    coinSprite: Sprite = null;

    private lifeTime: number = 1.2;
    private spawnTime: number = 0.3;

    init(
        startPosition: Vec2,
        targetPosition: Vec2,
        onArrive?: () => void
    ): void {
        this.node.setPosition(startPosition.x, startPosition.y);

        const spine = this.coinSpine;
        let hasCoinSpine = false;
        let spawnDelay = 0;

        if(isValid(spine, true) && spine.skeletonData) {
            spine.node.active = true;
            spine.enabled = true;
            spine.timeScale = 1;

            hasCoinSpine = !!spine.findAnimation('fly');
        }

        if(hasCoinSpine) {
            if(isValid(this.coinSprite, true)) {
                this.coinSprite.enabled = false;
            }

            spine.clearTracks();
            spine.setToSetupPose();

            if(spine.findAnimation('spawm')) {
                const entry = spine.setAnimation(0, 'spawm', false);

                if(entry) {
                    entry.timeScale = 0.4 / this.spawnTime;

                    spine.updateAnimation(0);

                    spawnDelay = this.spawnTime;
                }
            }

            if(spawnDelay === 0) {
                this.playCoinFly();
            }

        } else {
            if(isValid(spine, true)) {
                spine.node.active = false;
            }

            if(isValid(this.coinSprite, true)) {
                this.coinSprite.enabled = true;
            }
        }

        tween(this.node)
            .delay(spawnDelay)
            .call(() => {
                if(spawnDelay > 0) {
                    this.playCoinFly();
                }
            })
            .to(this.lifeTime - spawnDelay, {
                position: new Vec3(
                    targetPosition.x,
                    targetPosition.y,
                    0
                )
            })
            .call(() => {
                if(!isValid(this.node, true)) return;

                try {
                    onArrive?.();
                } finally {
                    if(isValid(this.node, true)) {
                        this.node.destroy();
                    }
                }
            })
            .start();
    }

    private playCoinFly(): void {
        const spine = this.coinSpine;

        if(
            !isValid(this, true) ||
            !isValid(this.node, true) ||
            !isValid(spine, true) ||
            !spine.skeletonData
        ) {
            return;
        }

        spine.node.active = true;
        spine.enabled = true;
        spine.timeScale = 1;

        spine.clearTracks();
        spine.setToSetupPose();

        const entry = spine.setAnimation(0, 'fly', true);

        if(entry) {
            entry.timeScale = 2.2;

            spine.updateAnimation(0);
        }
    }
}
