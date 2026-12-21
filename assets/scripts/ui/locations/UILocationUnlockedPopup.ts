import {
    _decorator,
    Button,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    view
} from 'cc';

import { Localization } from '../../utils/Localization';
import { UIFrameBase } from '../UIFrameBase';
import { fitGamePopupCard } from '../GamePopupCardLayout';

const { ccclass, property } = _decorator;


@ccclass('UILocationUnlockedPopup')
export class UILocationUnlockedPopup extends UIFrameBase {

    @property(Sprite)
    locationImage: Sprite = null;

    @property(Button)
    continueBtn: Button = null;

    @property(Node)
    cardScaleRoot: Node = null;

    @property(Label)
    titleLabel: Label = null;

    private titleKey: string =
        "locations.unlocked";


    onLoad() {

        this.continueBtn.node.on(
            Button.EventType.CLICK,
            this.onContinueClick,
            this
        );
    }


    init(
        spriteFrame: SpriteFrame,
        titleKey: string = "locations.unlocked"
    ) {
        this.titleKey = titleKey;

        if(this.locationImage) {
            this.locationImage.spriteFrame =
                spriteFrame;
        }
    }

    show() {
        super.show();
        this.updateLayout();

        if(this.titleLabel) {
            this.titleLabel.string =
                Localization.instance
                    .getLabelByKey(
                        this.titleKey
                    );
        }
    }


    private onContinueClick() {
        this.hide();

        this.node.emit('continue');
    }

    onEnable() {
        this.updateLayout();
    }

    lateUpdate() {
        // The global ResolutionManager can still change this popup's root scale.
        // Reapply the same reference card profile after those adjustments.
        this.updateLayout();
    }

    updateWidgetAlignment(_isPortrait: boolean) {
        this.updateLayout();
    }

    private updateLayout() {
        // Older prefab versions leave the serialized property unbound.
        const root = this.cardScaleRoot || this.node.getChildByName('CardScaleRoot');
        const frame = root?.getChildByName('Frame');
        if (!root || !frame) return;

        const { width, height } = view.getVisibleSize();
        if (width <= 0 || height <= 0) return;

        // Leave the full-screen popup / overlay at its normal size and scale
        // only the authored card, not the 100x100 CardScaleRoot transform.
        this.node.setScale(1, 1, 1);
        const sx = Math.abs(this.node.worldScale.x);
        const sy = Math.abs(this.node.worldScale.y);
        if (!sx || !sy) return;

        const fit = fitGamePopupCard(frame, width, height);
        const localX = fit.scale / sx;
        const localY = fit.scale / sy;
        root.setScale(localX, localY, 1);
        root.setPosition(
            -frame.position.x * localX,
            (fit.centerY - frame.position.y) * localY,
            root.position.z
        );
    }
}
