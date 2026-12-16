import { _decorator, sp } from 'cc';
import { UITile } from '../../../ui/UITile';
import { SpecTileBase } from '../SpecTileBase';

const { ccclass, property } = _decorator;

@ccclass('Hive')
export class Hive extends SpecTileBase {

    private getHiveSpine(): sp.Skeleton | null {
        return this.node.getComponent(UITile)?.spine ?? null;
    }

    private showStaticHive(): void {
        if(this.strength <= 0) return;

        const skeleton = this.getHiveSpine();
        if(!skeleton?.skeletonData) return;

        skeleton.node.active = true;
        skeleton.enabled = true;
        skeleton.timeScale = 1;
        skeleton.clearTracks();
        skeleton.setToSetupPose();
    }

    private playHiveTouch(): void {
        if(this.strength <= 0) return;

        const skeleton = this.getHiveSpine();
        if(!skeleton?.skeletonData || !skeleton.node.activeInHierarchy) return;

        const current = skeleton.getCurrent(0);
        if(current?.animation?.name === 'touch' && !current.isComplete()) return;
        if(current?.animation?.name === 'destroy') return;

        if(!skeleton.findAnimation('touch')) {
            console.warn('[HIVE] Touch animation not found: touch');
            return;
        }

        skeleton.timeScale = 1;
        skeleton.clearTracks();
        skeleton.setToSetupPose();

        const entry = skeleton.setAnimation(0, 'touch', false);
        if(entry) entry.timeScale = 1;
        // The last frame has the intact hive and no visible bees.
        // Leave it in place until the next tap or bonus hit.
    }

    init(row: number, col: number, tileType: string) {
        super.init(row, col, tileType);

        this.isShifts = true;
        this.strength = 1;

        this.node.off('touch_feedback', this.playHiveTouch, this);
        this.node.on('touch_feedback', this.playHiveTouch, this);

        const uiTile = this.node.getComponent(UITile);
        if(uiTile) {
            uiTile.keepSpineVisible = true;
            uiTile.useSpineDestroyOnly = true;
            uiTile.spineDestroyOnlyMinDuration = 1.35;
        }

        this.showStaticHive();
    }

    start() {
        this.showStaticHive();
    }

    getDamage(damageType: string) {
        if(damageType !== 'bonus' || this.strength <= 0) return;

        this.strength--;

        const skeleton = this.getHiveSpine();
        const destroyAnimation = skeleton?.findAnimation('destroy');

        if(!skeleton?.skeletonData || !destroyAnimation) {
            console.warn('[HIVE] Destroy animation not found');
            return;
        }

        skeleton.node.active = true;
        skeleton.enabled = true;
        skeleton.timeScale = 1;
        skeleton.clearTracks();
        skeleton.setToSetupPose();

        const entry = skeleton.setAnimation(0, 'destroy', false);
        if(!entry) return;
        entry.timeScale = 1;

        const uiTile = this.node.getComponent(UITile);
        if(uiTile) {
            // Preserve the new 3-second timeline, even after the cell is freed.
            const duration = destroyAnimation.duration;
            uiTile.spineDestroyOnlyMinDuration = Number.isFinite(duration)
                ? Math.max(1.35, duration + 0.05)
                : 3.05;
        }

        // The intact hive slot disappears at 0.6667 seconds in this export.
        // Give Spine one more frame before the field begins to fall.
        this.node.emit('fall_support_wait', 0.70);
    }

    isReadyToDestroy(): boolean {
        return this.strength <= 0;
    }

    startDestroyConsequences() {
        this.node.emit('goal', 'hive');
    }

    protected onDestroyHive(): void {
        this.node.off('touch_feedback', this.playHiveTouch, this);
    }
}
