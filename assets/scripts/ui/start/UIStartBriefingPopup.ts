import { fitGamePopupCard } from '../GamePopupCardLayout';
declare const gamepush: any;

import { _decorator, Button, Label, Node, Sprite, SpriteFrame, ProgressBar, Color, view } from 'cc';
import { GameData, GoalData } from '../../data/GameData';
import { SaveData } from '../../data/SaveData';
import { UserData } from '../../data/UserData';
import { Localization } from '../../utils/Localization';
import { UIFrameBase } from '../UIFrameBase';
import { UIPopupFrameBase } from '../UIPopupFrameBase';
import { UIEventMinified } from '../events/UIEventMinified';
import { UIBriefingGoalItem } from './UIBriefingGoalItem';
import { UIStartBonusItem } from './UIStartBonusItem';
import { UIStartSuperDiscoballItem } from './UIStartSuperDiscoballItem';
const { ccclass, property } = _decorator;

@ccclass('UIStartBriefingPopup')
export class UIStartBriefingPopup extends UIPopupFrameBase {

    @property(Label)
    levelLabel: Label = null;
    @property(Label)
    difficultyLabel: Label = null;
    @property(Label)
    levelReqLabel: Label = null;

    @property(Sprite)
    frame: Sprite = null;
    @property(SpriteFrame)
    common: SpriteFrame = null;
    @property(SpriteFrame)
    hard: SpriteFrame = null;
    @property(SpriteFrame)
    superHard: SpriteFrame = null;

    @property(Button)
    playBtn: Button = null;
    @property(Button)
    closeBtn: Button = null;
    @property(Button)
    butlersGiftInfoBtn: Button = null;
    @property(Button)
    playRewardedBtn: Button = null;

    @property(Node)
    bgNode: Node = null;
    @property(Node)
    goalsFailNode: Node = null;
    @property(Node)
    x2: Node = null;

    @property(UIFrameBase)
    butlersGiftInfoPopup: UIFrameBase = null;
    @property(UIFrameBase)
    refillEnergyPopup: UIFrameBase = null;

    @property([UIEventMinified])
    minifiedEvents: UIEventMinified[] = [];

    @property([UIStartBonusItem])
    startBonuses: UIStartBonusItem[] = [];

    @property([UIBriefingGoalItem])
    goalItems: UIBriefingGoalItem[] = [];

    @property(Localization)
    l10n: Localization;

    @property(UIStartSuperDiscoballItem)
    superdisco: UIStartSuperDiscoballItem;

    private isFail: boolean = false;

    private refreshLevelNumber() {
        const devLevelNumber = GameData.instance.getDevSelectedLevelNumber();

        if (devLevelNumber !== null) {
            this.levelLabel.string =
                this.l10n.getLabelByKey("StartFrame.Level") +
                " " +
                devLevelNumber;

            return;
        }

        const isKingLeague =
            UserData.instance.getProgress() >= GameData.instance.getMaxProgress();

        if (isKingLeague) {
            this.levelLabel.string =
                this.l10n.getLabelByKey("StartFrame.Stage") +
                " " +
                (UserData.instance.getKingLeagueProgress() + 1);

            return;
        }

        this.levelLabel.string =
            this.l10n.getLabelByKey("StartFrame.Level") +
            " " +
            (UserData.instance.getProgress() + 1);
    }

    private refreshLevelInfo() {
        const levelData = GameData.instance.getCurrentLevel();

        this.refreshLevelNumber();

        if(levelData.difficulty === "hard") {
            this.frame.spriteFrame = this.hard;

            this.difficultyLabel.string =
                this.l10n.getLabelByKey("StartFrame.Difficulty_Hard") +
                " " +
                this.l10n.getLabelByKey("StartFrame.Difficulty");
        }
        else if(levelData.difficulty === "superhard") {
            this.frame.spriteFrame = this.superHard;

            this.difficultyLabel.string =
                this.l10n.getLabelByKey("StartFrame.Difficulty_Superhard") +
                " " +
                this.l10n.getLabelByKey("StartFrame.Difficulty");
        }
        else {
            this.frame.spriteFrame = this.common;

            this.difficultyLabel.string =
                this.l10n.getLabelByKey("StartFrame.Difficulty_Common") +
                " " +
                this.l10n.getLabelByKey("StartFrame.Difficulty");
        }
    }

    start() {
        SaveData.instance.node.on("user_data", () => this.refresh());
        SaveData.instance.node.on("level_progress_loaded", () => this.hide());
        UserData.instance.node.on('dev_mode_changed', () => this.refreshLevelInfo());

        this.butlersGiftInfoPopup.node.on("play", () => this.onPlayBtnClick());

        this.playBtn.node.on(Button.EventType.CLICK, this.onPlayBtnClick, this);
        this.playRewardedBtn.node.on(Button.EventType.CLICK, this.onPlayRewardedBtnClick, this);
        this.closeBtn.node.on(Button.EventType.CLICK, this.onCloseBtnClick, this);
        this.butlersGiftInfoBtn.node.on(Button.EventType.CLICK, this.showButlerGiftInfo, this);

        this.refresh();
    }

    refresh() {

        this.refreshLevelInfo();

        for(let i = 0; i < this.minifiedEvents.length; i++) {
            this.minifiedEvents[i].updateData();
        }

        for(let i = 0; i < this.startBonuses.length; i++) {
            this.startBonuses[i].checkAutopick();
        }

        this.levelReqLabel.string =
            this.l10n.getLabelByKey("events.levelreq") + " 28";

        this.x2.active = false;

        this.superdisco.node.active =
            UserData.instance.isSuperdiscoballAvailable();

        this.superdisco.refresh();
        this.syncBriefingAction();
        this.fitBriefing();
    }

    private fitBriefing() {
        const fit = this.contentNode.parent;
        if (!fit || fit.name !== 'BriefingFit') return;
        const { width, height } = view.getVisibleSize();
        const sx = Math.abs(this.node.worldScale.x);
        const sy = Math.abs(this.node.worldScale.y);
        if (!sx || !sy || width <= 0 || height <= 0) return;
        const layout = fitGamePopupCard(this.contentNode, width, height, {
            bottom: this.contentNode.getChildByName('Event'), briefing: true,
        });
        fit.setScale(layout.scale / sx, layout.scale / sy, 1);
        fit.setPosition(0, layout.centerY * layout.scale / sy, 0);
    }

    private lastStars = -1;
    lateUpdate() {
        const bar = this.contentNode.getChildByPath('Event/Afina/ProgressBar')?.getComponent(ProgressBar);
        if (bar) {
            const stars = Math.round(bar.progress * 3);
            if (stars !== this.lastStars) {
                this.lastStars = stars;
                for (let k = 1; k <= 3; k++) {
                    bar.node.getChildByName('On' + k).active = k <= stars;
                    bar.node.getChildByName('Off' + k).active = k > stars;
                }
            }
        }
        this.fitBriefing();
    }


    private fitGoalIcons() {
        const row = this.goalsFailNode.getChildByName('Layout');
        if (!row) return;
        const count = this.goalItems.filter(item => item.node.active).length;
        const width = Math.max(1, count * 130 + (count - 1) * 32 + 60);
        const scale = Math.min(1.17, 735 / width);
        row.setScale(scale, scale, 1);
    }

    private syncBriefingAction() {
        const label = this.playBtn.node.getChildByName('Label')?.getComponent(Label);
        if (label) {
            label.fontSize = this.isFail ? 62 : 83;
            label.lineHeight = this.isFail ? 68 : 90;
            label.string = this.l10n.getLabelByKey(this.isFail ? 'combat.briefRetry' : 'StartFrame.Play');
        }
        const title = this.goalsFailNode.getChildByName('Label');
        if (title) title.active = this.isFail;
        const gift = this.contentNode.getChildByPath('Event/Afina/Label')?.getComponent(Label);
        if (gift) gift.string = this.l10n.getLabelByKey('combat.magicGift');
        this.goalItems.forEach((item, index) => {
            const count = item.node.getChildByName('StartCount');
            if (count) count.active = false;
            if (this.isFail) return;
            const goal = GameData.instance.getCurrentLevel().goals[index];
            if (!goal || goal.id === 'common') { item.node.active = false; return; }
            item.refresh(goal);
            item.isFailed.active = item.isComplete.active = false;
            const node = count || new Node('StartCount');
            if (!count) {
                node.layer = item.node.layer;
                item.node.addChild(node);
                node.setPosition(54, -65, 0);
            }
            node.active = true;
            const value = node.getComponent(Label) || node.addComponent(Label);
            value.font = this.levelLabel.font;
            value.fontSize = 55;
            value.lineHeight = 63;
            value.enableOutline = true;
            value.outlineWidth = 5;
            value.outlineColor = new Color(51, 30, 82, 255);
            value.string = String(goal.count);
        });
        this.fitGoalIcons();
    }

    show() {
        this.isFail = false;

        this.bgNode.active = false;
        this.goalsFailNode.active = true;

        super.show();

        this.refresh();
    }


    init_Fail(goals: GoalData[]) {
        this.refreshLevelInfo();

        this.isFail = true;
        this.syncBriefingAction();

        this.bgNode.active = false;
        this.goalsFailNode.active = true;

        for(let i = 0; i < goals.length || i < this.goalItems.length; i++) {
            if(i < goals.length) {
                this.goalItems[i].refresh(goals[i]);
            }
            else {
                const goalData = new GoalData();
                goalData.id = "common";

                this.goalItems[i].refresh(goalData);
            }
        }
        this.fitGoalIcons();
    }


    onPlayBtnClick() {
        if(!UserData.instance.isEndlessLivesActive()) {
            if (gamepush.player.get('energy') <= 0) {
                this.refillEnergyPopup.show();
                return;
            }
        }

        this.hide();

        this.node.emit("play");

        console.log("Briefing play event");
    }

    onPlayRewardedBtnClick() {
        /*if(!UserData.instance.isEndlessLivesActive()) {
            if (gamepush.player.get('energy') <= 0) {
                this.refillEnergyPopup.show();
                return;
            }
        }*/

        this.hide();

        this.node.emit("play_rewarded");
    }

    onCloseBtnClick() {
        if(this.isFail) {
            this.node.emit("fail");
        }

        this.hide();
    }

    showButlerGiftInfo() {
        this.butlersGiftInfoPopup.show();
    }
}


