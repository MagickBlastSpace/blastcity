import { _decorator, Button, EventTouch, input, Input, Label, Node, Tween, UITransform } from 'cc';
import { Field } from '../../game/Field';
import { Localization } from '../../utils/Localization';
import { UIPopupFrameBase } from '../UIPopupFrameBase';

const { ccclass, property } = _decorator;

@ccclass('UITutorialPopup')
export class UITutorialPopup extends UIPopupFrameBase {

    @property(Label)
    description: Label = null;

    @property(Node)
    isActive: Node = null;

    @property(Node)
    shadow: Node = null;

    @property(Node)
    level: Node = null;

    @property(Field)
    field: Field;

    @property(Button)
    btnContinue: Button = null;

    @property(Localization)
    l10n: Localization;

    private tutorialVisible = false;

    start() {
        this.configureDescription();

        this.level.on('tutorial', this.init, this);
        this.level.on('tutorial_dismiss', this.hide, this);

        // The invisible full-screen Button used to consume the first tap.
        // Leave the actual board/status nodes to receive their normal input.
        if (this.btnContinue?.node) this.btnContinue.node.active = false;
        this.contentNode?.on(Node.EventType.TOUCH_START, this.onBtnContinueClick, this);
        input.on(Input.EventType.TOUCH_START, this.onAnyTouch, this);

        if (this.shadow) this.shadow.active = false;
        this.hideClean();
    }

    onDestroy(): void {
        this.level?.off('tutorial', this.init, this);
        this.level?.off('tutorial_dismiss', this.hide, this);
        this.contentNode?.off(Node.EventType.TOUCH_START, this.onBtnContinueClick, this);
        input.off(Input.EventType.TOUCH_START, this.onAnyTouch, this);
        this.unschedule(this.dismissAfterInput);
    }

    private onAnyTouch(): void {
        if (!this.tutorialVisible) return;
        // Outside taps still dismiss the old informational popup. Defer
        // this observer so the native board touch has already been handled.
        this.unschedule(this.dismissAfterInput);
        this.scheduleOnce(this.dismissAfterInput, 0);
    }

    private dismissAfterInput(): void {
        if (this.tutorialVisible) this.hide();
    }

    private configureDescription(): void {
        const label = this.description;

        if(!label) return;

        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.SHRINK;
        label.enableWrapText = true;

        label.fontSize = 66;
        label.lineHeight = 76;

        label.node.setPosition(0, 0, 0);

        const transform = label.node.getComponent(UITransform);

        if(transform) {
            transform.setAnchorPoint(0.5, 0.5);
            transform.setContentSize(1040, 260);
        }
    }

    init(tutorialString: string) {
        if(tutorialString === "") {
            this.tutorialVisible = false;
            this.unschedule(this.dismissAfterInput);
            this.hideClean();
            if (this.shadow) this.shadow.active = false;
            return;
        }

        console.log("Getting Tutorial Label: " + tutorialString);

        this.description.string = this.l10n.getLabelByKey(tutorialString);

        this.show();
    }

    onBtnContinueClick(event?: EventTouch) {
        if (event) event.propagationStopped = true;
        this.hide();
    }

    show() {
        this.unschedule(this.dismissAfterInput);
        this.tutorialVisible = true;
        if (this.btnContinue?.node) this.btnContinue.node.active = false;
        if (this.shadow) this.shadow.active = false;
        if (this.contentNode) Tween.stopAllByTarget(this.contentNode);
        super.show();
    }

    hide() {
        if (!this.tutorialVisible) return;
        this.tutorialVisible = false;
        this.unschedule(this.dismissAfterInput);

        if (this.shadow) this.shadow.active = false;
        this.field?.resetTutorial();

        if (this.contentNode) Tween.stopAllByTarget(this.contentNode);
        super.hide();
    }
}
