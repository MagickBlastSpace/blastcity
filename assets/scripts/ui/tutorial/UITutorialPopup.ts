import { _decorator, Button, Label, Node, UITransform } from 'cc';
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

    start() {
        this.configureDescription();

        this.level.on("tutorial", (tutorialString) => this.init(tutorialString));

        this.btnContinue.node.on(Button.EventType.CLICK, this.onBtnContinueClick, this);

        this.hideClean();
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
            this.hideClean();
            this.shadow.active = false;
            return;
        }

        console.log("Getting Tutorial Label: " + tutorialString);

        this.description.string = this.l10n.getLabelByKey(tutorialString);

        this.show();
    }

    onBtnContinueClick() {
        this.hide();
    }

    show() {
        super.show();

        this.shadow.active = true;
    }

    hide() {
        super.hide();

        this.shadow.active = false;

        this.field.resetTutorial();
    }
}
