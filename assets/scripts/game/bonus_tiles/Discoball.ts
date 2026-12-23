import { _decorator, instantiate, isValid, Node, sp, Sprite, SpriteFrame, tween, UIOpacity, Vec2, Vec3 } from 'cc';
import { UITile } from '../../ui/UITile';
import { SpriteTileData } from '../Tile';
import { TileBase } from '../TileBase';
import { BonusTileBase } from './BonusTileBase';

const { ccclass, property } = _decorator;

type DiscoballTarget = {
    row: number;
    col: number;
    color: string;
    node: Node;
};

@ccclass('Discoball')
export class Discoball extends BonusTileBase {

    @property(SpriteFrame)
    multi: SpriteFrame = null;

    @property(SpriteFrame)
    super: SpriteFrame = null;

    @property([SpriteTileData])
    multiIcons: SpriteTileData[] = [];

    @property([SpriteTileData])
    superIcons: SpriteTileData[] = [];

    @property(Sprite)
    icon: Sprite = null;

    @property(sp.Skeleton)
    discoballSpine: sp.Skeleton = null;

    @property
    comboMergeDuration: number = 0.2;

    @property
    comboAnimationTimeScale: number = 1.5;

    // Legacy prefab setting; the electric wave now owns the arc geometry.
    @property
    comboWhiteLinesCount: number = 16;

    private comboPartnerFxNode: Node | null = null;

    private primaryColor: string = '';
    private secondaryColor: string = '';

    private disco_disco_time: number = 0.7;
    private currentSpineSkin: string = '';
    private isSpineSpawned: boolean = false;
    private isSpineActivationStarted: boolean = false;
    private isSpineActivationCompleted: boolean = false;
    private activeFxNode: Node | null = null;
    private activeHoldNode: Node | null = null;
    private activeReadyCallbacks: Array<() => void> = [];

    init(row: number, col: number, tileType: string): void {
        super.init(row, col, tileType);

        const uiTile = this.node.getComponent(UITile);

        if (
            uiTile &&
            this.discoballSpine &&
            uiTile.spine === this.discoballSpine
        ) {
            uiTile.keepSpineVisible = true;
        }

        if(this.icon) {
            this.icon.spriteFrame = (this.tileType === 'multi' ? this.multi : this.super) ?? this.icon.spriteFrame;
            this.icon.enabled = true;
        }
    }

    getMatches(field: Node[][], statuses: Node[][], isBlockingCombo: boolean): Node[] {
        if(this.isActivated) return [];

        this.combo = '';
        if(!isBlockingCombo) this.getCombo(field);

        return isBlockingCombo
            ? this.getMatchesClear(field, statuses)
            : this.getDiscoballMatchesByType(field, statuses);
    }

    getMatchesClear(field: Node[][], statuses: Node[][]): Node[] {
        return this.getDiscoballMatchesByType(field, statuses);
    }

    getDiscoballMatchesByType(field: Node[][], statuses: Node[][]): Node[] {
        if(this.isActivated) return [];
        this.isShifts = false;

        if(this.isCombo()) return this.getMatchesByCombo(field, statuses);

        const tiles = this.tileType === 'super'
            ? this.getTwoBiggestCommonTilesGroups(field, statuses)
            : this.getBiggestCommonTilesGroup(field, statuses);

        this.isActivated = true;
        const targets = this.toTargets(tiles);

        for(const tile of tiles) {
            tile.startShake();
            this.node.emit('goal', 'discoball');
        }

        let progressive = false;
        this.node.emit('discoball_progressive_begin', targets, (accepted: boolean) => {
            progressive = accepted;
        });
        const interval = progressive ? this.getIsolatedLineInterval(targets.length) : this.timeBetweenTiles;
        this.reserveRespawnForLines(targets.length, interval, progressive);
        const resolve = (target: DiscoballTarget, reached: boolean): void => {
            if(progressive) {
                this.node.emit('discoball_progressive_resolve', target.row, target.col, target.node, reached);
            } else if(reached) {
                this.node.emit('extra_hit_with_damage', target.row, target.col);
            }
        };
        let started = false;
        const launch = (): void => {
            if(started || !isValid(this.node, true)) return;
            started = true;
            this.launchTargetLines(field, targets, target => resolve(target, true), () => {
                this.node.emit('clear_lines');
                this.finishActiveFx(() => {
                    if(!isValid(this.node, true)) return;
                    if(progressive) {
                        this.node.emit('discoball_progressive_resolve', this.row, this.col, this.node, true);
                    } else {
                        this.node.emit('extra_hit_with_damage', this.row, this.col);
                    }
                    this.setRespawnEvent(0);
                }, progressive);
            }, progressive ? {interval, onSkipped: target => resolve(target, false)} : undefined);
        };
        this.activateIsolatedDiscoballAnimation(1, undefined, launch);
        // Fallback only if the isolated ready callback never arrives.
        if(progressive) this.scheduleOnce(launch, this.getActiveDuration() + 0.25);

        this.playDiscoballSound();
        return [];
    }

    getMatchesByCombo(field: Node[][], statuses: Node[][]): Node[] {
        this.isActivated = true;

        if(this.combo === 'rocket_vertical' || this.combo === 'rocket_horizontal') {
            return this.getRocketComboMatches(field, statuses);
        }
        if(this.combo === 'bomb') return this.getBombComboMatches(field, statuses);
        if(this.availableColors.includes(this.combo) || this.combo === 'multi') {
            return this.getDiscoballComboMatches(field, statuses);
        }
        if(this.combo === 'super') return this.getSuperDiscoballComboMatches(field, statuses);

        return [];
    }

    getRocketComboMatches(field: Node[][], statuses: Node[][]): Node[] {
        return this.startBonusCombo(field, statuses, 'rocket');
    }

    getBombComboMatches(field: Node[][], statuses: Node[][]): Node[] {
        return this.startBonusCombo(field, statuses, 'bomb');
    }

    private startBonusCombo(field: Node[][], statuses: Node[][], bonus: 'rocket' | 'bomb'): Node[] {
        const tiles = this.tileType === 'super'
            ? this.getTwoBiggestCommonTilesGroups(field, statuses)
            : this.getBiggestCommonTilesGroup(field, statuses);
        const targets = this.toTargets(tiles);

        for(const target of targets) this.node.emit('goal', 'discoball');
        this.runBonusConversionLines(field, targets, target => {
            const bonusType = bonus === 'bomb'
                ? 'bomb'
                : Math.random() < 0.5 ? 'rocket_vertical' : 'rocket_horizontal';
            this.node.emit('change_bonus', target.row, target.col, bonusType, true);
        }, () => {
            if(!isValid(this.node, true)) return;

            if(!this.comboPosition) {
                console.error('[DISCO COMBO] Partner position missing');
                this.setRespawnEvent(0);
                return;
            }

            const originalBonusType = bonus === 'bomb' ? 'bomb' : this.combo;
            console.log('[DISCO COMBO] Preserve original bonuses', {
                discoball: [this.row, this.col],
                partner: [this.comboPosition.x, this.comboPosition.y],
                bonusType: originalBonusType
            });

            this.node.emit(
                'finish_discoball_bonus_combo',
                this.row,
                this.col,
                this.comboPosition.x,
                this.comboPosition.y,
                originalBonusType
            );
        });

        this.playComboSound();
        return [];
    }

    // Shared transformation barrier. The original targets must remain in
    // their cells until every conversion callback has resolved. No gravity
    // or bonus-pool activation is requested between individual ray hits.
    private runBonusConversionLines(field: Node[][], targets: DiscoballTarget[],
        convert: (target: DiscoballTarget) => void, finish: () => void): void {
        const interval = this.getIsolatedLineInterval(targets.length);
        this.reserveRespawnForLines(targets.length, interval, true);
        let started = false;
        const launch = () => {
            if(started || !isValid(this.node, true)) return;
            started = true;
            this.launchTargetLines(field, targets, convert, () => {
                this.node.emit('clear_lines');
                this.finishActiveFx(() => {
                    if(isValid(this.node, true)) finish();
                }, true);
            }, {interval, onSkipped: () => {}});
        };
        this.activateIsolatedDiscoballAnimation(1, undefined, launch);
        this.scheduleOnce(launch, this.getActiveDuration() + 0.25);
    }

    // When the player taps the rocket/bomb rather than the ball, retain
    // that emitter's existing selection, conversion and original-pair hit
    // rules. The ball owns the reservation and the independent line FX.
    public startPartnerBonusCombo(field: Node[][], tiles: TileBase[],
        convert: (tile: TileBase) => void, finishPair: () => void): void {
        this.runBonusConversionLines(field, this.toTargets(tiles), target => {
            const tile = target.node.getComponent(TileBase);
            if(tile) convert(tile);
        }, () => {
            finishPair();
            // The component may be queued for destruction by finishPair;
            // the field's listener is still present in this synchronous call.
            this.node.emit('activate_bonus_pool');
        });
    }

    getDiscoballComboMatches(field: Node[][], statuses: Node[][]): Node[] {
        return this.startDoubleDiscoballCombo(field, false);
    }

    getSuperDiscoballComboMatches(field: Node[][], statuses: Node[][]): Node[] {
        return this.startDoubleDiscoballCombo(field, true);
    }

    private startDoubleDiscoballCombo(field: Node[][], doubleHit: boolean): Node[] {
        const speed = Math.max(0.1, this.comboAnimationTimeScale);
        const duration = this.discoballSpine?.findAnimation('activate_big_electric')?.duration ?? 3.1667;
        const reserve = Math.max(
            this.getActiveDuration() + 0.15,
            Math.max(0, this.comboMergeDuration) + duration / speed
        ) + (doubleHit ? this.disco_disco_time : 0) + this.respawnDelay + 0.35;
        this.setRespawnEvent(reserve);
        this.playDoubleDiscoballSound();

        let resolved = false;
        const resolve = () => {
            if (resolved || !isValid(this.node, true)) return;
            resolved = true;
            // Also clean up interrupted merge/wave visuals on the watchdog path.
            for(const visual of [this.activeFxNode, this.comboPartnerFxNode]) {
                if(isValid(visual, true)) {
                    visual.active = false;
                    visual.destroy();
                }
            }
            this.activeFxNode = null;
            this.comboPartnerFxNode = null;
            this.node.emit('clear_white_lines');

            const hitField = (skipSource: boolean) => {
                for (let i = 0; i < field.length; i++) {
                    for (let j = 0; j < (field[0]?.length ?? 0); j++) {
                        if (skipSource && i === this.row && j === this.col) continue;
                        this.node.emit('extra_hit', i, j, this.isChain(i, j), 0);
                        this.node.emit('goal', 'discoball');
                    }
                }
            };
            const finish = () => {
                hitField(false);
                this.clearTiles();
                this.setRespawnEvent(0);
            };

            if (doubleHit) {
                hitField(true);
                this.scheduleOnce(() => {
                    if (isValid(this.node, true)) finish();
                }, this.disco_disco_time);
            } else {
                finish();
            }
        };

        if (!this.playDoubleDiscoballCombo(field, resolve)) {
            this.startBothDiscoballActives(field, other => {
                this.finishBothDiscoballFx(other, resolve);
            });
        }
        // The electric wave already applies damage at its authored impact;
        // never repeat the first pulse or shorten the double-hit interval.
        this.scheduleOnce(resolve, Math.max(this.getActiveDuration() + 0.5,
            Math.max(0, this.comboMergeDuration) + duration / speed + 0.35));
        return [];
    }

    private cloneComboVisual(ball: Discoball, overlay: Node, name: string): Node {
        const source = ball.discoballSpine.node;
        const clone = instantiate(source);
        clone.name = name;
        try {
            overlay.addChild(clone);
            clone.setWorldPosition(source.worldPosition);
            clone.setWorldRotation(source.worldRotation);
            clone.setWorldScale(source.worldScale);
            clone.active = true;
            const skeleton = clone.getComponent(sp.Skeleton);
            if (!skeleton) throw new Error('Discoball combo skeleton missing');
            skeleton.enabled = true;
            skeleton.clearTracks();
            skeleton.setSkin(ball.getLineSkinName());
            skeleton.setToSetupPose();
            skeleton.timeScale = 1;
            if (!skeleton.setAnimation(0, 'idle', true)) {
                throw new Error('Discoball idle animation missing');
            }
            return clone;
        } catch (error) {
            clone.destroy();
            throw error;
        }
    }

    private playDoubleDiscoballCombo(field: Node[][], onImpact: () => void): boolean {
        const other = this.getComboDiscoball(field);
        const uiTile = this.node.getComponent(UITile);
        const otherUiTile = other?.node.getComponent(UITile);
        const overlay = uiTile?.getAnimationsLayout();
        if (!other || !overlay?.isValid || !this.discoballSpine?.skeletonData ||
            !other.discoballSpine?.skeletonData ||
            !this.discoballSpine.findAnimation('activate_big_electric')) return false;

        let main: Node | null = null;
        let partner: Node | null = null;
        try {
            main = this.cloneComboVisual(this, overlay, 'DiscoballComboMain');
            partner = this.cloneComboVisual(other, overlay, 'DiscoballComboPartner');
        } catch (error) {
            console.error('[DISCO DUO] Visual setup failed', error);
            if (main?.isValid) main.destroy();
            if (partner?.isValid) partner.destroy();
            return false;
        }

        const mainVisual = main!;
        const partnerVisual = partner!;
        const skeleton = mainVisual.getComponent(sp.Skeleton)!;
        for (const ball of [this, other]) {
            if (ball.activeFxNode?.isValid) ball.activeFxNode.destroy();
            if (ball.activeHoldNode?.isValid) ball.activeHoldNode.destroy();
            ball.activeFxNode = null;
            ball.activeHoldNode = null;
            ball.activeReadyCallbacks.length = 0;
            ball.isSpineActivationStarted = true;
            ball.isSpineActivationCompleted = true;
            ball.isActivated = true;
            ball.discoballSpine.node.active = false;
            if (ball.icon) ball.icon.enabled = false;
        }
        uiTile?.setSpineDestroyOnly(true);
        otherUiTile?.setSpineDestroyOnly(true);
        this.activeFxNode = mainVisual;
        this.comboPartnerFxNode = partnerVisual;

        const speed = Math.max(0.1, this.comboAnimationTimeScale);
        const mergeTime = Math.max(0, this.comboMergeDuration);
        let impacted = false;
        const impact = () => {
            if (impacted || !isValid(this.node, true)) return;
            impacted = true;
            if (this.activeFxNode === mainVisual) this.activeFxNode = null;
            // The authored wave has reached its impact. Do not retain its
            // electric tail over the next board.
            if(isValid(mainVisual, true)) {
                mainVisual.active = false;
                mainVisual.destroy();
            }
            onImpact();
        };

        tween(partnerVisual)
            .to(mergeTime, {
                position: mainVisual.position.clone(),
                scale: partnerVisual.scale.clone().multiplyScalar(0.65)
            }, { easing: 'quadIn' })
            .call(() => {
                if (partnerVisual.isValid) partnerVisual.destroy();
                if (this.comboPartnerFxNode === partnerVisual) this.comboPartnerFxNode = null;
                if (!isValid(this.node, true) || !mainVisual.isValid) return;
                try {
                    skeleton.clearTracks();
                    skeleton.setSkin('white');
                    skeleton.setToSetupPose();
                    skeleton.timeScale = speed;
                    const track = skeleton.setAnimation(0, 'activate_big_electric', false);
                    if (!track) throw new Error('Cannot start activate_big_electric');

                    // Both wave branches are scaled together before the first
                    // rendered frame. The arcs inherit fx_0's animated scale.
                    try {
                        this.fitComboWaveToField(field, mainVisual, skeleton);
                    } catch (error) {
                        console.warn('[DISCO COMBO] Wave scaling failed:', error);
                    }

                    // Impact follows the nearly fully expanded wave, not an
                    // independent pre-blast lightning sequence.
                    const waveImpactTime = 0.78 / speed;
                    this.scheduleOnce(() => {
                        if(impacted || !isValid(mainVisual, true)) return;
                        const opacity = mainVisual.getComponent(UIOpacity) ?? mainVisual.addComponent(UIOpacity);
                        tween(opacity).to(Math.min(0.06, waveImpactTime), {opacity: 0}).start();
                    }, Math.max(0, waveImpactTime - 0.06));
                    this.scheduleOnce(impact, waveImpactTime);
                    skeleton.setTrackCompleteListener(track, () => {
                        if (!impacted) impact();
                        if (isValid(mainVisual, true)) mainVisual.destroy();
                    });
                } catch (error) {
                    console.error('[DISCO DUO] activate_big_electric failed', error);
                    if (mainVisual.isValid) mainVisual.destroy();
                    impact();
                }
            })
            .start();
        return true;
    }

    private fitComboWaveToField(
        field: Node[][],
        visual: Node,
        skeleton: sp.Skeleton
    ): void {
        if (!visual?.isValid || !skeleton?.isValid) return;

        const center = visual.worldPosition;
        let maxDistance = 0;

        for (const row of field) {
            for (const node of row) {
                if (!isValid(node, true) || !node.activeInHierarchy) continue;

                const tile = node.getComponent(TileBase);

                if (!tile || tile.isEmptyTile()) continue;

                const point = node.worldPosition;

                maxDistance = Math.max(
                    maxDistance,
                    Math.hypot(
                        point.x - center.x,
                        point.y - center.y
                    )
                );
            }
        }

        const scale = visual.worldScale;

        const importScale =
            Math.abs(skeleton.skeletonData?.scale ?? 1) || 1;

        const worldUnit =
            Math.min(
                Math.abs(scale.x),
                Math.abs(scale.y)
            ) * importScale;

        if (worldUnit <= 0) return;

        const factor = Math.max(
            1,
            (maxDistance + 120 * worldUnit) /
            (1250 * worldUnit)
        );

        for (const name of ['activate_duo', 'activate_fx']) {
            const bone = skeleton.findBone(name);

            if (bone) {
                bone.scaleX *= factor;
                bone.scaleY *= factor;
            }
        }

        console.log('[DISCO COMBO WAVE]', {
            maxDistance,
            importScale,
            worldUnit,
            factor
        });
    }

    private getComboDiscoball(field: Node[][]): Discoball | null {
        if(!this.comboPosition) return null;
        const tile = field[this.comboPosition.x]?.[this.comboPosition.y];
        if(!tile?.isValid || tile === this.node) return null;
        const other = tile.getComponent(Discoball);
        if(!other?.isValid) return null;
        return other;
    }

    private startBothDiscoballActives(field: Node[][], onReady: (other: Discoball | null) => void): void {
        const other = this.getComboDiscoball(field);
        let pending = other ? 2 : 1;
        const ready = () => {
            pending--;
            if(pending === 0 && this.node.isValid) onReady(other);
        };

        this.activateIsolatedDiscoballAnimation(1, undefined, ready);
        if(other) other.activateIsolatedDiscoballAnimation(1, undefined, ready);
    }

    private finishBothDiscoballFx(other: Discoball | null, onFinished: () => void): void {
        let pending = other ? 2 : 1;
        const finished = () => {
            pending--;
            if(pending === 0) onFinished();
        };

        this.finishActiveFx(finished);
        if(other?.isValid) other.finishActiveFx(finished);
        else if(other) finished();
    }

    private toTargets(tiles: TileBase[]): DiscoballTarget[] {
        return tiles.map(tile => ({
            row: tile.getRow(),
            col: tile.getCol(),
            color: tile.getTileType(),
            node: tile.node
        })).filter(target => target.row !== this.row || target.col !== this.col);
    }

    private isTargetAvailable(field: Node[][], target: DiscoballTarget): boolean {
        const tile = field[target.row]?.[target.col];

        if(!tile || !isValid(tile, true)) return false;
        if(tile !== target.node) return false;
        if(!tile.activeInHierarchy) return false;

        const tileComp = tile.getComponent(TileBase);

        if(!tileComp || !isValid(tileComp, true)) return false;
        if(tileComp.isEmptyTile()) return false;
        if(tileComp.getTileType() !== target.color) return false;

        return true;
    }

    private launchTargetLines(
        field: Node[][],
        targets: DiscoballTarget[],
        onHit: (target: DiscoballTarget) => void,
        onAllFinished: () => void,
        progressive?: {interval: number; onSkipped: (target: DiscoballTarget) => void}
    ): void {
        const availableTargets = targets.filter(target => {
            const available = this.isTargetAvailable(field, target);
            if(!available) progressive?.onSkipped(target);
            return available;
        });

        console.log('[DISCO TARGETS FILTERED]', {
            original: targets.length,
            available: availableTargets.length,
            skipped: targets.length - availableTargets.length
        });

        if(availableTargets.length === 0) {
            onAllFinished();
            return;
        }

        let remaining = availableTargets.length;
        const from = new Vec2(this.row, this.col);

        const finishTarget = (): void => {
            remaining--;

            if(remaining === 0) {
                onAllFinished();
            }
        };

        for(let i = 0; i < availableTargets.length; i++) {
            const target = availableTargets[i];
            const to = new Vec2(target.row, target.col);
            const skin = this.getLineSkinName();
            const animation = this.getLineAnimationForTarget(target.color);

            this.scheduleOnce(() => {
                if(!isValid(this, true) || !isValid(this.node, true)) return;

                if(!this.isTargetAvailable(field, target)) {
                    console.log('[DISCO LINE SKIPPED]', {
                        row: target.row,
                        col: target.col,
                        color: target.color
                    });

                    progressive?.onSkipped(target);
                    finishTarget();
                    return;
                }

                let completed = false;
                let closeVisual: (() => void) | undefined;

                const complete = (reached: boolean) => {
                    if(completed) return;
                    completed = true;
                    if(progressive) this.unschedule(impact);
                    // The visual is hidden synchronously, BEFORE damage or
                    // conversion can release a cell or start a bonus pool.
                    try {
                        closeVisual?.();
                    } catch(error) {
                        console.warn('[DISCO LINE] Visual close failed:', error);
                    }

                    if(!isValid(this, true) || !isValid(this.node, true)) return;

                    if(!reached) {
                        console.warn('[DISCO LINE] Visual failed, finishing gameplay target:', target);
                    }

                    try {
                        if(progressive && !this.isTargetAvailable(field, target)) progressive.onSkipped(target);
                        else onHit(target);
                    } catch(error) {
                        console.error('[DISCO LINE] Target action failed:', target, error);
                    }

                    console.log('[DISCO LINE ARRIVED]', {
                        row: target.row,
                        col: target.col,
                        color: target.color,
                        remaining: remaining - 1
                    });

                    finishTarget();
                };

                const impact = (): void => complete(true);
                // In the supplied sphere Spine export, both light_color_1 and
                // light_color_2 reach full extension at 0.3333s, then retain
                // their glow until 2.0333s. The renderer sets timeScale = 1.
                // Apply the hit at extension, not at the end of the glow.
                // Keep the original completion/failure callback as a fallback;
                // its later notification cannot hit a second time.
                if(progressive) this.scheduleOnce(impact, this.getIsolatedLineImpactTime());
                try {
                    this.renderLine(from, to, skin, animation, complete,
                        progressive ? this.getIsolatedLineImpactTime() : undefined,
                        close => {
                            closeVisual = close;
                            if(completed) close();
                        });
                } catch(error) {
                    console.error('[DISCO LINE] renderLine failed:', error);
                    complete(false);
                }
            }, i * (progressive?.interval ?? this.timeBetweenTiles));
        }
    }

    private getIsolatedLineInterval(targetCount: number): number {
        // Keep small groups readable, distribute larger groups more densely.
        // Never change the Spine ray playback speed or target selection.
        return Math.max(0.045, Math.min(0.1, 2 / Math.max(1, targetCount)));
    }

    private getIsolatedLineImpactTime(): number {
        return 0.3333;
    }

    private getActiveDuration(): number {
        try {
            return Math.max(0.8333, this.discoballSpine?.findAnimation('activate')?.duration ?? 2.2333);
        } catch(error) {
            return 2.2333;
        }
    }

    private getMaxLineDuration(): number {
        let duration = 2.0333;
        this.node.emit('get_discoball_light_duration', (actual: number) => {
            if(Number.isFinite(actual) && actual > 0) duration = actual;
        });
        return duration;
    }

    private reserveRespawnForLines(targetCount: number, interval = this.timeBetweenTiles, progressive = false): void {
        const lastStart = Math.max(0, targetCount - 1) * interval;
        const lineTime = progressive ? this.getIsolatedLineImpactTime() : this.getMaxLineDuration();
        const scheduledTime = this.getActiveDuration() + lastStart + lineTime + 0.15 + 0.3;
        this.setRespawnEvent(scheduledTime);
        console.log('[DISCO RESPAWN RESERVED]', { targetCount, scheduledTime });
    }

    changeTile(tile: TileBase, tileType: string): void {
        if(!tile) return;
        try {
            this.node.emit('change_bonus', tile.getRow(), tile.getCol(), tileType, true);
        } catch(error) {
            console.error('[DISCO] changeTile failed:', error);
        }
    }

    setRespawnEvent(timeToRespawn: number): void {
        this.node.emit('respawn', timeToRespawn);
    }

    isChain(row: number, col: number): boolean {
        return row !== this.row && col !== this.col && row !== this.row + 1 && row !== this.row - 1 && col !== this.col + 1 && col !== this.col - 1;
    }

    activateDiscoballComboAnimation(field: Node[][]): void {
        const other = this.getComboDiscoball(field);
        if(other) other.activateIsolatedDiscoballAnimation(1);
    }

    playHideAnimation(nodeToHide: Node, onFinished?: () => void): void {
        if(!nodeToHide?.isValid) {
            onFinished?.();
            return;
        }
        tween(nodeToHide)
            .to(0.15, { scale: new Vec3(0, 0, 0) }, { easing: 'linear' })
            .call(() => onFinished?.())
            .start();
    }

    private finishActiveFx(onFinished: () => void, watchdog = false): void {
        const activeNode = this.activeFxNode;
        const holdNode = this.activeHoldNode;

        let finished = false;

        const finish = (): void => {
            if (finished) return;
            finished = true;

            if (activeNode?.isValid) {
                activeNode.destroy();
            }

            if (holdNode?.isValid) {
                holdNode.destroy();
            }

            if (this.activeFxNode === activeNode) {
                this.activeFxNode = null;
            }

            if (this.activeHoldNode === holdNode) {
                this.activeHoldNode = null;
            }

            onFinished();
        };

        const visibleNode =
            holdNode?.isValid && holdNode.activeInHierarchy
                ? holdNode
                : activeNode;

        if (!visibleNode?.isValid) {
            finish();
            return;
        }

        console.log('[DISCO FINAL HIDE START]', {
            row: this.row,
            col: this.col,
            visual: visibleNode.name
        });

        if(watchdog) this.scheduleOnce(finish, 0.3);
        this.playHideAnimation(visibleNode, finish);
    }

    activateIsolatedDiscoballAnimation(
        timeScale: number,
        visibleUntil?: number,
        onReady?: () => void
    ): void {
        if(this.playNewDiscoballActivation(onReady)) return;

        let colorString = '0';
        const numbers: Record<string, string> = {
            yellow: '1', red: '2', blue: '3', green: '4', purple: '5', orange: '6'
        };
        colorString = numbers[this.primaryColor] ?? '0';
        if(this.tileType === 'super') colorString += `_${numbers[this.secondaryColor] ?? '0'}`;
        this.playAnimation('discoball_color' + colorString, false, Math.min(1, timeScale));
        this.scheduleOnce(() => onReady?.(), this.getActiveDuration());
    }

    activateFastAnimation() {
        let colorString = "0";

        switch(this.primaryColor) {
            case "yellow":
                colorString = "1";
                break;
            case "red":
                colorString = "2";
                break;
            case "blue":
                colorString = "3";
                break;
            case "green":
                colorString = "4";
                break;
            case "purple":
                colorString = "5";
                break;
            case "orange":
                colorString = "6";
                break;
        }

        if(this.tileType === "super") {
            switch(this.secondaryColor) {
                case "yellow":
                    colorString += "_1";
                    break;
                case "red":
                    colorString += "_2";
                    break;
                case "blue":
                    colorString += "_3";
                    break;
                case "green":
                    colorString += "_4";
                    break;
                case "purple":
                    colorString += "_5";
                    break;
                case "orange":
                    colorString += "_6";
                    break;
            }
        }

        this.playAnimation("discoball_color" + colorString, false, 10);
    }


    private playNewDiscoballSpawn(): void {
        const skeleton = this.discoballSpine;

        if(!skeleton || !skeleton.skeletonData) {
            console.warn('[DISCO SPINE] New Spine missing');
            return;
        }

        if(this.isSpineActivationStarted) {
            return;
        }

        if(!this.primaryColor) {
            console.warn('[DISCO SPINE] Primary color not selected');
            return;
        }

        if(this.tileType === 'super' && !this.secondaryColor) {
            return;
        }

        const skinName = this.getLineSkinName();

        const visualNode = skeleton.node;
        visualNode.active = true;
        skeleton.enabled = true;

        if(!visualNode.activeInHierarchy) {
            console.warn('[DISCO SPINE] Node is inactive in hierarchy');
            return;
        }

        try {
            if(this.currentSpineSkin !== skinName) {
                skeleton.setSkin(skinName);
                skeleton.setSlotsToSetupPose();

                this.currentSpineSkin = skinName;

                console.log('[DISCO SPINE COLOR]', {
                    type: this.tileType,
                    skin: skinName,
                    isSpineSpawned: this.isSpineSpawned
                });
            }

            if(this.isSpineSpawned) {
                return;
            }

            skeleton.clearTracks();
            skeleton.setToSetupPose();

            const spawnTrack = skeleton.setAnimation(
                0,
                'appiert',
                false
            );

            if(!spawnTrack) {
                throw new Error('Cannot start appiert animation');
            }

            skeleton.addAnimation(
                0,
                'idle',
                true,
                0
            );

            this.isSpineSpawned = true;

            if(this.icon) {
                this.icon.enabled = false;
            }

            console.log('[DISCO SPINE SPAWN]', {
                type: this.tileType,
                skin: skinName,
                animation: 'appiert -> idle',
                duration: spawnTrack.animation?.duration
            });

        } catch(error) {
            console.error('[DISCO SPINE] Spawn failed:', error);

            if(!this.isSpineSpawned) {
                visualNode.active = false;

                if(this.icon) {
                    this.icon.enabled = true;
                }
            }
        }
    }

    setColor(primaryColor: string, secondaryColor: string) {
        this.primaryColor = primaryColor;
        this.secondaryColor = secondaryColor;

        const coloredFrame = this.tileType === 'multi'
            ? this.multiIcons.find(i => i.id === primaryColor)?.icon
            : this.superIcons.find(i => i.id === `${primaryColor}_${secondaryColor}`)?.icon;

        if(this.icon) {
            if(coloredFrame) {
                this.icon.spriteFrame = coloredFrame;
            }
            else {
                this.icon.spriteFrame = this.icon.spriteFrame ?? (this.tileType === 'multi' ? this.multi : this.super);

                console.warn('[DISCO SPAWN] Colored icon missing, using fallback:', {
                    row: this.row,
                    col: this.col,
                    type: this.tileType,
                    primaryColor,
                    secondaryColor
                });
            }

            if(!this.isSpineSpawned && !this.isSpineActivationStarted) {
                this.icon.enabled = true;
            }
        }

        this.playNewDiscoballSpawn();

        if(!this.isSpineSpawned && !this.isSpineActivationStarted && this.icon) {
            this.icon.enabled = true;
        }
    }


    public getLineSkinName(): string {
        if(this.tileType !== 'super' || !this.secondaryColor) {
            return this.primaryColor || 'blue';
        }

        const colorOrder = ['yellow', 'red', 'purple', 'green', 'blue'];

        const firstIndex = colorOrder.indexOf(this.primaryColor);
        const secondIndex = colorOrder.indexOf(this.secondaryColor);

        if(firstIndex < 0 || secondIndex < 0 || firstIndex === secondIndex) {
            return this.primaryColor || 'blue';
        }

        return firstIndex < secondIndex
            ? `${this.primaryColor}_${this.secondaryColor}`
            : `${this.secondaryColor}_${this.primaryColor}`;
    }

    public getLineAnimationForTarget(
        targetColor: string
    ): 'light_color_1' | 'light_color_2' {
        const skinName = this.getLineSkinName();
        const colors = skinName.split('_');

        if(colors.length === 2 && targetColor === colors[1]) {
            return 'light_color_2';
        }

        return 'light_color_1';
    }


    private playNewDiscoballActivation(onReady?: () => void): boolean {
        if(this.tileType !== 'multi' && this.tileType !== 'super') return false;
        if(this.tileType === 'super' && !this.secondaryColor) return false;

        if(this.isSpineActivationStarted) {
            if(onReady) {
                if(this.isSpineActivationCompleted) onReady();
                else this.activeReadyCallbacks.push(onReady);
            }

            return true;
        }

        const sourceSpine = this.discoballSpine;
        const uiTile = this.node.getComponent(UITile);
        const overlayLayer = uiTile?.getAnimationsLayout();

        if(!sourceSpine?.skeletonData || !sourceSpine.node.isValid || !overlayLayer?.isValid) {
            console.warn('[DISCO ACTIVE] Spine or overlay missing');
            return false;
        }

        const sourceNode = sourceSpine.node;
        const worldPosition = sourceNode.worldPosition.clone();
        const worldRotation = sourceNode.worldRotation.clone();
        const worldScale = sourceNode.worldScale.clone();

        const visualNode = instantiate(sourceNode);
        visualNode.name = 'DiscoballActiveFx';

        const skeleton = visualNode.getComponent(sp.Skeleton);

        if(!skeleton) {
            visualNode.destroy();
            return false;
        }

        const holdNode = instantiate(sourceNode);
        holdNode.name = 'DiscoballHoldFx';

        const holdSkeleton = holdNode.getComponent(sp.Skeleton);

        if(!holdSkeleton) {
            visualNode.destroy();
            holdNode.destroy();
            return false;
        }

        try {
            const skinName = this.getLineSkinName();

            overlayLayer.addChild(visualNode);

            visualNode.setWorldPosition(worldPosition);
            visualNode.setWorldRotation(worldRotation);
            visualNode.setWorldScale(worldScale);
            visualNode.setSiblingIndex(overlayLayer.children.length - 1);

            visualNode.active = true;
            skeleton.enabled = true;

            skeleton.setSkin(skinName);
            skeleton.setSlotsToSetupPose();

            overlayLayer.addChild(holdNode);

            holdNode.setWorldPosition(worldPosition);
            holdNode.setWorldRotation(worldRotation);
            holdNode.setWorldScale(worldScale);
            holdNode.setSiblingIndex(overlayLayer.children.length - 1);

            holdNode.active = true;
            holdSkeleton.enabled = true;

            holdSkeleton.setSkin(skinName);
            holdSkeleton.setSlotsToSetupPose();
            holdSkeleton.clearTracks();
            holdSkeleton.setToSetupPose();

            const hasEmptyHold = !!holdSkeleton.findAnimation('empty_hold');

            if(hasEmptyHold) {
                holdSkeleton.setAnimation(0, 'empty_hold', true);
                holdSkeleton.timeScale = 1;
            }
            else if(holdSkeleton.findAnimation('idle')) {
                holdSkeleton.setAnimation(0, 'idle', true);
                holdSkeleton.updateAnimation(0);
                holdSkeleton.timeScale = 0;
            }
            else {
                throw new Error('No empty_hold or idle for discoball hold');
            }

            holdNode.active = false;

            if(!skeleton.findAnimation('activate')) {
                throw new Error('Discoball activate animation missing');
            }

            skeleton.clearTracks();
            skeleton.setToSetupPose();
            skeleton.timeScale = 1;

            const activeTrack = skeleton.setAnimation(0, 'activate', false);

            if(!activeTrack) {
                throw new Error('Cannot start discoball activate');
            }

            this.isSpineActivationStarted = true;
            this.isSpineActivationCompleted = false;

            this.activeFxNode = visualNode;
            this.activeHoldNode = holdNode;

            if(onReady) {
                this.activeReadyCallbacks.push(onReady);
            }

            sourceNode.active = false;

            if(this.icon) {
                this.icon.enabled = false;
            }

            uiTile?.setSpineDestroyOnly(true);

            let enteringHold = false;
            const enterEmptyBallHold = (trigger: 'event' | 'progress' | 'complete') => {
                if (!visualNode.isValid || !skeleton.isValid ||
                    this.isSpineActivationCompleted || enteringHold) return;
                enteringHold = true;
                const frozenTrackTime = activeTrack.trackTime;
                skeleton.timeScale = 0;

                skeleton.clearTracks();
                visualNode.active = true;
                skeleton.enabled = true;
                if (holdNode.isValid) holdNode.active = false;

                const innerSlots = ['3', '2', '2_screen'].map(name => {
                    const slot = skeleton.findSlot(name);
                    return { slot, alpha: slot?.color.a ?? 0 };
                });
                const finishHold = () => {
                    if (
                        !isValid(this.node, true) ||
                        !visualNode.isValid ||
                        !skeleton.isValid
                    ) {
                        return;
                    }

                    for (const { slot } of innerSlots) {
                        if (slot) {
                            slot.color.a = 0;
                            slot.setAttachment(null);
                        }
                    }

                    if (holdNode.isValid && holdSkeleton.isValid) {
                        holdNode.active = true;
                        holdSkeleton.enabled = true;

                        holdSkeleton.clearTracks();
                        holdSkeleton.setSkin(skinName);
                        holdSkeleton.setToSetupPose();
                        holdSkeleton.timeScale = 0;

                        const shellSlots: [string, string][] = [
                            ['1', '1'],
                            ['1_screen', '1'],
                            ['4', '4'],
                            ['5', '5']
                        ];

                        for (const [slotName, attachmentName] of shellSlots) {
                            const slot = holdSkeleton.findSlot(slotName);

                            if (slot) {
                                holdSkeleton.setAttachment(
                                    slotName,
                                    attachmentName
                                );

                                slot.color.a = 1;
                            }
                        }

                        const innerSlotNames = [
                            '2',
                            '2_screen',
                            '3'
                        ];

                        for (const slotName of innerSlotNames) {
                            const slot = holdSkeleton.findSlot(slotName);

                            if (slot) {
                                slot.color.a = 0;
                                slot.setAttachment(null);
                            }
                        }

                        visualNode.active = false;
                    }

                    this.isSpineActivationCompleted = true;

                    console.log('[DISCO EMPTY BALL HOLD READY]', {
                        trigger,
                        skin: skinName,
                        row: this.row,
                        col: this.col,
                        trackTime: frozenTrackTime,
                        holdActive: holdNode.activeInHierarchy
                    });

                    const callbacks = this.activeReadyCallbacks.splice(0);

                    for (const callback of callbacks) {
                        try {
                            callback();
                        } catch (error) {
                            console.error(
                                '[DISCO ACTIVE] Ready callback failed:',
                                error
                            );
                        }
                    }
                };
                const fade = { progress: 0 };
                tween(fade)
                    .to(0.08, { progress: 1 }, {
                        onUpdate: () => {
                            if (!visualNode.isValid || !skeleton.isValid) return;
                            for (const { slot, alpha } of innerSlots) {
                                if (slot) slot.color.a = alpha * (1 - fade.progress);
                            }
                        }
                    })
                    .call(finishHold)
                    .start();
            };

            const emptyBallTime = 0.4;

            this.scheduleOnce(() => {
                if(!this.node.isValid || !visualNode.isValid || this.isSpineActivationCompleted) {
                    return;
                }

                enterEmptyBallHold('progress');

            }, emptyBallTime);

            skeleton.setTrackEventListener(activeTrack, (_entry, event) => {
                if(typeof event === 'number') return;

                if(event?.data?.name === 'empty_ready') {
                    enterEmptyBallHold('event');
                }
            });

            skeleton.setTrackCompleteListener(activeTrack, () => {
                if(this.isSpineActivationCompleted) return;

                console.warn('[DISCO] active completed without empty_ready event');

                enterEmptyBallHold('complete');
            });

            console.log('[DISCO ACTIVE START]', {
                skin: skinName,
                duration: activeTrack.animation?.duration,
                position: worldPosition.toString()
            });

            return true;

        } catch(error) {
            console.error('[DISCO ACTIVE] Setup failed:', error);

            if(visualNode.isValid) visualNode.destroy();
            if(holdNode.isValid) holdNode.destroy();

            if(sourceNode.isValid) sourceNode.active = true;
            if(this.icon) this.icon.enabled = true;

            this.activeReadyCallbacks = [];
            this.activeFxNode = null;
            this.activeHoldNode = null;

            this.isSpineActivationStarted = false;
            this.isSpineActivationCompleted = false;

            return false;
        }
    }

    public onDestroy(): void {
        if (this.comboPartnerFxNode?.isValid) {
            this.comboPartnerFxNode.destroy();
        }
        this.comboPartnerFxNode = null;
        if (this.activeFxNode?.isValid) {
            this.activeFxNode.destroy();
        }

        if (this.activeHoldNode?.isValid) {
            this.activeHoldNode.destroy();
        }

        this.activeFxNode = null;
        this.activeHoldNode = null;
        this.activeReadyCallbacks.length = 0;

        super.onDestroy();
    }
}
