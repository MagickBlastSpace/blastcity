import { fitGamePopupCard } from '../GamePopupCardLayout';
declare const gamepush: any;

import { _decorator, Button, Component, Label, Node, Sprite, view } from 'cc';
import { MovesShopStageData } from '../../data/GameData';
import { UserData } from '../../data/UserData';
import { MovesShop } from '../../game/boosters/MovesShop';
import { Localization } from '../../utils/Localization';
import { UIMiniShopPopup } from '../shop/UIMiniShopPopup';
const { ccclass, property } = _decorator;

@ccclass('UILevelMovesShop')
export class UILevelMovesShop extends Component {

    @property(MovesShop)
    movesShop: MovesShop = null;

    @property(Button)
    buyBtn: Button = null;
    @property(Button)
    showAdBtn: Button = null;
    @property(Button)
    closeBtn: Button = null;

    @property(Button)
    activateBpBtn: Button = null;

    @property(Node)
    bp_mini: Node = null;

    @property(Label)
    stageDataLabel: Label = null;
    @property(Label)
    additinalStageDataLabel: Label = null;
    @property(Label)
    buyBtnLabel: Label = null;
    @property(Label)
    goldLabel: Label = null;

    @property(Sprite)
    picture_1: Sprite = null;
    @property(Sprite)
    picture_2: Sprite = null;

    @property(UIMiniShopPopup)
    miniShop: UIMiniShopPopup;

    private data: MovesShopStageData = null;

    private state: number = 0;


    start() {
        this.buyBtn.node.on(Button.EventType.CLICK, this.onBuyBtnClick, this);
        this.showAdBtn.node.on(Button.EventType.CLICK, this.onShowAdBtnClick, this);
        this.closeBtn.node.on(Button.EventType.CLICK, this.onCloseBtnClick, this);

        this.activateBpBtn.node.on(Button.EventType.CLICK, this.onActivateBpBtnClick, this);

        this.lateUpdate();
    }

    refresh() {
        const loc = Localization.instance;
        this.node.getChildByName('Header')!.getChildByName('Label')!.getComponent(Label)!.string = loc.getLabelByKey('combat.outTitle');
        this.buyBtn.node.getChildByName('ContinueTitle')!.getComponent(Label)!.string = loc.getLabelByKey('combat.resumeGame');
        const count = this.node.getChildByName('PanelCommon')!.getChildByName('Count')!.getComponent(Label)!;
        count.string = this.movesShop.isMovesShopAvailable() ? '+' + this.movesShop.getTotalMovesCount() : '';
        this.showAdBtn.node.active = false;
        this.goldLabel.string = UserData.instance.getResource("gold");

        this.bp_mini.active = !UserData.instance.getIsPremium();

        if(this.movesShop.isMovesShopAvailable()) {
            this.data = this.movesShop.getStageData();

            const totalMoves = this.movesShop.getTotalMovesCount();

            this.stageDataLabel.string = Localization.instance.getLabelByKey("combat.failbuy") + " " + totalMoves + " " + Localization.instance.getLabelByKey("combat.failmoves");

            this.additinalStageDataLabel.string = "";
            if(this.isAdditionalDataAvailable(this.data)) {
                this.additinalStageDataLabel.string = "+";

                if(this.data.rockets > 0) {
                    this.additinalStageDataLabel.string += Localization.instance.getLabelByKey("combat.rocket") + " x" + this.data.rockets;
                }
                if(this.data.bombs > 0) {
                    this.additinalStageDataLabel.string += Localization.instance.getLabelByKey("combat.bomb") + " x" + this.data.bombs;
                }
                if(this.data.discoballs > 0) {
                    this.additinalStageDataLabel.string += Localization.instance.getLabelByKey("combat.dball") + " x" + this.data.discoballs;
                }
            }

            this.buyBtnLabel.string = this.data.price;

            this.buyBtn.node.active = this.data.price > 0;
            this.showAdBtn.node.active = this.data.price === 0;
        }
        else {
            this.additinalStageDataLabel.string = "";
            this.stageDataLabel.string = Localization.instance.getLabelByKey("combat.extramovesend");

            this.buyBtn.node.active = false;
        }
    }

    isAdditionalDataAvailable(data: MovesShopStageData): boolean {
        return data.rockets !== 0 || data.bombs !== 0 || data.discoballs !== 0;
    }

    onBuyBtnClick() {
        let isSuccess = this.movesShop.buyStage();

        if(isSuccess) {
            this.node.emit("buy");
        }
        else {
            this.miniShop.show();
        }
    }

    async onShowAdBtnClick() {
        const success = await gamepush.ads.showRewardedVideo();
        if (success) {
            this.onBuyBtnClick();
        }
    }

    onCloseBtnClick() {
        if (this.state === 0) {
            this.state = 1;
            this.node.emit("show_panel_lose_progress");


        }
        else {
            this.node.emit("close");
        }
    }

    async onActivateBpBtnClick() {
        let isPurchased = await UserData.instance.buyPremium();

        if(isPurchased) {
            this.movesShop.bpActivateExtraMoves();

            this.node.emit("buy");
        }

        this.refresh();
    }

    setBasicState() {
        this.state = 0;
    }

    lateUpdate() {
        const { width, height } = view.getVisibleSize();
        if (width <= 0 || height <= 0) return;

        const frame = this.node.parent?.parent;
        const parentScaleX = Math.abs(frame?.worldScale.x ?? 1);
        const parentScaleY = Math.abs(frame?.worldScale.y ?? 1);

        if (parentScaleX <= 0 || parentScaleY <= 0) return;

        const fit = fitGamePopupCard(this.node, width, height, {
            top: this.node.getChildByName('Gold'),
            bottom: this.bp_mini,
        });

        this.node.setScale(
            fit.scale / parentScaleX,
            fit.scale / parentScaleY,
            1
        );

        this.node.setPosition(0, fit.centerY * fit.scale / parentScaleY, 0);
    }
}
