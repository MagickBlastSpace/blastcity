import { fitGamePopupCard } from '../GamePopupCardLayout';
import { _decorator, BlockInputEvents, Button, Color, Graphics, Label, Node, Prefab, resources, instantiate, UITransform, view, Tween, Canvas } from 'cc';
import { UIPopupFrameBase } from '../UIPopupFrameBase';
import { Localization } from '../../utils/Localization';

@_decorator.ccclass('UILevelExitPopup')
export class UILevelExitPopup extends UIPopupFrameBase {
    private finished = false;
    private width = 0;
    private height = 0;

    static open(owner: Node, ready: () => void, confirm: () => void, valid: () => boolean) {
        resources.load('LevelExitPopup', Prefab, (error, prefab) => {
            if (!owner.isValid || !owner.activeInHierarchy || !valid()) return;
            if (error || !prefab) {
                console.error('[LevelExitPopup]', error);
                return;
            }
            const parent = owner.parent!;
            if (parent.getChildByName('LevelExitPopup')) return;
            const root = instantiate(prefab);
            root.active = false;
            parent.addChild(root);
            const popup = root.addComponent(UILevelExitPopup);
            const body = popup.contentNode = root.getChildByName('Content')!;
            const overlay = root.getChildByName('Overlay')!;
            overlay.addComponent(BlockInputEvents);
            overlay.addComponent(Graphics);
            const bind = (name: string, key: string) => {
                body.getChildByName(name)!.getComponent(Label)!.string =
                    Localization.instance.getLabelByKey('combat.' + key);
            };
            bind('Title','leaveTitle');
            bind('Warning','leaveWarning');
            bind('Caption','leaveConfirm');
            const finish = (exit: boolean) => {
                if (popup.finished) return;
                popup.finished = true;
                Tween.stopAllByTarget(body);
                if (exit) {
                    root.active = false;
                    root.destroy();
                    confirm();
                } else popup.hide();
            };
            for (const name of ['Close','Exit']) {
                const button = body.getChildByName(name)!;
                button.addComponent(Button);
                button.on(Button.EventType.CLICK, () => finish(name === 'Exit'));
            }
            ready();
            popup.show();
            popup.lateUpdate();
        });
    }

    onDisable() {
        if (this.contentNode) Tween.stopAllByTarget(this.contentNode);
        if (this.node.isValid) this.node.destroy();
    }

    lateUpdate() {
        const {width, height} = view.getVisibleSize();
        let ancestor: Node | null = this.node.parent;
        while (ancestor && !ancestor.getComponent(Canvas)) ancestor = ancestor.parent;
        const canvas = ancestor?.getComponent(Canvas);
        if (canvas) this.node.setWorldPosition(canvas.node.worldPosition);
        const scale = this.node.parent!.worldScale;
        if (!scale.x || !scale.y || width <= 0 || height <= 0) return;
        const k = fitGamePopupCard(this.contentNode, width, height, {
            frame: this.contentNode.getChildByName('Frame'),
        }).scale;
        this.node.setScale(k / scale.x, k / scale.y, 1);
        if (this.width === width && this.height === height) return;
        this.width = width;
        this.height = height;
        const overlay = this.node.getChildByName('Overlay')!;
        const w = width / k + 4, h = height / k + 4;
        overlay.getComponent(UITransform)!.setContentSize(w,h);
        const g = overlay.getComponent(Graphics)!;
        g.clear();
        g.fillColor = new Color(0,0,0,185);
        g.rect(-w/2,-h/2,w,h);
        g.fill();
    }
}
