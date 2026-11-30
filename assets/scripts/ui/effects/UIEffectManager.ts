import { _decorator, Component, instantiate, isValid, Mat4, Node, Prefab, sp, tween, UITransform, Vec2, Vec3 } from 'cc';
import { SpecialPrefabData } from '../../data/GameData';
import { ResolutionManager } from '../../utils/ResolutionManager';
import { UILevelGoal } from '../level/UILevelGoal';
import { UIRewardEffect } from './UIRewardEffect';
import { UISpecGoalEffect } from './UISpecGoalEffect';
const { ccclass, property } = _decorator;

@ccclass('UIEffectManager')
export class UIEffectManager extends Component {

    @property(Prefab)
    coinReward: Prefab = null;
    @property(Prefab)
    extraHit: Prefab = null;

    @property(Node)
    effectsLayer: Node = null;

    @property(Node)
    field: Node = null;

    @property([UILevelGoal])
    goalsPositions: UILevelGoal[] = [];
    @property([UILevelGoal])
    goalsPositions_Portrait: UILevelGoal[] = [];

    @property
    tileSpacing: number = 0;
    @property
    xOffset: number = -660;
    @property
    yOffset: number = -660;
    @property
    tileSize: number = 165;

    @property([SpecialPrefabData])
    specialPrefabs: SpecialPrefabData[] = [];

    start(): void {
        this.field.on('coin_reward', this.createEffectCoinReward, this);
        this.field.on('goal_effect', this.createSpecGoalEffect, this);
        this.field.on('goal_effect_positioned', this.createSpecGoalEffectPositioned, this);
        this.field.on('shell_pearl_fly', this.createShellPearlEffect, this);
        this.field.on('magic_hat_carrot_fly', this.createMagicHatCarrotEffect, this);
        this.field.on('egg_dragon_visual', this.createEggDragonEffect, this);
        this.field.on('coin_collect_visual', this.createBoardCoinEffect, this);
    }

    protected onDestroy(): void {
        if(!this.field?.isValid) return;

        this.field.off('coin_reward', this.createEffectCoinReward, this);
        this.field.off('goal_effect', this.createSpecGoalEffect, this);
        this.field.off('goal_effect_positioned', this.createSpecGoalEffectPositioned, this);
        this.field.off('shell_pearl_fly', this.createShellPearlEffect, this);
        this.field.off('magic_hat_carrot_fly', this.createMagicHatCarrotEffect, this);
        this.field.off('egg_dragon_visual', this.createEggDragonEffect, this);
        this.field.off('coin_collect_visual', this.createBoardCoinEffect, this);
    }

    private createShellPearlEffect(sourceNode: Node): void {
        let pearlNode: Node | null = null;
        let completed = false;

        const finish = (): void => {
            if(completed) return;
            completed = true;

            if(pearlNode?.isValid) {
                pearlNode.destroy();
            }

            if(this.field?.isValid) {
                this.field.emit('shell_pearl_arrived');
            }
        };

        if(!sourceNode?.isValid || !this.effectsLayer?.isValid) {
            console.warn('[SHELL PEARL] Source or effects layer missing');
            finish();
            return;
        }

        const isPortrait = ResolutionManager.instance.isPortraitOrientation();

        const goals = isPortrait
            ? this.goalsPositions_Portrait
            : this.goalsPositions;

        const targetGoal = goals.find(goal =>
            goal?.node?.isValid && goal.getGoalId() === 'shell'
        );

        const layerTransform = this.effectsLayer.getComponent(UITransform);

        if(!targetGoal || !layerTransform) {
            console.warn('[SHELL PEARL] Target goal or UITransform missing');
            finish();
            return;
        }

        const startWorld = sourceNode.worldPosition.clone();
        const startWorldScale = sourceNode.worldScale.clone();

        const goalWorld = targetGoal.getPosition();
        const targetLocal = layerTransform.convertToNodeSpaceAR(
            new Vec3(goalWorld.x, goalWorld.y, 0)
        );

        try {
            pearlNode = instantiate(sourceNode);

            this.effectsLayer.addChild(pearlNode);
            pearlNode.active = true;

            pearlNode.setWorldPosition(startWorld);
            pearlNode.setWorldScale(startWorldScale);

            const skeleton = pearlNode.getComponent(sp.Skeleton);

            if(!skeleton?.skeletonData || !skeleton.findAnimation('pearl')) {
                console.warn('[SHELL PEARL] Pearl animation missing');
                finish();
                return;
            }

            skeleton.clearTracks();
            skeleton.setSlotsToSetupPose();
            skeleton.setAnimation(0, 'pearl', false);

            const originalScale = pearlNode.scale.clone();
            const startPosition = pearlNode.position.clone();

            const arcHeight = 100;
            const flight = { progress: 0 };

            tween(flight)
                .delay(0.18)
                .to(0.55, { progress: 1 }, {
                    easing: 'quadInOut',
                    onUpdate: (state) => {
                        if(!pearlNode?.isValid) return;

                        const t = (state as { progress: number }).progress;

                        const x = startPosition.x +
                            (targetLocal.x - startPosition.x) * t;

                        const y = startPosition.y +
                            (targetLocal.y - startPosition.y) * t +
                            Math.sin(Math.PI * t) * arcHeight;

                        pearlNode.setPosition(x, y, startPosition.z);
                    }
                })
                .call(() => {
                    if(!pearlNode?.isValid) {
                        finish();
                        return;
                    }

                    tween(pearlNode)
                        .to(0.14, {
                            scale: new Vec3(
                                originalScale.x * 0.01,
                                originalScale.y * 0.01,
                                originalScale.z
                            )
                        }, { easing: 'quadIn' })
                        .call(() => {
                            console.log('[SHELL PEARL] Arrived');
                            finish();
                        })
                        .start();
                })
                .start();

        } catch(error) {
            console.error('[SHELL PEARL] Flight error', error);
            finish();
        }
    }

        createEffectCoinReward(row: number, col: number) {
        const coin = instantiate(this.coinReward);
        this.effectsLayer.addChild(coin);
        const coinComp = coin.getComponent(UIRewardEffect);

        let posX = col * (this.tileSize + this.tileSpacing) + this.xOffset;
        let posY = row * (this.tileSize + this.tileSpacing) + this.yOffset;

        let portraitGoalPosition = this.findGoalPosition(this.goalsPositions_Portrait, "coin");
        let landscapeGoalPosition = this.findGoalPosition(this.goalsPositions, "coin");

        let targetPosition = ResolutionManager.instance.isPortraitOrientation() ? portraitGoalPosition : landscapeGoalPosition;

        let isFinished = false;

        const finish = (): void => {
            if(isFinished) return;

            isFinished = true;

            if(this.field?.isValid) {
                this.field.emit('win_coin_arrived', coin);
            }
        };

        this.field.emit('win_coin_started', coin);

        try {
            coinComp.init(
                new Vec2(posX, posY),
                targetPosition,
                finish
            );
        } catch(error) {
            console.error('[WIN REWARD] Coin flight error', error);

            finish();

            if(coin.isValid) {
                coin.destroy();
            }
        }
    }

    createSpecGoalEffect(spec: string, row: number, col: number): void {
        const posX = col * (this.tileSize + this.tileSpacing) + this.xOffset;
        const posY = row * (this.tileSize + this.tileSpacing) + this.yOffset;

        this.playSpecGoalFlight(spec, posX, posY);
    }

    createSpecGoalEffectPositioned(
        spec: string,
        x: number,
        y: number,
        token?: object
    ): void {
        this.playSpecGoalFlight(spec, x, y, token);
    }

    private playSpecGoalFlight(
        spec: string,
        x: number,
        y: number,
        token: object = {}
    ): void {
        this.field.emit('goal_flight_started', token);

        let specNode: Node | null = null;
        let completed = false;

        const finish = (): void => {
            if(completed) return;

            completed = true;

            if(this.field?.isValid) {
                this.field.emit('goal_flight_finished', token);
            }
        };

        try {
            const prefab = this.specialPrefabs.find(p => p.id === 'goal_fly')?.prefab;

            if(!prefab || !this.effectsLayer?.isValid) {
                console.warn('[GOAL EFFECT] Prefab or effects layer missing');
                finish();
                return;
            }

            specNode = instantiate(prefab);
            this.effectsLayer.addChild(specNode);

            const specComp = specNode.getComponent(UISpecGoalEffect);

            if(!specComp) {
                console.warn('[GOAL EFFECT] UISpecGoalEffect missing');
                specNode.destroy();
                finish();
                return;
            }

            const posY = spec === 'duck' || spec === 'big_duck'
                ? y - this.tileSize
                : y;

            const goals = ResolutionManager.instance.isPortraitOrientation()
                ? this.goalsPositions_Portrait
                : this.goalsPositions;

            const targetPosition = this.findGoalPosition(goals, spec);

            specComp.init(
                new Vec2(x, posY),
                targetPosition,
                finish
            );

        } catch(error) {
            console.error('[GOAL EFFECT] Flight failed:', error);

            if(specNode?.isValid) {
                specNode.destroy();
            }

            finish();
        }
    }

    findGoalPosition(goals: UILevelGoal[], goalId: string): Vec2 {
        if (goals.length === 0) {
            return new Vec2();
        }

        let worldPos = goals[0].getPosition();

        for (let i = 0; i < goals.length; i++) {
            if (goalId === goals[i].getGoalId()) {
                worldPos = goals[i].getPosition();

                const uiTransform = this.node.getComponent(UITransform);
                if (uiTransform) {
                    const localPos = uiTransform.convertToNodeSpaceAR(new Vec3(worldPos.x, worldPos.y, 0));
                    return new Vec2(localPos.x, localPos.y);
                } else {
                    console.error("UITransform component missing on this node");
                    return new Vec2();
                }
            }
        }

        const uiTransform = this.node.getComponent(UITransform);
        if (uiTransform) {
            const localPos = uiTransform.convertToNodeSpaceAR(new Vec3(worldPos.x, worldPos.y, 0));
            return new Vec2(localPos.x, localPos.y);
        } else {
            console.error("UITransform component missing on this node");
            return new Vec2();
        }
    }

    private createMagicHatCarrotEffect(sourceNode: Node): void {
        let carrotNode: Node | null = null;
        let completed = false;

        const finish = (): void => {
            if(completed) return;
            completed = true;

            if(carrotNode?.isValid) carrotNode.destroy();

            if(this.field?.isValid) {
                this.field.emit('magic_hat_carrot_arrived');
            }
        };

        if(!sourceNode?.isValid || !this.effectsLayer?.isValid) {
            console.warn('[MAGIC HAT FLY] Source or effects layer missing');
            finish();
            return;
        }

        const goals = ResolutionManager.instance.isPortraitOrientation()
            ? this.goalsPositions_Portrait
            : this.goalsPositions;

        const targetGoal = goals.find(goal =>
            goal?.node?.isValid && goal.getGoalId() === 'magic_hat'
        );

        const sourceParent = sourceNode.parent;

        const flightLayer = sourceParent?.isValid && sourceParent.name === 'MagicHatCarrotLayer'
            ? sourceParent
            : this.effectsLayer;

        if(!targetGoal || !flightLayer?.isValid) {
            console.warn('[MAGIC HAT FLY] Goal position or flight layer unavailable');
            finish();
            return;
        }

        const startWorld = sourceNode.worldPosition.clone();
        const startScale = sourceNode.worldScale.clone();
        const startRotation = sourceNode.worldRotation.clone();

        const sourceSkeleton = sourceNode.getComponent(sp.Skeleton);
        const carrotBone = sourceSkeleton?.findBone('carrot');

        if(carrotBone && Number.isFinite(carrotBone.worldX) && Number.isFinite(carrotBone.worldY)) {
            Vec3.transformMat4(
                startWorld,
                new Vec3(carrotBone.worldX, carrotBone.worldY, 0),
                sourceNode.worldMatrix
            );

            console.log('[MAGIC HAT FLY] Carrot bone position', {
                boneX: carrotBone.worldX,
                boneY: carrotBone.worldY,
                worldX: startWorld.x,
                worldY: startWorld.y
            });
        } else {
            console.warn('[MAGIC HAT FLY] Carrot bone unavailable, using source position');
        }

        const goalWorld = targetGoal.getPosition();

        const targetLocal = Vec3.transformMat4(
            new Vec3(),
            new Vec3(goalWorld.x, goalWorld.y, 0),
            Mat4.invert(new Mat4(), flightLayer.worldMatrix)
        );

        try {
            carrotNode = instantiate(sourceNode);
            carrotNode.name = 'MagicHatFlyingCarrot';

            flightLayer.addChild(carrotNode);

            if(flightLayer.name === 'MagicHatCarrotLayer' && flightLayer.parent?.isValid) {
                flightLayer.setSiblingIndex(flightLayer.parent.children.length - 1);
            }

            carrotNode.setSiblingIndex(flightLayer.children.length - 1);

            carrotNode.active = true;
            carrotNode.setWorldPosition(startWorld);
            carrotNode.setWorldScale(startScale);
            carrotNode.setWorldRotation(startRotation);

            console.log('[MAGIC HAT FLY] Flight layer', {
                layer: flightLayer.name,
                siblingIndex: flightLayer.getSiblingIndex(),
                carrotSiblingIndex: carrotNode.getSiblingIndex()
            });

            const skeleton = carrotNode.getComponent(sp.Skeleton);

            if(!skeleton?.skeletonData || !skeleton.findAnimation('carrot')) {
                console.warn('[MAGIC HAT FLY] Carrot Spine unavailable');
                finish();
                return;
            }

            skeleton.enabled = true;
            skeleton.timeScale = 1;
            skeleton.clearTracks();
            skeleton.setToSetupPose();

            skeleton.setAnimation(0, 'carrot', false);

            const startPosition = carrotNode.position.clone();
            const originalScale = carrotNode.scale.clone();

            const arcHeight = 100;
            const flight = { progress: 0 };

            tween(flight)
                .delay(0.08)
                .to(0.65, { progress: 1 }, {
                    easing: 'quadInOut',
                    onUpdate: (state) => {
                        if(!carrotNode?.isValid) return;

                        const t = (state as { progress: number }).progress;

                        const x = startPosition.x + (targetLocal.x - startPosition.x) * t;

                        const y = startPosition.y + (targetLocal.y - startPosition.y) * t + Math.sin(Math.PI * t) * arcHeight;

                        carrotNode.setPosition(x, y, startPosition.z);
                    }
                })
                .call(() => {
                    if(!carrotNode?.isValid) {
                        finish();
                        return;
                    }

                    tween(carrotNode)
                        .to(0.14, {
                            scale: new Vec3(
                                originalScale.x * 0.01,
                                originalScale.y * 0.01,
                                originalScale.z
                            )
                        }, { easing: 'quadIn' })
                        .call(() => {
                            console.log('[MAGIC HAT FLY] Carrot arrived');
                            finish();
                        })
                        .start();
                })
                .start();

        } catch(error) {
            console.error('[MAGIC HAT FLY] Error:', error);
            finish();
        }
    }

    private createBoardCoinEffect(sourceNode: Node, onCollectStarted?: () => void, onCollectFinished?: () => void): void {
        if(
            !isValid(sourceNode, true) ||
            !isValid(this.effectsLayer, true) ||
            !isValid(this.field, true)
        ) {
            return;
        }

        const token = {};

        let coinNode: Node | null = null;
        let isFinished = false;
        let isFlying = false;

        let isCollectReleased = false;

        const releaseCollect = (): void => {
            if(isCollectReleased) return;

            isCollectReleased = true;

            onCollectFinished?.();
        };

        const finish = (arrived: boolean = false): void => {
            if(isFinished) return;

            isFinished = true;

            releaseCollect();

            if(isValid(coinNode, true)) {
                coinNode.destroy();
            }

            if(isValid(this.field, true)) {
                if(arrived) {
                    this.field.emit('board_coin_arrived');
                }

                this.field.emit('goal_flight_finished', token);
            }
        };

        this.field.emit('goal_flight_started', token);

        try {
            const startWorld = sourceNode.worldPosition.clone();
            const startScale = sourceNode.worldScale.clone();
            const startRotation = sourceNode.worldRotation.clone();

            coinNode = instantiate(sourceNode);
            coinNode.name = 'BoardFlyingCoin';

            this.effectsLayer.addChild(coinNode);

            coinNode.active = true;

            coinNode.setWorldPosition(startWorld);
            coinNode.setWorldScale(startScale);
            coinNode.setWorldRotation(startRotation);

            coinNode.setSiblingIndex(
                this.effectsLayer.children.length - 1
            );

            coinNode.once(Node.EventType.NODE_DESTROYED, () => {
                finish(false);
            });

            const skeleton = coinNode.getComponent(sp.Skeleton);

            if(!skeleton?.skeletonData) {
                finish(false);
                return;
            }

            skeleton.enabled = true;
            skeleton.timeScale = 1;

            skeleton.clearTracks();
            skeleton.setToSetupPose();

            const startFlight = (): void => {
                if(isFinished || isFlying) return;

                if(!isValid(coinNode, true) || !isValid(skeleton, true)) {
                    finish(false);
                    return;
                }

                isFlying = true;

                releaseCollect();

                const goals = ResolutionManager.instance.isPortraitOrientation()
                    ? this.goalsPositions_Portrait
                    : this.goalsPositions;

                const targetGoal = goals.find(goal =>
                    goal?.node?.isValid &&
                    goal.getGoalId() === 'coin'
                );

                if(!targetGoal) {
                    console.warn('[BOARD COIN] Goal not found');

                    finish(false);
                    return;
                }

                const goalWorld = targetGoal.icon?.node?.isValid
                    ? targetGoal.icon.node.worldPosition.clone()
                    : targetGoal.node.worldPosition.clone();

                const targetLocal = Vec3.transformMat4(
                    new Vec3(),
                    goalWorld,
                    Mat4.invert(
                        new Mat4(),
                        this.effectsLayer.worldMatrix
                    )
                );

                skeleton.clearTracks();
                skeleton.setToSetupPose();

                if(skeleton.findAnimation('fly')) {
                    const flyEntry = skeleton.setAnimation(0, 'fly', true);

                    if(flyEntry) {
                        flyEntry.timeScale = 2.2;
                    }
                } else {
                    skeleton.setAnimation(0, 'touch', false);

                    const entry = skeleton.getCurrent(0);

                    if(entry) {
                        entry.trackTime = 0;
                        entry.timeScale = 0;
                    }

                    skeleton.updateAnimation(0);
                }

                const startPosition = coinNode.position.clone();
                const originalScale = coinNode.scale.clone();

                const arcHeight = 100;
                const flightTime = 0.6;

                tween(coinNode)
                    .to(flightTime, {
                        position: targetLocal,
                        scale: new Vec3(
                            originalScale.x * 0.4,
                            originalScale.y * 0.4,
                            originalScale.z
                        )
                    }, {
                        easing: 'quadInOut',

                        onUpdate: (target, ratio) => {
                            if(!isValid(coinNode, true)) return;

                            const t = ratio ?? 0;

                            const x = startPosition.x +
                                (targetLocal.x - startPosition.x) * t;

                            const y = startPosition.y +
                                (targetLocal.y - startPosition.y) * t +
                                Math.sin(Math.PI * t) * arcHeight;

                            coinNode.setPosition(x, y, startPosition.z);
                        }
                    })
                    .call(() => {
                        try {
                            if(isValid(targetGoal, true)) {
                                targetGoal.playCoinHit();
                            }
                        } finally {
                            finish(true);
                        }
                    })
                    .start();
            };

            if(!skeleton.findAnimation('collect')) {
                startFlight();
                return;
            }

            const collectEntry = skeleton.setAnimation(
                0,
                'collect',
                false
            );

            if(!collectEntry) {
                startFlight();
                return;
            }

            collectEntry.timeScale = 3;

            skeleton.setTrackCompleteListener(collectEntry, () => {
                try {
                    startFlight();
                } catch(error) {
                    console.error('[BOARD COIN] Flight start error:', error);

                    finish(false);
                }
            });

            skeleton.setTrackInterruptListener(collectEntry, () => {
                if(!isFlying) {
                    finish(false);
                }
            });

            skeleton.setTrackEndListener(collectEntry, () => {
                if(!isFlying) {
                    finish(false);
                }
            });

            onCollectStarted?.();

        } catch(error) {
            console.error('[BOARD COIN] Collect effect error:', error);

            finish(false);
        }
    }

    private createEggDragonEffect(sourceNode: Node, skin: string): void {
        if(
            !isValid(sourceNode, true) ||
            !isValid(this.effectsLayer, true) ||
            !isValid(this.field, true)
        ) {
            return;
        }

        const token = {};

        let dragonNode: Node | null = null;
        let isFinished = false;
        let isFlying = false;

        const finish = (): void => {
            if(isFinished) return;

            isFinished = true;

            if(isValid(dragonNode, true)) {
                dragonNode.destroy();
            }

            if(isValid(this.field, true)) {
                this.field.emit('goal_flight_finished', token);
            }
        };

        this.field.emit('goal_flight_started', token, 'easteregg');

        try {
            const startWorld = sourceNode.worldPosition.clone();
            const startScale = sourceNode.worldScale.clone();
            const startRotation = sourceNode.worldRotation.clone();

            dragonNode = instantiate(sourceNode);
            dragonNode.name = 'FlyingDragon';

            this.effectsLayer.addChild(dragonNode);

            dragonNode.active = true;
            dragonNode.setWorldPosition(startWorld);
            dragonNode.setWorldScale(startScale);
            dragonNode.setWorldRotation(startRotation);

            dragonNode.setSiblingIndex(
                this.effectsLayer.children.length - 1
            );

            dragonNode.once(Node.EventType.NODE_DESTROYED, finish);

            const skeleton = dragonNode.getComponent(sp.Skeleton);

            if(!skeleton?.skeletonData) {
                finish();
                return;
            }

            skeleton.enabled = true;
            skeleton.timeScale = 1;

            skeleton.clearTracks();
            skeleton.setSkin(skin);
            skeleton.setToSetupPose();

            const startFlight = (): void => {
                if(isFinished || isFlying) return;

                if(!isValid(dragonNode, true) || !isValid(skeleton, true)) {
                    finish();
                    return;
                }

                isFlying = true;

                const goals = ResolutionManager.instance.isPortraitOrientation()
                    ? this.goalsPositions_Portrait
                    : this.goalsPositions;

                const targetGoal = goals.find(goal =>
                    goal?.node?.isValid &&
                    goal.getGoalId() === 'easteregg'
                );

                if(!targetGoal) {
                    finish();
                    return;
                }

                const targetWorld = targetGoal.icon?.node?.isValid
                    ? targetGoal.icon.node.worldPosition.clone()
                    : targetGoal.node.worldPosition.clone();

                const dragonBone = skeleton.findBone('dragon_v');

                const dragonWorld = dragonBone
                    ? Vec3.transformMat4(
                        new Vec3(),
                        new Vec3(dragonBone.worldX, dragonBone.worldY, 0),
                        dragonNode.worldMatrix
                    )
                    : dragonNode.worldPosition.clone();

                skeleton.clearTracks();
                skeleton.setSkin(skin);
                skeleton.setToSetupPose();

                const flyEntry = skeleton.setAnimation(0, 'fly', true);

                if(!flyEntry) {
                    finish();
                    return;
                }

                const direction = targetWorld.x < dragonWorld.x ? -1 : 1;
                const currentScale = dragonNode.scale.clone();

                dragonNode.setScale(
                    Math.abs(currentScale.x) * direction,
                    currentScale.y,
                    currentScale.z
                );

                skeleton.updateAnimation(0);

                const flyBone = skeleton.findBone('dragon_v');

                const flyWorld = flyBone
                    ? Vec3.transformMat4(
                        new Vec3(),
                        new Vec3(flyBone.worldX, flyBone.worldY, 0),
                        dragonNode.worldMatrix
                    )
                    : dragonNode.worldPosition.clone();

                const correctedWorldPosition = dragonNode.worldPosition.clone()
                    .add(dragonWorld)
                    .subtract(flyWorld);

                dragonNode.setWorldPosition(correctedWorldPosition);

                const targetLocal = Vec3.transformMat4(
                    new Vec3(),
                    targetWorld,
                    Mat4.invert(new Mat4(), this.effectsLayer.worldMatrix)
                );

                const startPosition = dragonNode.position.clone();
                const originalScale = dragonNode.scale.clone();

                const flightTime = 0.8;
                const arcHeight = 100;

                tween(dragonNode)
                    .to(flightTime, {
                        position: targetLocal,
                        scale: new Vec3(
                            originalScale.x * 0.4,
                            originalScale.y * 0.4,
                            originalScale.z
                        )
                    }, {
                        easing: 'quadInOut',

                        onUpdate: (target, ratio) => {
                            if(!isValid(dragonNode, true)) return;

                            const t = ratio ?? 0;

                            const x = startPosition.x +
                                (targetLocal.x - startPosition.x) * t;

                            const y = startPosition.y +
                                (targetLocal.y - startPosition.y) * t +
                                Math.sin(Math.PI * t) * arcHeight;

                            dragonNode.setPosition(x, y, startPosition.z);
                        }
                    })
                    .call(finish)
                    .start();
            };

            if(!skeleton.findAnimation('activate')) {
                startFlight();
                return;
            }

            const activateEntry = skeleton.setAnimation(0, 'activate', false);

            if(!activateEntry) {
                startFlight();
                return;
            }

            activateEntry.timeScale = 2;

            skeleton.setTrackCompleteListener(activateEntry, () => {
                try {
                    startFlight();
                } catch(error) {
                    console.error('[EGG DRAGON] Flight error:', error);

                    finish();
                }
            });

            skeleton.setTrackInterruptListener(activateEntry, () => {
                if(!isFlying) finish();
            });

            skeleton.setTrackEndListener(activateEntry, () => {
                if(!isFlying) finish();
            });

        } catch(error) {
            console.error('[EGG DRAGON] Animation error:', error);

            finish();
        }
    }
}


