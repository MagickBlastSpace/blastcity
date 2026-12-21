import { UILevelExitPopup } from '../level/UILevelExitPopup';
import { _decorator, Node, Button, UITransform, view } from 'cc';
import { UIPopupFrameBase } from '../UIPopupFrameBase';
import { AudioController } from '../../utils/AudioController';
import { UILevelResultFrame } from '../level/UILevelResultFrame';
const { ccclass, property } = _decorator;

@ccclass('UISettingsGameplayFrame')
export class UISettingsGameplayFrame extends UIPopupFrameBase {

    @property(Button)
    closeBtn: Button = null;
    @property(Button)
    closeBtn_Duplicate: Button = null;

    @property(Button)
    musicBtn: Button = null;
    @property(Button)
    sfxBtn: Button = null;
    @property(Button)
    exitBtn: Button = null;

    @property(Node)
    musicOff: Node = null;
    @property(Node)
    sfxOff: Node = null;

    @property(UILevelResultFrame)
    levelResult: UILevelResultFrame = null;


    @property(Node)
    sealPortrait: Node = null;
    @property(Node)
    sealLandscape: Node = null;

    private sealElapsed = 0;

    private layoutSealMenu(): void {
        const portrait = this.sealPortrait;
        const landscape = this.sealLandscape;
        if (!portrait?.isValid || !landscape?.isValid) return;
        const visible = view.getVisibleSize();
        const vertical = portrait.activeInHierarchy !== landscape.activeInHierarchy
            ? portrait.activeInHierarchy : visible.height >= visible.width;
        const anchor = vertical ? portrait : landscape;
        const t = anchor.getComponent(UITransform);
        const parent = this.closeBtn.node.parent;
        if (!t || !parent) return;
        const d = Math.min(t.width * Math.abs(anchor.worldScale.x), t.height * Math.abs(anchor.worldScale.y));
        const sx = Math.abs(parent.worldScale.x);
        const sy = Math.abs(parent.worldScale.y);
        if (!d || sx < 0.001 || sy < 0.001) return;
        const origin = anchor.worldPosition;
        const buttons = [this.closeBtn, this.musicBtn, this.sfxBtn, this.exitBtn];
        const unit = Math.min(d, (vertical ? visible.height : visible.width) / 4.8);
        for (let i = 0; i < buttons.length; i++) {
            const n = buttons[i].node;
            const progress = i === 0 ? 1 : Math.max(0, Math.min(1, (this.sealElapsed - 0.025 * (i - 1)) / 0.15));
            const pop = 1 - Math.pow(1 - progress, 3);
            const factor = unit * Math.max(0.001, pop) / 240;
            n.setScale(factor / sx, factor / sy, 1);
            const offset = unit * 1.12 * i;
            n.setWorldPosition(origin.x - (vertical ? 0 : offset), origin.y + (vertical ? offset : 0), n.worldPosition.z);
        }
    }

    lateUpdate(dt: number): void {
        this.sealElapsed = Math.min(0.2, this.sealElapsed + dt);
        this.layoutSealMenu();
    }

    start() {
        this.closeBtn.node.on(Button.EventType.CLICK, this.onCloseBtnClick, this);
        this.closeBtn_Duplicate.node.on(Button.EventType.CLICK, this.onCloseBtnClick, this);

        this.musicBtn.node.on(Button.EventType.CLICK, this.onMusicBtnClick, this);
        this.sfxBtn.node.on(Button.EventType.CLICK, this.onSfxBtnClick, this);
        this.exitBtn.node.on(Button.EventType.CLICK, this.onExitBtnClick, this);
    }


    onCloseBtnClick() {
        this.exitRequest++;
        this.hide();
    }

    onMusicBtnClick() {
        AudioController.instance.switchMusic();

        this.refresh();
    }

    onSfxBtnClick() {
        AudioController.instance.switchSfx();

        this.refresh();
    }

    private exitRequest = 0;

    onExitBtnClick() {
        const request = ++this.exitRequest;
        UILevelExitPopup.open(this.node, () => this.hideClean(),
            () => this.levelResult.exitLevel(), () => request === this.exitRequest);
    }

    show() {
        this.exitRequest++;
        this.sealElapsed = 0;
        super.show();
        this.layoutSealMenu();

        this.refresh();
    }


    refresh() {
        this.musicOff.active = !AudioController.instance.isMusicEnabled();
        this.sfxOff.active = !AudioController.instance.isSfxEnabled();
        this.musicBtn.node.getChildByName('Icon')!.active = !this.musicOff.active;
        this.sfxBtn.node.getChildByName('Icon')!.active = !this.sfxOff.active;
    }
}


