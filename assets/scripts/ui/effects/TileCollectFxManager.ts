import {
    _decorator,
    Component,
    instantiate,
    isValid,
    Node,
    Prefab,
    tween,
    Tween,
    UITransform,
    Vec3
} from 'cc';

import {
    TileCollectFx,
    TileCollectSkin
} from './TileCollectFx';


const { ccclass, property } = _decorator;


@ccclass('TileCollectFxManager')
export class TileCollectFxManager extends Component {

    @property(Prefab)
    tileCollectFxPrefab: Prefab = null;

    @property(Prefab)
    bombCollectFxPrefab: Prefab = null;

    @property(Prefab)
    rocketHorizontalCollectFxPrefab: Prefab = null;

    @property(Prefab)
    rocketVerticalCollectFxPrefab: Prefab = null;

    @property(Prefab)
    discoballCollectFxPrefab: Prefab = null;

    @property(Node)
    fxLayer: Node = null;

    @property
    travelDuration: number = 0.25;

    @property
    sourceArrivalScale: number = 0.35;

    @property
    sourceShrinkStart: number = 0.35;

    @property
    targetScaleOutDuration: number = 0.12;

    @property
    targetFallScale: number = 0.08;

    @property
    targetFallShrinkDuration: number = 0.4;

    private rotateFxTowardsTarget(fxNode: Node, targetLocalPosition: Vec3) {
        const dx = targetLocalPosition.x - fxNode.position.x;
        const dy = targetLocalPosition.y - fxNode.position.y;
        const angle = Math.atan2(dy, dx) * 180 / Math.PI;

        fxNode.setRotationFromEuler(0, 0, angle);
    }


    public playSimpleGroupCollapse(
        positions: Vec3[],
        skin: TileCollectSkin
    ): boolean {
        if(!positions?.length || !this.tileCollectFxPrefab ||
            !isValid(this.fxLayer, true)) return false;

        for(const worldPosition of positions) {
            const fx = this.createFx(worldPosition, skin);
            if(!fx) continue;

            const cleanup = (): void => {
                if(isValid(fx.node, true)) fx.node.destroy();
            };

            // Visual cleanup only. Even a missing Spine completion cannot
            // prevent the field from refilling.
            this.scheduleOnce(cleanup, 2);
            fx.playCollapse(() => {
                this.unschedule(cleanup);
                cleanup();
            });
        }
        return true;
    }


    // Returns a cancellation handle; Field owns the gameplay watchdog.
    // The positions are snapshots, so FX never depend on destroyed tile nodes.
    public playBonusGroupCollect(
        sourcePositions: Vec3[],
        targetWorldPosition: Vec3,
        skin: TileCollectSkin,
        onComplete: () => void,
        useBombFx: boolean = false,
        bonusFxType: 'rocket_horizontal' | 'rocket_vertical' | 'discoball' | null = null,
    ): (() => void) | null {
        if(!this.tileCollectFxPrefab || !isValid(this.fxLayer, true)) return null;

        const speed = 2.15;
        const visuals = new Set<TileCollectFx>();
        let finished = false;
        let remaining = sourcePositions.length;
        let targetReady = false;
        let targetCanAbsorb = false;
        let absorbStarted = false;

        const dispose = (fx: TileCollectFx): void => {
            visuals.delete(fx);
            if(isValid(fx.node, true)) {
                Tween.stopAllByTarget(fx.node);
                fx.node.active = false;
                fx.node.destroy();
            }
        };

        const cancel = (): void => {
            if(finished) return;
            finished = true; // Set before destroying: Spine may emit interrupt/end.
            for(const fx of Array.from(visuals)) dispose(fx);
        };

        const finish = (): void => {
            if(finished) return;
            cancel();
            onComplete();
        };

        try {
            const targetFx = this.createFx(targetWorldPosition, skin);
            if(!targetFx) return null;
            visuals.add(targetFx);
            if(targetFx.skeleton) targetFx.skeleton.timeScale = speed;

            const tryAbsorb = (): void => {
                if(finished || absorbStarted || !targetReady || remaining > 0) return;
                absorbStarted = true;
                if(!targetCanAbsorb || !isValid(targetFx.node, true)) {
                    finish();
                    return;
                }
                // Exactly one final absorb, irrespective of group size.
                targetFx.playAbsorb(() => finish());
            };

            targetFx.playCollapse(completed => {
                if(finished || targetReady) return;
                targetReady = true;
                targetCanAbsorb = completed && isValid(targetFx.node, true);
                if(targetCanAbsorb) targetFx.playTravel();
                tryAbsorb();
            });

            const targetLocalPosition = this.worldToFxLayer(targetWorldPosition);
            const hasDirectionalPrefab = !!(
                (useBombFx && this.bombCollectFxPrefab) ||
                (bonusFxType === 'rocket_horizontal' && this.rocketHorizontalCollectFxPrefab) ||
                (bonusFxType === 'rocket_vertical' && this.rocketVerticalCollectFxPrefab) ||
                (bonusFxType === 'discoball' && this.discoballCollectFxPrefab)
            );

            // No per-source delay and no sequential absorb queue.
            for(const sourcePosition of sourcePositions) {
                if(finished) break;
                const fx = this.createFx(sourcePosition, skin, useBombFx, bonusFxType);
                if(!fx) {
                    remaining--;
                    tryAbsorb();
                    continue;
                }
                visuals.add(fx);
                if(fx.skeleton) fx.skeleton.timeScale = speed;
                this.rotateFxTowardsTarget(fx.node, targetLocalPosition);

                let arrived = false;
                const arrive = (): void => {
                    if(finished || arrived) return;
                    arrived = true;
                    dispose(fx);
                    remaining--;
                    tryAbsorb();
                };

                fx.playCollapse(completed => {
                    if(finished || arrived) return;
                    if(!completed || hasDirectionalPrefab || !isValid(fx.node, true)) {
                        arrive();
                        return;
                    }
                    // Generic prefab fallback: keep the original travelling motion,
                    // but shorten it by the same factor as the Spine animation.
                    fx.travelTo(targetLocalPosition, this.travelDuration / speed, arrive);
                    if(!arrived && !finished) {
                        this.shrinkSourceDuringTravel(fx, this.travelDuration / speed);
                    }
                });
            }

            return cancel;
        } catch(error) {
            cancel();
            console.warn('[BONUS COLLECT] FX unavailable; continuing without visuals', error);
            return null;
        }
    }

    private createFx(
        worldPosition: Vec3,
        skin: TileCollectSkin,
        useBombFx: boolean = false,
        bonusFxType: 'rocket_horizontal' | 'rocket_vertical' | 'discoball' | null = null,
    ): TileCollectFx | null {

        if(!this.tileCollectFxPrefab) {
            console.error(
                '[TileCollectFxManager] TileCollectFx Prefab is not assigned'
            );

            return null;
        }

        if(
            !this.fxLayer ||
            !isValid(this.fxLayer, true)
        ) {
            console.error(
                '[TileCollectFxManager] FX Layer is missing or destroyed'
            );

            return null;
        }

        let fxPrefab = this.tileCollectFxPrefab;

        if(useBombFx && this.bombCollectFxPrefab) {
            fxPrefab = this.bombCollectFxPrefab;
        }
        else if(bonusFxType === 'rocket_horizontal' && this.rocketHorizontalCollectFxPrefab) {
            fxPrefab = this.rocketHorizontalCollectFxPrefab;
        }
        else if(bonusFxType === 'rocket_vertical' && this.rocketVerticalCollectFxPrefab) {
            fxPrefab = this.rocketVerticalCollectFxPrefab;
        }
        else if(bonusFxType === 'discoball' && this.discoballCollectFxPrefab) {
            fxPrefab = this.discoballCollectFxPrefab;
        }

        const fxNode = instantiate(fxPrefab);

        this.fxLayer.addChild(
            fxNode
        );

        const localPosition =
            this.worldToFxLayer(
                worldPosition
            );

        fxNode.setPosition(
            localPosition
        );

        const fx =
            fxNode.getComponent(
                TileCollectFx
            );

        if(!fx) {
            console.error(
                '[TileCollectFxManager] TileCollectFx component not found on prefab'
            );

            fxNode.destroy();

            return null;
        }

        fx.testOnStart = false;
        fx.setSkin(skin);

        return fx;
    }

    private shrinkSourceDuringTravel(
        sourceFx: TileCollectFx,
        duration: number
    ) {
        if(
            !sourceFx ||
            !sourceFx.node ||
            !sourceFx.node.isValid
        ) {
            return;
        }

        const node = sourceFx.node;
        const startScale = node.scale.clone();

        const delayDuration =
            duration * this.sourceShrinkStart;

        const shrinkDuration =
            duration - delayDuration;

        tween(node)
            .delay(delayDuration)
            .to(
                shrinkDuration,
                {
                    scale: new Vec3(
                        startScale.x * this.sourceArrivalScale,
                        startScale.y * this.sourceArrivalScale,
                        startScale.z
                    )
                },
                {
                    easing: 'sineIn'
                }
            )
            .start();
    }

    private worldToFxLayer(
        worldPosition: Vec3
    ): Vec3 {

        const transform =
            this.fxLayer.getComponent(
                UITransform
            );


        if(!transform) {

            console.error(
                '[TileCollectFxManager] ' +
                'FX Layer has no UITransform'
            );


            return new Vec3();
        }


        return transform.convertToNodeSpaceAR(
            worldPosition
        );
    }

    private shrinkTargetMassDuringFall(
        targetFx: TileCollectFx,
        duration: number
    ) {
        if(
            !targetFx ||
            !targetFx.node ||
            !targetFx.node.isValid
        ) {
            return;
        }

        Tween.stopAllByTarget(targetFx.node);

        tween(targetFx.node)
            .to(
                Math.max(duration, 0.05),
                {
                    scale: new Vec3(
                        this.targetFallScale,
                        this.targetFallScale,
                        1
                    )
                },
                {
                    easing: 'sineInOut'
                }
            )
            .start();
    }

    private collapseTargetMassToZero(
        targetFx: TileCollectFx,
        onComplete?: () => void
    ) {
        if(!targetFx || !targetFx.node || !targetFx.node.isValid) {
            onComplete?.();
            return;
        }

        Tween.stopAllByTarget(targetFx.node);

        tween(targetFx.node)
            .to(
                this.targetScaleOutDuration,
                {
                    scale: new Vec3(0, 0, 1)
                },
                {
                    easing: 'sineIn'
                }
            )
            .call(() => {

                if(targetFx.node && targetFx.node.isValid) {
                    targetFx.node.destroy();
                }

                onComplete?.();
            })
            .start();
    }
}
