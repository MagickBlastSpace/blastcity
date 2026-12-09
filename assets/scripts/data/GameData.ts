declare const gamepush: any;

import {
    _decorator,
    assetManager,
    Component,
    Prefab,
    resources,
    TextAsset,
    Vec2,
} from 'cc';
import { NATIVE, PREVIEW } from 'cc/env';
import type { DynamicSpawnData } from '../game/DynamicSpawnController';
import { parseDynamicSpawn } from '../game/DynamicSpawnController';
import type { GenerationGroupsData } from '../game/LevelGroupResolver';
import { parseGenerationGroups } from '../game/LevelGroupResolver';
import { LevelIdTranslator } from './LevelIdTranslator';
import { SaveData } from './SaveData';
import { Statistics } from './Statistics';
import { UserData } from './UserData';

const { ccclass, property } = _decorator;
const USE_LOCAL_TEST_LEVELS = false;
const USE_TOON_BLAST_CAMPAIGN_V11 = true;
const TOON_BLAST_CAMPAIGN_V11_LEVEL_COUNT = 400;

const LOCAL_LEVELS_URL = 'http://127.0.0.1:8765/levels.txt';

@ccclass('SpecialTileData')
export class SpecialTileData {
	@property
	id = '';
	@property
	row = 0;
	@property
	col = 0;
}

@ccclass('SpecialTileStateData')
export class SpecialTileStateData {
	@property
	row = 0;
	@property
	col = 0;
	@property
	strength = 0;

	@property
	strengthRed = 0;
	@property
	strengthBlue = 0;
	@property
	strengthGreen = 0;
	@property
	strengthYellow = 0;
	@property
	strengthPurple = 0;

	@property
	customParameter = 0;
}

@ccclass('SpecialPrefabData')
export class SpecialPrefabData {
	@property
	id = '';
	@property(Prefab)
	prefab: Prefab = null;
}

@ccclass('GoalData')
export class GoalData {
	@property
	id = '';
	@property
	count = 0;
}

@ccclass('MovesShopStageData')
export class MovesShopStageData {
	@property
	moves = 0;

	@property
	rockets = 0;
	@property
	bombs = 0;
	@property
	discoballs = 0;

	@property
	price = 0;
}

@ccclass('ShopItemData')
export class ShopItemData {
	@property
	tag = '';

	@property
	gold = 0;

	@property
	startBonus_Bomb = 0;
	@property
	startBonus_Rocket = 0;
	@property
	startBonus_Discoball = 0;

	@property
	booster_Hammer = 0;
	@property
	booster_Bow = 0;
	@property
	booster_Cannon = 0;
	@property
	booster_Jester = 0;

	@property
	endlessLives_Minutes = 0;
	@property
	bonuses_Minutes = 0;

	@property
	price = 0;

	@property
	cardsPack = 0;
	@property
	cards = [];

	@property
	clanGift_endlessLives_Minutes = 0;
}

@ccclass('SpriteColorData')
export class SpriteColorData {
	@property
	cid = '';

	@property
	r = 0;
	@property
	g = 0;
	@property
	b = 0;
	@property
	a = 0;
}

@ccclass('LevelData')
export class LevelData {
	@property
	id = '';
    @property
    width: number = 9;
    @property
    height: number = 9;
	@property([Vec2])
	emptyTiles: Vec2[] = [];
	@property([SpecialTileData])
	specialTiles: SpecialTileData[] = [];
	@property([SpecialTileData])
	statuses: SpecialTileData[] = [];
	@property([SpecialTileData])
	tutorialTiles: SpecialTileData[] = [];
	@property([Vec2])
	destroyedOnStart: Vec2[] = [];
	@property([String])
	startPool: string[] = [];

	spawnPools: string[][] = [];
    refillPools: string[][] = [];
    generationGroups: GenerationGroupsData | null = null;
    dynamicSpawn: DynamicSpawnData | null = null;

	@property([GoalData])
	goals: GoalData[] = [];
	@property
	movesCount = 0;
	@property
	rocketPreset = '';

	@property([GoalData])
	dynamiteGoals: GoalData[] = [];
	@property([GoalData])
	cosmorocketGoals: GoalData[] = [];

	@property
	difficulty = '';

	@property
	movesShopStage = 0;
	@property([SpecialTileStateData])
	specsState: SpecialTileStateData[] = [];
	@property([SpecialTileStateData])
	statusesState: SpecialTileStateData[] = [];

	@property
	tutorial = '';

	static fromJSON(jsonString: string): LevelData {
		const jsonData = JSON.parse(jsonString);
		const levelData = new LevelData();
		levelData.id = (jsonData.id || '').toLowerCase();

        levelData.generationGroups = parseGenerationGroups( jsonData.generationGroups);
        try {
            levelData.dynamicSpawn = parseDynamicSpawn(jsonData.dynamicSpawn);
        } catch(error) {
            // Fail closed to existing static gameplay for malformed optional data.
            levelData.dynamicSpawn = null;
            console.error('[DYNAMIC SPAWN] Invalid config', levelData.id, error);
        }

        const width = jsonData.width ?? 9;
        const height = jsonData.height ?? 9;

        if(
            !Number.isInteger(width) ||
            !Number.isInteger(height) ||
            width < 1 ||
            width > 9 ||
            height < 1 ||
            height > 11
        ) {
            throw new Error(
                `[BOARD SIZE] Invalid dimensions: ` +
                `${width}x${height}, level: ${levelData.id}`
            );
        }

        levelData.width = width;
        levelData.height = height;

		if (jsonData.emptyTiles) {
			levelData.emptyTiles = jsonData.emptyTiles.map((coord: any) => {
				const vec2 = new Vec2();
				vec2.x = coord.x;
				vec2.y = coord.y;
				return vec2;
			});
		}

		if (jsonData.specialTiles) {
			levelData.specialTiles = jsonData.specialTiles.map((specialTile: any) => {
				const tileData = new SpecialTileData();
				tileData.id = (specialTile.id || '').toLowerCase();
				tileData.row = specialTile.row;
				tileData.col = specialTile.col;
				return tileData;
			});
		}

		if (jsonData.statuses) {
			levelData.statuses = jsonData.statuses.map((specialTile: any) => {
				const tileData = new SpecialTileData();
				tileData.id = (specialTile.id || '').toLowerCase();
				tileData.row = specialTile.row;
				tileData.col = specialTile.col;
				return tileData;
			});
		}

		if (jsonData.tutorialTiles) {
			levelData.tutorialTiles = jsonData.tutorialTiles.map(
				(specialTile: any) => {
					const tileData = new SpecialTileData();
					tileData.id = (specialTile.id || '').toLowerCase();
					tileData.row = specialTile.row;
					tileData.col = specialTile.col;
					return tileData;
				},
			);
		}

		if (jsonData.destroyedOnStart) {
			levelData.destroyedOnStart = jsonData.destroyedOnStart.map(
				(coord: any) => {
					const vec2 = new Vec2();
					vec2.x = coord.x;
					vec2.y = coord.y;
					return vec2;
				},
			);
		}

		if (jsonData.startPool) {
			levelData.startPool = jsonData.startPool.map((startItem: any) => {
				return (startItem || '').toLowerCase();
			});
		}

		if (jsonData.spawnPools) {
			levelData.spawnPools = jsonData.spawnPools.map((spawnItem: any) => {
				return (
					spawnItem.map((color: string) => (color || '').toLowerCase()) || []
				);
			});
		}

        if (Array.isArray(jsonData.refillPools)) {
            const isValidRefillPools = jsonData.refillPools.every(
                (pool: any) =>
                    Array.isArray(pool) &&
                    pool.every(
                        (id: any) =>
                            typeof id === 'string' &&
                            id.trim().length > 0
                    )
            );

            if (isValidRefillPools) {
                levelData.refillPools = jsonData.refillPools.map(
                    (pool: string[]) =>
                        pool.map((id: string) =>
                            id.trim().toLowerCase()
                        )
                );
            } else {
                console.error(
                    '[REFILL POOL] Invalid level data',
                    levelData.id
                );
            }
        }

		if (jsonData.goals) {
			levelData.goals = jsonData.goals.map((goal: any) => {
				const goalData = new GoalData();
				goalData.id = (goal.id || '').toLowerCase();
				goalData.count = goal.count;
				return goalData;
			});
		}

		if (jsonData.movesCount !== undefined && jsonData.movesCount !== null) {
			levelData.movesCount = Number(jsonData.movesCount);
		} else {
			levelData.movesCount = 0;
		}

		if (jsonData.rocketPreset !== undefined && jsonData.rocketPreset !== null) {
			levelData.rocketPreset = jsonData.rocketPreset.toLowerCase();
		} else {
			levelData.rocketPreset = 'random';
		}

		if (jsonData.dynamiteGoals) {
			levelData.dynamiteGoals = jsonData.dynamiteGoals.map((goal: any) => {
				const goalData = new GoalData();
				goalData.id = (goal.id || '').toLowerCase();
				goalData.count = goal.count;
				return goalData;
			});
		} else {
			levelData.dynamiteGoals = [];
		}

		if (jsonData.cosmorocketGoals) {
			levelData.cosmorocketGoals = jsonData.cosmorocketGoals.map(
				(goal: any) => {
					const goalData = new GoalData();
					goalData.id = (goal.id || '').toLowerCase();
					goalData.count = goal.count;
					return goalData;
				},
			);
		} else {
			levelData.cosmorocketGoals = [];
		}

		if (jsonData.difficulty !== undefined && jsonData.difficulty !== null) {
			levelData.difficulty = jsonData.difficulty.toLowerCase();
		} else {
			levelData.difficulty = 'common';
		}

		if (
			jsonData.movesShopStage !== undefined &&
			jsonData.movesShopStage !== null
		) {
			levelData.movesShopStage = Number(jsonData.movesShopStage);
		} else {
			levelData.movesShopStage = 0;
		}

		if (jsonData.specsState) {
			levelData.specsState = jsonData.specsState.map((specialTile: any) => {
				const tileData = new SpecialTileStateData();
				tileData.strength = specialTile.strength;
				tileData.row = specialTile.row;
				tileData.col = specialTile.col;
				tileData.strengthRed = specialTile.strengthRed;
				tileData.strengthBlue = specialTile.strengthBlue;
				tileData.strengthGreen = specialTile.strengthGreen;
				tileData.strengthYellow = specialTile.strengthYellow;
				tileData.strengthPurple = specialTile.strengthPurple;
				tileData.customParameter = specialTile.customParameter;
				return tileData;
			});
		} else {
			levelData.specsState = [];
		}

		if (jsonData.statusesState) {
			levelData.statusesState = jsonData.statusesState.map(
				(specialTile: any) => {
					const tileData = new SpecialTileStateData();
					tileData.row = specialTile.row;
					tileData.col = specialTile.col;
					tileData.customParameter = specialTile.customParameter;
					return tileData;
				},
			);
		} else {
			levelData.statusesState = [];
		}

		if (jsonData.tutorial !== undefined && jsonData.tutorial !== null) {
			levelData.tutorial = jsonData.tutorial.toLowerCase();
		} else {
			levelData.tutorial = '';
		}

		return levelData;
	}

	toJSON(): string {
		const json = {
			id: this.id,
            width: this.width,
            height: this.height,
			emptyTiles: this.emptyTiles.map((coord) => ({ x: coord.x, y: coord.y })),
			specialTiles: this.specialTiles.map((tile) => ({
				id: tile.id,
				row: tile.row,
				col: tile.col,
			})),
			statuses: this.statuses.map((tile) => ({
				id: tile.id,
				row: tile.row,
				col: tile.col,
			})),
			destroyedOnStart: this.destroyedOnStart.map((coord) => ({
				x: coord.x,
				y: coord.y,
			})),
			startPool: this.startPool.map((item) => item.toLowerCase()),
			spawnPools: this.spawnPools.map((pool) =>
				pool.map((color) => color.toLowerCase()),
			),
            refillPools: this.refillPools.map((pool) =>
                pool.map((id) => id.toLowerCase())
            ),
            generationGroups: this.generationGroups,
            dynamicSpawn: this.dynamicSpawn,
			goals: this.goals.map((goal) => ({
				id: goal.id,
				count: goal.count,
			})),
			movesCount: this.movesCount,
			rocketPreset: this.rocketPreset.toLowerCase(),
			dynamiteGoals: this.dynamiteGoals.map((goal) => ({
				id: goal.id,
				count: goal.count,
			})),
			cosmorocketGoals: this.cosmorocketGoals.map((goal) => ({
				id: goal.id,
				count: goal.count,
			})),
			difficulty: this.difficulty.toLowerCase(),
			movesShopStage: this.movesShopStage,
			specsState: this.specsState.map((tile) => ({
				strength: tile.strength,
				row: tile.row,
				col: tile.col,
				strengthRed: tile.strengthRed,
				strengthBlue: tile.strengthBlue,
				strengthGreen: tile.strengthGreen,
				strengthYellow: tile.strengthYellow,
				strengthPurple: tile.strengthPurple,
				customParameter: tile.customParameter,
			})),
			statusesState: this.statusesState.map((tile) => ({
				row: tile.row,
				col: tile.col,
				customParameter: tile.customParameter,
			})),
			tutorial: this.tutorial,
		};

		return JSON.stringify(json);
	}
}

@ccclass('LevelProgressData')
export class LevelProgressData {
	@property
	levelState = '';
}

@ccclass()
export class GameData extends Component {
	@property([LevelData])
	levels: LevelData[] = [];

	@property([ShopItemData])
	shopItems: ShopItemData[] = [];
	@property([ShopItemData])
	shopBundles: ShopItemData[] = [];
	@property([ShopItemData])
	clanGiftBundles: ShopItemData[] = [];
    @property
    mainCampaignMaxProgress: number = 400;

	private levelStage: number = -1;
	private maxProgress: number = 0;

	private lastLevel: LevelData;

	private devSelectedLevelIndex: number | null = null;
	private lastCompletedDevLevelIndex: number | null = null;

	public static instance: GameData = null;

	onLoad() {
		console.log(
			`[LIFECYCLE +${performance.now().toFixed(0)}ms] GameData onLoad`,
		);

		GameData.instance = this;

		this.levelStage = -1;
	}

	start() {
		console.log(
			`[STARTUP +${performance.now().toFixed(0)}ms] GameData start`
		);

		if (NATIVE) {
			console.log(
				'[Art Preview] Loading local levels from resources/levels'
			);

			this.loadLevelsFromDirectory('levels');

			return;
		}

		this.tryFetchVariables();

		gamepush.variables.on('fetch', () => {
			console.log(
				`[STARTUP +${performance.now().toFixed(0)}ms] GamePush variables fetched`
			);

			this.updateLevelStage();
		});

		gamepush.variables.on(
			'error:fetch',
			(error) => console.error(error)
		);
	}

	updateLevelStage() {
        if(PREVIEW && USE_LOCAL_TEST_LEVELS) {
            this.maxProgress = 400;

            if(this.levelStage !== 0) {

                this.node.emit('level_stage_update');

                this.levelStage = 0;

                this.tryLoadLevels();
            }

            return;
        }

        let progress =
            gamepush.player.get('score');

        let maxStages =
            gamepush.variables.get('max_stage');

        if (USE_TOON_BLAST_CAMPAIGN_V11) {
            this.maxProgress = TOON_BLAST_CAMPAIGN_V11_LEVEL_COUNT;

            const newStage =
                Number(progress) >= this.maxProgress
                    ? Number(maxStages) + 1
                    : 0;

            if (newStage > this.levelStage) {
                this.node.emit('level_stage_update');

                this.levelStage = newStage;

                console.log(
                    '[CAMPAIGN V11] Level stage resolved:',
                    {
                        progress,
                        maxProgress: this.maxProgress,
                        stage: newStage,
                        kingLeague: Number(progress) >= this.maxProgress
                    }
                );

                this.tryLoadLevels();
            }

            return;
        }

        let stagesAmount = 0;
        let newStage = 0;

        for(let i = 0; i <= maxStages; i++) {

            const currentStageAmount =
                gamepush.variables.get(
                    'stage_count_' + i
                );

            stagesAmount +=
                currentStageAmount;

            if(stagesAmount <= progress) {
                newStage = i + 1;
            }
        }

        this.maxProgress =
            Math.min(
                stagesAmount,
                this.mainCampaignMaxProgress
            );

        if(progress >= this.maxProgress) {
            newStage = maxStages + 1;
        }

        if(newStage > this.levelStage) {

            this.node.emit(
                'level_stage_update'
            );

            this.levelStage =
                newStage;

            console.log(
                `[STARTUP +${performance.now().toFixed(0)}ms] ` +
                `Level stage resolved: ${newStage}`
            );

            this.tryLoadLevels();
        }
    }

	setDevSelectedLevel(level: LevelData): void {
		if (NATIVE || !UserData.instance.isDevMode()) {
			return;
		}

		const index = this.levels.indexOf(level);

		if (index < 0) {
			console.warn('[Dev Level] Selected level not found in loaded levels');
			return;
		}

		this.devSelectedLevelIndex = index;

		console.log(
			'[Dev Level] Selected:',
			index + 1,
			'id:',
			level.id
		);
	}

	getDevSelectedLevelNumber(): number | null {
		if (
			!UserData.instance.isDevMode() ||
			this.devSelectedLevelIndex === null
		) {
			return null;
		}

		return this.devSelectedLevelIndex + 1;
	}

	advanceDevSelectedLevel(): boolean {
		if (
			NATIVE ||
			!UserData.instance.isDevMode() ||
			this.devSelectedLevelIndex === null
		) {
			return false;
		}

		this.lastCompletedDevLevelIndex = this.devSelectedLevelIndex;

		if (this.devSelectedLevelIndex < this.levels.length - 1) {
			this.devSelectedLevelIndex++;
		}

		console.log(
			'[Dev Level] Completed:',
			this.lastCompletedDevLevelIndex + 1,
			'next:',
			this.devSelectedLevelIndex + 1
		);

		return true;
	}

	getLastCompletedDevLevelNumber(): number | null {
		if (
			!UserData.instance.isDevMode() ||
			this.lastCompletedDevLevelIndex === null
		) {
			return null;
		}

		return this.lastCompletedDevLevelIndex + 1;
	}

	getCurrentLevel(): LevelData {
		if (
			!NATIVE &&
			UserData.instance.isDevMode() &&
			this.devSelectedLevelIndex !== null
		) {
			return this.levels[this.devSelectedLevelIndex];
		}

		let progress = gamepush.player.get('score');

		return this.getLevelDataByNumber(progress);
	}

	getLevelDataByNumber(progress: number): LevelData {
        if(PREVIEW && USE_LOCAL_TEST_LEVELS) {
            const index = Math.max(
                0,
                Math.min(
                    Math.floor(Number.isFinite(progress) ? progress : 0),
                    this.levels.length - 1
                )
            );

            this.lastLevel = this.levels[index];

            return this.lastLevel;
        }

		const isArtPreview =
			NATIVE &&
			(globalThis as any).gamepush?.__artPreview === true;

		if (isArtPreview) {
			if (this.levels.length === 0) {
				console.error(
					'[Art Preview] getLevelDataByNumber: local levels are empty'
				);

				return undefined;
			}

			if (!Number.isFinite(progress)) {
				progress = 0;
			}

			progress = Math.max(
				0,
				Math.min(
					Math.floor(progress),
					this.levels.length - 1
				)
			);

			this.lastLevel = this.levels[progress];

			console.log(
				`[Art Preview] Local level resolved:` +
				` index=${progress}` +
				` id=${this.lastLevel?.id}`
			);

			return this.lastLevel;
		}

		if (progress >= this.maxProgress) {
			progress = gamepush.player.get('score_king_league');

			let maxKingLeagueCount = gamepush.variables.get(
				'stage_count_king_league',
			);
			progress = progress % maxKingLeagueCount;
		} else {
			if (this.levelStage > 0) {
				for (let i = this.levelStage - 1; i >= 0; i--) {
					let stageAmount = gamepush.variables.get('stage_count_' + i);

					progress = progress - stageAmount;
				}
			}
		}

		let levelsCount = this.levels.length;
		if (progress > levelsCount - 1) {
			console.log('Progress Count Error: ' + progress + ' ' + levelsCount);

			progress = levelsCount - 1;
		}

		this.lastLevel = this.levels[progress];

		return this.levels[progress];
	}

	getLastLevel(): LevelData {
		if (this.lastLevel) {
			return this.lastLevel;
		}

		return this.getCurrentLevel();
	}

	getLevels() {
		return this.levels;
	}

	tryFetchVariables() {
		console.log(
			`[STARTUP +${performance.now().toFixed(0)}ms] GamePush variables fetch started`,
		);

		try {
			gamepush.variables.fetch();
		} catch (error) {
			console.error('Error Game Push fetch variables:', error);

			gamepush.variables.fetch();
		}
	}

	tryLoadLevels() {
		console.log(
			`[STARTUP +${performance.now().toFixed(0)}ms] Levels loading pipeline started`,
		);

		console.log('Gamepush variables fetched. Loading levels...');
		try {
			this.loadLevelsFromGamePush();
		} catch (error) {
			console.error('Error Game Push:', error);

			this.tryLoadLevels();
		}
	}

    loadLevelsFromGamePush() {
        this.levels = [];

        if (PREVIEW && USE_LOCAL_TEST_LEVELS) {
            console.log('[LOCAL LEVELS] Loading local campaign');

            this.loadLevelsFromURL(LOCAL_LEVELS_URL)
                .catch(error => {
                    console.error('[LOCAL LEVELS] Loading failed', error);
                });

            this.node.emit('experiment', 'A');

            return;
        }

        let difficulty = 'A';

        if (gamepush.experiments.has('LDT', 'B')) {
            difficulty = 'B';
        }

        const maxStages = Number(
            gamepush.variables.get('max_stage')
        );

        const isKingLeague = this.levelStage > maxStages;

        let levelVariableName: string;

        if (isKingLeague) {
            levelVariableName = 'levels_king_league';

        } else if (USE_TOON_BLAST_CAMPAIGN_V11) {
            levelVariableName = 'levels_A_0_v11';
            difficulty = 'A';

        } else {
            levelVariableName =
                'levels_' + difficulty + '_' + this.levelStage;
        }

        const url = gamepush.variables.get(levelVariableName);

        console.log('Loading Level Stage: ' + levelVariableName);

        console.log(
            `[STARTUP +${performance.now().toFixed(0)}ms] ` +
            `Level file selected: ${levelVariableName}`
        );

        console.log('[CAMPAIGN] Selected level source', {
            variable: levelVariableName,
            url,
            stage: this.levelStage,
            maxProgress: this.maxProgress,
            kingLeague: isKingLeague
        });

        if (typeof url !== 'string' || !url.trim()) {
            console.error(
                '[CAMPAIGN] Level file URL is missing:',
                levelVariableName
            );

            return;
        }

        this.loadLevelsFromURL(url)
            .catch(error => {
                console.error(
                    '[CAMPAIGN] Loading failed:',
                    levelVariableName,
                    error
                );
            });

        this.node.emit('experiment', difficulty);
    }

	loadLevelsFromURL(url: string): Promise<void> {
		console.log(
			`[ASSET +${performance.now().toFixed(0)}ms] Level file request START: ${url}`,
		);

		const requestStartedAt = performance.now();

		return new Promise<void>((resolve, reject) => {
			assetManager.loadRemote<TextAsset>(url, { ext: '.txt' }, (err, asset) => {
				if (err) {
					console.error('Error loading file:', url, err);
					reject(err);
					return;
				}

				console.log(
					`[ASSET +${performance.now().toFixed(0)}ms] Level file request DONE (${(
						performance.now() - requestStartedAt
					).toFixed(0)}ms)`,
				);

				const parseStartedAt = performance.now();

				console.log(
					`[STARTUP +${performance.now().toFixed(0)}ms] Levels JSON parse started`,
				);

				try {
					const file = asset.text;
					const jsonData = JSON.parse(file);
					const levelDataArray: LevelData[] = [];

					// Iterate over each LevelData object in the JSON data
					for (const levelJson of jsonData.levels) {
                        const levelData = GameData.parseLevelData(
							JSON.stringify(levelJson),
                        );
						levelDataArray.push(levelData);
					}

					console.log(
						`[STARTUP +${performance.now().toFixed(0)}ms] Levels parsed: ${
							levelDataArray.length
						} (${(performance.now() - parseStartedAt).toFixed(0)}ms)`,
					);

					// Set loaded levels
					this.levels = levelDataArray;

					// Emit events for each loaded level data

					levelDataArray.forEach((levelData) => {
						this.node.emit('level_data', levelData);
					});

					// Set levels count and initialize statistics
					UserData.instance.setLevelsCount(this.levels.length);

					const statisticsStartedAt = performance.now();

					console.log(
						`[STARTUP +${performance.now().toFixed(0)}ms] Statistics init started`,
					);

					Statistics.instance.init(this.levels);

					// Emit event indicating levels are loaded

					console.log(
						`[STARTUP +${performance.now().toFixed(0)}ms] Statistics init finished (${(
							performance.now() - statisticsStartedAt
						).toFixed(0)}ms)`,
					);

					console.log(
						`[STARTUP +${performance.now().toFixed(0)}ms] Levels ready`,
					);

					this.node.emit('levels_loaded');

					console.log(
						`[STARTUP +${performance.now().toFixed(0)}ms] Level progress loading delegated to SaveData`,
					);

					SaveData.instance.loadLevelProgressData();

					resolve();
				} catch (error) {
					console.error('Error parsing JSON:', error);
					reject(error);
				}
			});
		});
	}

	loadLevelsFromURLs(urls: string[]): Promise<void> {
		return new Promise<void>((resolve, reject) => {
			let loadedLevels: LevelData[] = [];
			let currentIndex = 0;

			const loadNextFile = () => {
				if (currentIndex >= urls.length) {
					this.levels = loadedLevels;

					UserData.instance.setLevelsCount(this.levels.length);
					Statistics.instance.init(this.levels);

					this.node.emit('levels_loaded');

					resolve();
					return;
				}

				const url = urls[currentIndex];
				assetManager.loadRemote<TextAsset>(
					url,
					{ ext: '.txt' },
					(err, asset) => {
						if (err) {
							console.error('Error loading file:', url, err);
							reject(err);
							return;
						}

						const levelData = GameData.parseLevelData(asset.text);
						loadedLevels.push(levelData);

						this.node.emit('level_data', levelData);

						currentIndex++; // Move to the next URL
						loadNextFile(); // Load the next file
					},
				);
			};

			// Start loading the first file
			loadNextFile();
		});
	}

	loadLevelsFromDirectory(directoryPath: string) {
		this.levels = [];

		resources.loadDir(directoryPath, TextAsset, (err, assets) => {
			if (err) {
				console.error('Error loading directory:', err);
				return;
			}

			assets.sort((a: TextAsset, b: TextAsset) => {
				const aName = a.name.toLowerCase();
				const bName = b.name.toLowerCase();

				const extractNumbers = (fileName: string): number[] => {
					const numbers: number[] = [];
					const regex = /\d+/g;
					let match = regex.exec(fileName);
					while (match) {
						numbers.push(parseInt(match[0], 10));
						match = regex.exec(fileName);
					}
					return numbers;
				};

				const aNumbers = extractNumbers(aName);
				const bNumbers = extractNumbers(bName);

				for (let i = 0; i < Math.min(aNumbers.length, bNumbers.length); i++) {
					if (aNumbers[i] !== bNumbers[i]) {
						return aNumbers[i] - bNumbers[i];
					}
				}

				return aName.localeCompare(bName);
			});

			//console.log(assets.length);

			assets.forEach((asset: TextAsset) => {
				const fileData = asset.text;
				const fileName = asset.name;

				//console.log(fileData);

				const levelData = GameData.parseLevelData(fileData);
				this.levels.push(levelData);
				//console.log('Level data loaded:', fileName);

				UserData.instance.setLevelsCount(this.levels.length);
				console.log('Levels count:', this.levels.length);
				Statistics.instance.init(this.levels);

				this.node.emit('level_data', levelData);
			});

			this.maxProgress = this.levels.length;

			console.log('[Art Preview] Local levels ready:', this.levels.length);
			console.log('[Art Preview] maxProgress:', this.maxProgress);

			this.node.emit('levels_loaded');
		});
	}

	static parseLevelData(jsonString: string): LevelData {
        const jsonData = JSON.parse(jsonString);

        const translatedLevel = LevelIdTranslator.translateLevel(jsonData);

        return LevelData.fromJSON(
            JSON.stringify(translatedLevel)
        );
    }

	static parseLevelsData(jsonString: string): LevelData[] {
		try {
			const jsonData = JSON.parse(jsonString);
			if (Array.isArray(jsonData.levels)) {
				return jsonData.levels.map((levelObj: any) =>
					GameData.parseLevelData(JSON.stringify(levelObj))
				);
			} else {
				console.error('Invalid JSON format: levels property is not an array');
				return [];
			}
		} catch (error) {
			console.error('Error parsing JSON:', error);
			return [];
		}
	}

	getMaxProgress(): number {
		return this.maxProgress;
	}
}
