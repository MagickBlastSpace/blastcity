import { fitGamePopupCard } from '../GamePopupCardLayout';
declare const gamepush: any;

import {
    _decorator,
    Button,
    Label,
    Node,
    sp,
    Sprite,
    SpriteFrame,
    Color,
    UITransform,
    ProgressBar,
    view
} from 'cc';
import { GameData } from '../../data/GameData';
import { SaveData } from '../../data/SaveData';
import { UserData } from '../../data/UserData';
import { ButlersGift } from '../../game/boosters/ButlersGift';
import { EventBase } from '../../game/events/EventBase';
import { Field } from '../../game/Field';
import { Level } from '../../game/Level';
import { Localization } from '../../utils/Localization';
import { UIMainMenu } from '../main/UIMainMenu';
import { UIStartBriefingPopup } from '../start/UIStartBriefingPopup';
import { UIPopupFrameBase } from '../UIPopupFrameBase';
import { UILevelMovesShop } from './UILevelMovesShop';
const { ccclass, property } = _decorator;

@ccclass('UILevelResultFrame')
export class UILevelResultFrame extends UIPopupFrameBase {
	@property(Label)
	buttonLabel: Label = null;
	@property(Label)
	goldLabel: Label = null;
	@property(Label)
	levelLabel: Label = null;
	@property(Label)
	adLabel: Label = null;
	@property(Label)
	progressLoseLabel: Label = null;
	@property(Label)
	rocketsCount: Label = null;
	@property(Label)
	redTilesCount: Label = null;

	@property(Sprite)
	frame: Sprite = null;
	@property(SpriteFrame)
	common: SpriteFrame = null;
	@property(SpriteFrame)
	hard: SpriteFrame = null;
	@property(SpriteFrame)
	superHard: SpriteFrame = null;

	@property(Sprite)
	picture: Sprite = null;
	@property(SpriteFrame)
	leaguePicture: SpriteFrame = null;
	@property(SpriteFrame)
	commonPicture: SpriteFrame = null;

	@property(Sprite)
	bgStageLose: Sprite = null;
	@property(SpriteFrame)
	bgStageLose_0: SpriteFrame = null;
	@property(SpriteFrame)
	bgStageLose_1: SpriteFrame = null;
	@property(SpriteFrame)
	bgStageLose_2: SpriteFrame = null;
	@property(SpriteFrame)
	bgStageLose_3: SpriteFrame = null;

	@property(Button)
	playBtn: Button = null;
	@property(Button)
	showAdBtn: Button = null;
	@property(Button)
	closeBtn: Button = null;

	@property(Node)
	progressLose: Node = null;
	@property(Node)
	commonMovesShopPanel: Node = null;
	@property(Node)
	winPanel: Node = null;
	@property(Node)
	giftPanel: Node = null;
	@property(Node)
	rocketsCountNode: Node = null;
	@property(Node)
	redTilesCountNode: Node = null;

	@property(UIMainMenu)
	mainFrame: UIMainMenu;

	@property(UIStartBriefingPopup)
	briefing: UIStartBriefingPopup;

	@property(UILevelMovesShop)
	movesShop: UILevelMovesShop;

	@property(ButlersGift)
	butlersGift: ButlersGift;

	@property(Level)
	level: Level = null;
	@property(Field)
	field: Field = null;

	@property(EventBase)
	eventRocketFever: EventBase;
	@property(EventBase)
	eventAphrodite: EventBase;

	@property(sp.Skeleton)
	animationEffect: sp.Skeleton = null;

	private isSuccess: boolean = false;

	private difficulty: string = '';
	private goldEarned: number = 0;
    private isFailTransitionLocked: boolean = false;

    private isFailCounted: boolean = false;
    private attemptEnded = false;

    private endAttemptOnce() {
        if (this.attemptEnded) return;
        this.attemptEnded = true;
        this.level.fail();
    }

    private registerFailOnce(): void {
        if (this.isFailCounted) {
            return;
        }

        this.isFailCounted = true;
        UserData.instance.addLevelFail();

        console.log('[LEVEL FAIL REGISTERED]', {
            failsCount: UserData.instance.getLevelFails()
        });
    }

	start() {
		this.playBtn.node.on(Button.EventType.CLICK, this.onPlayBtnClick, this);
		this.showAdBtn.node.on(Button.EventType.CLICK, this.onShowAdBtnClick, this);
		this.closeBtn.node.on(Button.EventType.CLICK, this.onPlayBtnClick, this);

		this.movesShop.node.on('buy', () => this.hide());
		this.movesShop.node.on('close', () => this.onPlayBtnClick());
		this.movesShop.node.on('show_panel_lose_progress', () =>
			this.showPanelLoseProgress(),
		);

		this.briefing.node.on('fail', () => this.fail());
	}

    public resetFailureForNewAttempt(): void {
        this.attemptEnded = false;
        this.isFailTransitionLocked = false;
        this.isFailCounted = false;
    }

	refresh(isSuccess: boolean, goldEarned: number) {
        this.resetFailureForNewAttempt();

		this.isSuccess = isSuccess;

		const isKingLeague = this.isKingLeagueMode();

		const completedDevLevelNumber =
			GameData.instance.getLastCompletedDevLevelNumber();

		let lvlString: string;

		if (completedDevLevelNumber !== null) {
			lvlString =
				Localization.instance.getLabelByKey("StartFrame.Level") +
				" " +
				completedDevLevelNumber;
		}
		else {
			const currentLevelNumber = isKingLeague
				? UserData.instance.getKingLeagueProgress()
				: UserData.instance.getProgress();

			lvlString = isKingLeague
				? Localization.instance.getLabelByKey("StartFrame.Stage") +
					" " +
					currentLevelNumber
				: Localization.instance.getLabelByKey("StartFrame.Level") +
					" " +
					currentLevelNumber;
		}

		this.levelLabel.string = isSuccess
			? lvlString
			: Localization.instance.getLabelByKey('combat.continue');

		this.buttonLabel.string = isSuccess
			? Localization.instance.getLabelByKey('combat.continue')
			: Localization.instance.getLabelByKey('combat.replay');

		this.goldLabel.string = 'x' + goldEarned;

		this.movesShop.node.active = !isSuccess;

		this.commonMovesShopPanel.active = true;
		this.progressLose.active = false;
		this.movesShop.setBasicState();
		this.winPanel.active = isSuccess;

		this.movesShop.refresh();

		this.goldEarned = goldEarned;

		this.showAdBtn.node.active = false;

		this.giftPanel.active = this.butlersGift.isAvailable();

		if (isSuccess) {
			this.setPicture();
			this.refreshVictoryVisuals();
		}

		try {
			const levelData =
				completedDevLevelNumber !== null
					? GameData.instance.levels[completedDevLevelNumber - 1]
					: GameData.instance.getLastLevel();

			this.difficulty = levelData.difficulty;

			if (levelData.difficulty === 'hard') {
				this.frame.spriteFrame = this.hard;
			}
			else if (levelData.difficulty === 'superhard') {
				this.frame.spriteFrame = this.superHard;
			}
			else {
				this.frame.spriteFrame = this.common;
			}
		}
		catch (error) {
			console.error('Error setting level result:', error);
		}
	}


    private victoryTitleText = '';
    private magicGiftStars = -1;
    private rayAngle = 0;

    private refreshVictoryVisuals(): void {
        const win = this.winPanel.getChildByName('Win');
        // Leave breathing room above the raised Continue button.
        win?.getChildByName('Picture')?.setPosition(0, -30, 0);
        win?.getChildByName('PictureBack')?.setPosition(0, -32, 0);
        win?.getChildByName('PictureBack')?.setScale(0.94, 0.94, 1);
        const title = win?.getChildByName('Label');
        const original = title?.getComponent(Label);
        const bravo = Localization.instance.getLabelByKey('rewards.bravo') || 'Bravo!';
        const text = /[А-Яа-яЁё]/.test(bravo) ? 'ПОБЕДА!' :
            /bravo|congrat|victory/i.test(bravo) ? 'VICTORY!' : bravo.toUpperCase();
        if (title && original && (this.victoryTitleText !== text || title.children.length === 0)) {
            for (const child of [...title.children]) child.destroy();
            title.removeAllChildren();
            original.enabled = false;
            const chars = Array.from(text);
            const fontSize = Math.min(108, 700 / Math.max(1, chars.length * 0.68));
            // Equal optical spacing along a single circular arc, including punctuation.
            const widths: Record<string, number> = {
                'П': .73, 'О': .76, 'Б': .69, 'Е': .63, 'Д': .78, 'А': .72,
                'I': .33, 'J': .43, 'W': .92, 'M': .86, '!': .29, ' ': .32,
            };
            const advances = chars.map(char => fontSize * ((widths[char] ?? .70) + .035));
            const total = advances.reduce((sum, advance) => sum + advance, 0);
            const radius = Math.max(590, total / 0.98);
            const halfAngle = total / (2 * radius);
            let cursor = -total / 2;
            chars.forEach((char, index) => {
                const angle = (cursor + advances[index] / 2) / radius;
                cursor += advances[index];
                const x = radius * Math.sin(angle);
                const y = radius * (Math.cos(angle) - Math.cos(halfAngle));
                const node = new Node('VictoryLetter' + index);
                node.layer = title.layer;
                title.addChild(node);
                node.setPosition(x, y, 0);
                node.setRotationFromEuler(0, 0, -angle * 180 / Math.PI);
                node.addComponent(UITransform).setContentSize(fontSize * 1.3, fontSize * 1.4);
                const label = node.addComponent(Label);
                label.font = original.font;
                label.horizontalAlign = original.horizontalAlign;
                label.verticalAlign = original.verticalAlign;
                label.fontSize = fontSize;
                label.lineHeight = fontSize * 1.15;
                label.isBold = true;
                label.color = new Color(255, 204, 67, 255);
                label.string = char;
            });
            this.victoryTitleText = text;
        }
        this.buttonLabel.string = (Localization.instance.getLabelByKey('combat.continue') || 'Continue').replace(/[?？]+\s*$/, '').toUpperCase();
        const gift = this.giftPanel.getChildByPath('Afina/Label')?.getComponent(Label);
        if (gift) {
            gift.string = (Localization.instance.getLabelByKey('combat.magicGift') || "Athena's Gift").toUpperCase();
        }
        this.magicGiftStars = -1;
        this.syncVictoryGift();
        this.fitVictory();
    }

    private syncVictoryGift(): void {
        if (!this.giftPanel.activeInHierarchy) return;
        const bar = this.giftPanel.getChildByPath('Afina/ProgressBar')?.getComponent(ProgressBar);
        if (!bar) return;
        const stars = Math.max(0, Math.min(3, Math.round(bar.progress * 3)));
        if (stars === this.magicGiftStars) return;
        this.magicGiftStars = stars;
        for (let i = 1; i <= 3; i++) {
            const on = bar.node.getChildByName('On' + i);
            const off = bar.node.getChildByName('Off' + i);
            if (on) on.active = i <= stars;
            if (off) off.active = i > stars;
        }
    }

    private fitVictory(): void {
        if (!this.isSuccess || !this.winPanel.active) return;
        const { width, height } = view.getVisibleSize();
        const sx = Math.abs(this.node.worldScale.x);
        const sy = Math.abs(this.node.worldScale.y);
        if (!sx || !sy || width <= 0 || height <= 0) return;
        const fit = fitGamePopupCard(this.winPanel, width, height, {
            bottom: this.giftPanel, victory: true,
        });
        this.winPanel.setScale(fit.scale / sx, fit.scale / sy, 1);
        this.winPanel.setPosition(0, fit.centerY * fit.scale / sy, 0);
    }

    lateUpdate(dt: number): void {
        if (!this.isSuccess || !this.winPanel.activeInHierarchy) return;
        this.fitVictory();
        this.syncVictoryGift();
        const rays = this.winPanel.getChildByPath('Win/PictureBack');
        if (rays) {
            this.rayAngle = (this.rayAngle + dt * 12) % 360;
            rays.setRotationFromEuler(0, 0, this.rayAngle);
        }
    }

	showPanelLoseProgress() {
        const gift = this.butlersGift.getStreak() > 0;
        const eventLoss = (this.eventRocketFever.isInteractable() && this.level.getRocketsStat() > 0)
            || (this.eventAphrodite.isInteractable() && this.level.getRedTilesStat() > 0);
        this.bgStageLose.node.active = gift;
        this.bgStageLose.node.setPosition(eventLoss ? -128 : 0, -260, 0);
        this.rocketsCountNode.setPosition(gift ? 128 : 0, -246, 0);
        this.redTilesCountNode.setPosition(gift ? 128 : 0, -246, 0);
		this.commonMovesShopPanel.active = false;
		this.rocketsCountNode.active = false;
		this.redTilesCountNode.active = false;

		if (this.butlersGift.getStreak() === 2) {
			this.bgStageLose.spriteFrame = this.bgStageLose_2;
		} else if (this.butlersGift.getStreak() === 3) {
			this.bgStageLose.spriteFrame = this.bgStageLose_3;
		} else if (this.butlersGift.getStreak() === 1) {
			this.bgStageLose.spriteFrame = this.bgStageLose_1;
		} else {
			this.bgStageLose.spriteFrame = this.bgStageLose_0;
		}

		if (
			!this.isSuccess &&
			this.eventRocketFever.isInteractable() &&
			this.level.getRocketsStat() > 0
		) {
			this.progressLose.active = true;
			this.rocketsCountNode.active = true;

			this.progressLoseLabel.string =
				Localization.instance.getLabelByKey(gift ? 'combat.lossrp' : 'combat.onlyrp');

			this.rocketsCount.string = String(this.level.getRocketsStat());
		} else if (
			!this.isSuccess &&
			this.eventAphrodite.isInteractable() &&
			this.level.getRedTilesStat() > 0
		) {
			this.progressLose.active = true;
			this.redTilesCountNode.active = true;

			this.progressLoseLabel.string =
				Localization.instance.getLabelByKey(gift ? 'combat.lossaf' : 'combat.onlyaf');

			this.redTilesCount.string = String(this.level.getRedTilesStat());
		} else if (!this.isSuccess && this.butlersGift.getStreak() > 0) {
			this.progressLose.active = true;

			this.progressLoseLabel.string =
				Localization.instance.getLabelByKey('combat.lossGift');
		} else {
			this.onPlayBtnClick();
		}
	}

    onPlayBtnClick() {
        if (!this.isSuccess && this.attemptEnded) return;
        SaveData.instance.clearLevelProgress();

        if (!this.isSuccess) {
            this.butlersGift.clearStreak();

            this.briefing.show();
            this.briefing.init_Fail(this.level.getGoals());

            this.registerFailOnce();

            this.endAttemptOnce();

            this.hide();

            return;
        }

        this.mainFrame.show();

        this.hide();

        this.node.emit('level_close');

        this.field.unloadAssets();

        UserData.instance.resetLevelFails();
    }

    exitLevel() {
        this.finishFailedLevel(false);
    }

    fail() {
        this.finishFailedLevel(true);
    }

    private finishFailedLevel(countAsDefeat: boolean) {
        console.log('[FAIL UI] fail() called', {
            transitionLocked: this.isFailTransitionLocked
        });

        if (this.isFailTransitionLocked) {
            return;
        }

        this.isFailTransitionLocked = true;

        SaveData.instance.clearLevelProgress();

        this.butlersGift.clearStreak();

        if (countAsDefeat) this.registerFailOnce();

        this.endAttemptOnce();

        this.mainFrame.show();

        this.hide();

        this.node.emit('level_close');

        this.field.unloadAssets();
    }

	async onShowAdBtnClick() {
		const success = await gamepush.ads.showRewardedVideo();
		if (success) {
			this.getAdReward();

			this.onPlayBtnClick();
		}
	}

	getAdReward() {
		if (this.difficulty === 'hard') {
			UserData.instance.addResource('gold', this.goldEarned * 2);
		} else if (this.difficulty === 'superhard') {
			UserData.instance.addResource('gold', this.goldEarned * 4);
		}
	}

	isKingLeagueMode(): boolean {
		return (
			UserData.instance.getProgress() >= GameData.instance.getMaxProgress()
		);
	}

	setPicture() {
		this.picture.spriteFrame = this.isKingLeagueMode()
			? this.leaguePicture
			: this.commonPicture;
	}
}
