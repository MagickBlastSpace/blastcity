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

    private readonly otterBubbleFinishes: Set<() => void> = new Set();

    start(): void {
        this.field.on('otter_bubble_visual', this.createOtterBubbleEffect, this);
        this.field.on('otter_bubble_cancel_all', this.cancelAllOtterBubbleEffects, this);
        this.field.on('coin_reward', this.createEffectCoinReward, this);
        this.field.on('goal_effect', this.createSpecGoalEffect, this);
        this.field.on('goal_effect_positioned', this.createSpecGoalEffectPositioned, this);
        this.field.on('shell_pearl_fly', this.createShellPearlEffect, this);
        this.field.on('magic_hat_carrot_fly', this.createMagicHatCarrotEffect, this);
        this.field.on('egg_dragon_visual', this.createEggDragonEffect, this);
        this.field.on('coin_collect_visual', this.createBoardCoinEffect, this);
    }

    protected onDestroy(): void {
        this.cancelAllOtterBubbleEffects();
        if(!this.field?.isValid) return;

        this.field.off('otter_bubble_visual', this.createOtterBubbleEffect, this);
        this.field.off('otter_bubble_cancel_all', this.cancelAllOtterBubbleEffects, this);
        this.field.off('coin_reward', this.createEffectCoinReward, this);
        this.field.off('goal_effect', this.createSpecGoalEffect, this);
        this.field.off('goal_effect_positioned', this.createSpecGoalEffectPositioned, this);
        this.field.off('shell_pearl_fly', this.createShellPearlEffect, this);
        this.field.off('magic_hat_carrot_fly', this.createMagicHatCarrotEffect, this);
        this.field.off('egg_dragon_visual', this.createEggDragonEffect, this);
        this.field.off('coin_collect_visual', this.createBoardCoinEffect, this);
    }

    private cancelAllOtterBubbleEffects(): void {
        for(const finish of Array.from(this.otterBubbleFinishes)) finish();
    }

    private createOtterBubbleEffect(
        sourceNode: Node,
        targetNode: Node,
        onStarted: () => void,
        onFinished: () => void,
        isTargetCurrent: () => boolean
    ): void {
        if(!isValid(sourceNode, true) || !isValid(targetNode, true) ||
            !isValid(this.effectsLayer, true) || !this.enabledInHierarchy) return;

        const source = sourceNode.getComponent(sp.Skeleton);
        const target = targetNode.getChildByName('BubbleSpine')?.getComponent(sp.Skeleton);
        const layer = this.effectsLayer.getComponent(UITransform);
        if(!source?.skeletonData || !target || !layer ||
            !source.findAnimation('bubble')) return;

        const launchDelay = 4 / 30;
        const flightTime = 0.5;
        const arcHeight = 50;
        const targetWasEnabled = target.enabled;
        let bubble: Node | null = null;
        let tail: Node | null = null;
        let finished = false;
        let started = false;
        let stopFlight = (): void => {};

        const finish = (): void => {
            if(finished) return;
            finished = true;
            this.otterBubbleFinishes.delete(finish);
            this.unschedule(launch);
            stopFlight();
            if(isValid(targetNode, true)) targetNode.off(Node.EventType.NODE_DESTROYED, finish);
            if(isValid(sourceNode, true)) sourceNode.off(Node.EventType.NODE_DESTROYED, finish);
            if(isValid(target, true)) target.enabled = targetWasEnabled;
            if(isValid(bubble, true)) {
                bubble.off(Node.EventType.NODE_DESTROYED, finish);
                bubble.destroy();
            }
            if(isValid(tail, true)) tail.destroy();
            if(started) onFinished();
        };

        // A separate skeleton uses the same asset, not the otter's scripts or audio.
        const createFx = (name: string, animation: string, speed: number): Node => {
            const node = new Node(name);
            node.layer = this.effectsLayer.layer;
            this.effectsLayer.addChild(node);
            try {
                node.addComponent(UITransform);
                const skeleton = node.addComponent(sp.Skeleton);
                skeleton.skeletonData = source.skeletonData;
                skeleton.premultipliedAlpha = source.premultipliedAlpha;
                skeleton.timeScale = 1;
                skeleton.setToSetupPose();
                const entry = skeleton.setAnimation(0, animation, false);
                if(!entry) throw new Error('Missing animation: ' + animation);
                entry.timeScale = speed;
                skeleton.updateAnimation(0);
                return node;
            } catch(error) {
                node.destroy();
                throw error;
            }
        };

        const launch = (): void => {
            if(finished) return;
            if(!isValid(source, true) || !isValid(sourceNode, true) ||
                !isValid(target, true) || !isValid(this.effectsLayer, true) ||
                !isTargetCurrent()) {
                finish();
                return;
            }
            try {
                const bone = source.findBone('bubble_2');
                if(!bone || source.getCurrent(0)?.animation?.name !== 'activate') {
                    finish();
                    return;
                }
                const startWorld = Vec3.transformMat4(new Vec3(),
                    new Vec3(bone.worldX + 2.16, bone.worldY + 0.5, 0), sourceNode.worldMatrix);
                const startLocal = layer.convertToNodeSpaceAR(startWorld);
                const sourceScale = sourceNode.worldScale.clone();
                const targetScale = target.node.worldScale.clone();
                const endLocal = layer.convertToNodeSpaceAR(target.node.worldPosition);

                bubble = createFx('FlyingOtterBubble', 'bubble', 1);
                bubble.once(Node.EventType.NODE_DESTROYED, finish);
                bubble.setPosition(startLocal);
                bubble.setWorldRotation(target.node.worldRotation);
                bubble.setWorldScale(new Vec3(Math.abs(sourceScale.x) * 36 / 59,
                    Math.abs(sourceScale.y) * 36 / 59, Math.abs(sourceScale.z)));
                const startScale = bubble.scale.clone();
                // The old Bubble and the new final bubble have the same trimmed artwork size.
                bubble.setWorldScale(new Vec3(Math.abs(targetScale.x), Math.abs(targetScale.y),
                    Math.abs(targetScale.z)));
                const endScale = bubble.scale.clone();
                bubble.setScale(startScale);

                if(source.findAnimation('particle')) {
                    tail = createFx('OtterBubbleParticle', 'particle', 1 / flightTime);
                    tail.setPosition(startLocal);
                    tail.setWorldScale(new Vec3(Math.abs(sourceScale.x), Math.abs(sourceScale.y),
                        Math.abs(sourceScale.z)));
                    bubble.setSiblingIndex(this.effectsLayer.children.length - 1);
                }
                // Hide the selected small bubble at handoff; other small bubbles remain.
                source.setAttachment('bubble_2', '');
                const flight = tween(bubble)
                    .to(flightTime, { position: endLocal, scale: endScale }, {
                        easing: 'linear',
                        onUpdate: (_node, ratio) => {
                            if(finished) return;
                            if(!isValid(bubble, true) || !isValid(target, true) || !isTargetCurrent()) {
                                finish();
                                return;
                            }
                            const t = ratio ?? 0;
                            // Re-read the destination for orientation/layout changes.
                            const end = layer.convertToNodeSpaceAR(target.node.worldPosition);
                            const dx = end.x - startLocal.x;
                            const dy = end.y - startLocal.y;
                            bubble.setPosition(startLocal.x + dx * t,
                                startLocal.y + dy * t + Math.sin(Math.PI * t) * arcHeight,
                                startLocal.z + (end.z - startLocal.z) * t);
                            if(isValid(tail, true)) {
                                tail.setPosition(bubble.position);
                                tail.setRotationFromEuler(0, 0,
                                    Math.atan2(dy + Math.PI * arcHeight * Math.cos(Math.PI * t), dx) * 180 / Math.PI);
                            }
                        }
                    })
                    .call(() => {
                        console.log('[OTTER BUBBLE] Arrived');
                        finish();
                    });
                stopFlight = () => flight.stop();
                flight.start();
                console.log('[OTTER BUBBLE] Started', { start: startLocal, target: endLocal });
            } catch(error) {
                console.error('[OTTER BUBBLE] Effect error:', error);
                finish();
            }
        };

        try {
            this.otterBubbleFinishes.add(finish);
            targetNode.once(Node.EventType.NODE_DESTROYED, finish);
            sourceNode.once(Node.EventType.NODE_DESTROYED, finish);
            target.enabled = false;
            started = true;
            onStarted();
            this.scheduleOnce(launch, launchDelay);
        } catch(error) {
            console.error('[OTTER BUBBLE] Setup error:', error);
            finish();
        }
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
        let isJumpPending = false;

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

            const originalScale = dragonNode.scale.clone();
            const jumpStartScaleFactor = 1.862;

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

                const goals = ResolutionManager.instance.isPortraitOrientation() ? this.goalsPositions_Portrait : this.goalsPositions;

                const targetGoal = goals.find(goal => goal?.node?.isValid && goal.getGoalId() === 'easteregg');

                if(!targetGoal) {
                    finish();
                    return;
                }

                const targetWorld = targetGoal.icon?.node?.isValid ? targetGoal.icon.node.worldPosition.clone() : targetGoal.node.worldPosition.clone();

                const dragonBone = skeleton.findBone('dragon_v');

                const dragonWorld = dragonBone
                    ? Vec3.transformMat4(
                        new Vec3(),
                        new Vec3( dragonBone.worldX, dragonBone.worldY, 0 ),
                        dragonNode.worldMatrix
                    ) : dragonNode.worldPosition.clone();

                skeleton.clearTracks();
                skeleton.setSkin(skin);
                skeleton.setToSetupPose();

                const jumpEntry = skeleton.setAnimation( 0, 'jump',  false );

                if(!jumpEntry) {
                    finish();
                    return;
                }

                skeleton.timeScale = 1;
                jumpEntry.timeScale = 1;

                dragonNode.setScale(originalScale.x * jumpStartScaleFactor, originalScale.y * jumpStartScaleFactor,originalScale.z);

                skeleton.updateAnimation(0);

                const jumpBone = skeleton.findBone('dragon_v');

                const jumpWorld = jumpBone
                    ? Vec3.transformMat4(
                        new Vec3(),
                        new Vec3( jumpBone.worldX, jumpBone.worldY, 0 ),
                        dragonNode.worldMatrix
                    ) : dragonNode.worldPosition.clone();

                const correctedWorldPosition = dragonNode.worldPosition
                    .clone()
                    .add(dragonWorld)
                    .subtract(jumpWorld);

                dragonNode.setWorldPosition(correctedWorldPosition);

                const endScaleFactor = 0.4;

                const endBoneOffsetWorld = Vec3.transformMat4(
                    new Vec3(),
                    new Vec3(0, 15.87, 0),
                    dragonNode.worldMatrix
                )
                    .subtract(dragonNode.worldPosition)
                    .multiplyScalar(endScaleFactor / jumpStartScaleFactor);

                const correctedTargetWorld = targetWorld
                    .clone()
                    .subtract(endBoneOffsetWorld);

                const targetLocal = Vec3.transformMat4(
                    new Vec3(),
                    correctedTargetWorld,
                    Mat4.invert(
                        new Mat4(),
                        this.effectsLayer.worldMatrix
                    )
                );

                const jumpTime = 20 / 30;

                console.log('[EGG JUMP] Started', {
                    skin,
                    duration: jumpTime,
                    start: dragonNode.position.clone(),
                    target: targetLocal.clone()
                });

                tween(dragonNode)
                    .to(jumpTime, {
                        position: targetLocal
                    }, {
                        easing: 'linear',

                        onUpdate: (target, ratio) => {
                            if(!isValid(dragonNode, true)) return;

                            const t = ratio ?? 0;

                            const scaleProgress = t * t;

                            const scaleFactor =
                                jumpStartScaleFactor +
                                (endScaleFactor - jumpStartScaleFactor) *
                                scaleProgress;

                            dragonNode.setScale(
                                originalScale.x * scaleFactor,
                                originalScale.y * scaleFactor,
                                originalScale.z
                            );
                        }
                    })
                    .call(() => {
                        finish();
                    })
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

            activateEntry.timeScale = 1;

            skeleton.setTrackCompleteListener(activateEntry, () => {
                if(isFinished || isFlying || isJumpPending) return;

                isJumpPending = true;

                this.scheduleOnce(() => {
                    if(isFinished) return;

                    try {
                        startFlight();
                    } catch(error) {
                        console.error('[EGG DRAGON] Jump error:', error);
                        finish();
                    }
                }, 0);
            });

            skeleton.setTrackInterruptListener(activateEntry, () => {
                if(!isFlying && !isJumpPending) {
                    finish();
                }
            });

            skeleton.setTrackEndListener(activateEntry, () => {
                if(!isFlying && !isJumpPending) {
                    finish();
                }
});

        } catch(error) {
            console.error('[EGG DRAGON] Animation error:', error);

            finish();
        }
    }
}


