import { _decorator, Component, isValid, sp, Vec3, UIOpacity, tween, Tween } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('UIDiscoballLine')
export class UIDiscoballLine extends Component {

    @property(sp.Skeleton)
    lineSpine: sp.Skeleton = null;

    @property
    referenceLength: number = 765;

    @property
    referenceLengthColor2: number = 805;

    @property
    lineThicknessScale: number = 0.7;

    private onFinished: ((reached: boolean) => void) | null = null;
    private isFinished: boolean = false;
    private fadeOpacity: UIOpacity | null = null;

    setLinePositions(
        startPos: Vec3,
        endPos: Vec3,
        skinName: string = 'blue',
        animationName: 'light_color_1' | 'light_color_2' = 'light_color_1',
        onFinished?: (reached: boolean) => void,
        fadeAfterImpact?: number
    ): void {
        this.onFinished = onFinished ?? null;
        this.isFinished = false;

        if(!this.lineSpine || !this.lineSpine.skeletonData) {
            console.warn('[DISCO SPINE LINE] SkeletonData missing');
            this.finish(false);
            return;
        }

        const direction = new Vec3();
        Vec3.subtract(direction, endPos, startPos);
        const distance = direction.length();

        if(distance < 0.001) {
            console.warn('[DISCO SPINE LINE] Zero-length line');
            this.finish(false);
            return;
        }

        const angle = Math.atan2(direction.y, direction.x) * 180 / Math.PI;
        this.node.setPosition(startPos);
        this.node.angle = angle;

        const visualNode = this.lineSpine.node;
        visualNode.setPosition(0, 0, 0);
        visualNode.setRotationFromEuler(0, 0, 0);

        const animationReferenceLength = animationName === 'light_color_2' ? this.referenceLengthColor2 : this.referenceLength;

        visualNode.setScale( distance / Math.max(animationReferenceLength, 0.001), this.lineThicknessScale, 1 );

        visualNode.active = true;
        this.lineSpine.enabled = true;

        try {
            this.lineSpine.setSkin(skinName);
            this.lineSpine.setSlotsToSetupPose();

            if(!this.lineSpine.findAnimation(animationName)) {
                throw new Error(`Animation ${animationName} not found`);
            }

            this.lineSpine.clearTracks();
            this.lineSpine.setToSetupPose();
            this.lineSpine.timeScale = 1;

            const track = this.lineSpine.setAnimation(0, animationName, false);
            if(!track) {
                throw new Error('Failed to start Spine line');
            }

            this.lineSpine.setTrackCompleteListener(track, () => this.finish(true));

            // Fade during the last 65ms of the flight, not after the hit.
            // Legacy rays still finish at their original Spine callback.
            if(skinName !== 'white' && fadeAfterImpact !== undefined &&
                Number.isFinite(fadeAfterImpact) && fadeAfterImpact >= 0) {
                const fadeDuration = Math.min(0.065, fadeAfterImpact);
                this.scheduleOnce(() => {
                    if(this.isFinished || !isValid(this.node, true)) return;
                    const opacity = visualNode.getComponent(UIOpacity) ?? visualNode.addComponent(UIOpacity);
                    this.fadeOpacity = opacity;
                    tween(opacity)
                        .to(fadeDuration, {opacity: 0})
                        .start();
                }, Math.max(0, fadeAfterImpact - fadeDuration));
                // Hard cutoff at impact even if tween/Spine completion is lost.
                this.scheduleOnce(() => this.finish(true), fadeAfterImpact);
            }

            console.log('[DISCO SPINE LINE]', {
                skin: skinName,
                animation: animationName,
                distance,
                angle,
                duration: track.animation?.duration
            });
        } catch(error) {
            console.error('[DISCO SPINE LINE] Playback failed:', error);
            this.finish(false);
        }
    }

    /** Close a single line without depending on its animation lifecycle. */
    public closeAtImpact(): void {
        this.finish(true);
    }

    /** Sequence already resolved: remove stale visuals without extra damage. */
    public discard(): void {
        this.onFinished = null;
        this.finish(false);
    }

    private finish(reached: boolean): void {
        if(this.isFinished) return;

        this.isFinished = true;
        if(this.fadeOpacity) Tween.stopAllByTarget(this.fadeOpacity);
        this.fadeOpacity = null;

        const callback = this.onFinished;
        this.onFinished = null;

        // Cocos destroy() is deferred. Disable the render node immediately.
        if(isValid(this.node, true)) this.node.active = false;
        try {
            callback?.(reached);
        } finally {
            if(isValid(this.node, true)) {
                this.node.destroy();
            }
        }
    }

    onDestroy(): void {
        if(this.fadeOpacity) Tween.stopAllByTarget(this.fadeOpacity);
        this.fadeOpacity = null;
        if(this.isFinished) return;
        this.isFinished = true;
        const callback = this.onFinished;
        this.onFinished = null;
        callback?.(false);
    }
}
