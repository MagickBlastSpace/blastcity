import { _decorator, Component, EditBox, math, Node, sys } from 'cc';
import { GameData } from '../data/GameData';
import { UserData } from '../data/UserData';
import { Field } from '../game/Field';
import { Level } from '../game/Level';
import { StatusBase } from '../game/statuses/StatusBase';
import { TileBase } from '../game/TileBase';
import { UIFrameBase } from '../ui/UIFrameBase';
const { ccclass, property } = _decorator;
const { clamp } = math;

@ccclass('TestOutputDataItem')
export class TestOutputDataItem {
    @property
    moves = 0;
    @property
    score = 0;
}

@ccclass('TestOutputData')
export class TestOutputData {
    @property
    id = '';
    @property([TestOutputDataItem])
    items: TestOutputDataItem[] = [];
}


@ccclass('TestBot')
export class TestBot extends Component {

    @property(Node)
    field: Node = null;
    @property(Node)
    level: Node = null;

    @property(UIFrameBase)
    levelResult: UIFrameBase = null;

    @property(EditBox)
    inputField: EditBox = null;

    private fieldComp: Field = null;
    private levelComp: Level = null;

    private isBotActive: boolean = false;

    private currentLevelIndex: number = 0;
    private currentIteration: number = 0;

    private maxLevels: number = 0;
    private maxIterations: number = 0;

    private availableColors: string[] = [];
    private priorityList: string[] = [];
    private goals: string[] = [];

    private movesCounter: number = 0;

    private outputData: TestOutputData[] = [];

    private isLevelChangeScheduled: boolean = false;
    private isMoveScheduled: boolean = false;

    private testReport: any = null;
    private currentAttempt: any = null;

    private lastProgressAt = 0;
    private lastObservedMoves = 0;

    private readonly attemptTimeoutMs = 120000;

    private restoreTestConsole: (() => void) | null = null;


    start() {
        this.field.on("game_state", (tiles, statuses) => this.scheduleMakeMove(tiles, statuses));
        this.level.on("complete", (isWin, score) => this.scheduleLevelChange(score, isWin));
        this.field.on("level_init", this.onTestLevelInit, this);

        this.fieldComp = this.field.getComponent(Field);
        this.levelComp = this.level.getComponent(Level);

        this.availableColors = ["blue", "red", "green", "yellow", "purple", "orange"];
        this.priorityList = ["pump", "otter", "frog", "magic_hat"];
    }

    private persistTestReport(): boolean {
        if(!this.testReport) return false;

        try {
            const key =
                'testBot.report.' + this.testReport.id;

            sys.localStorage.setItem(
                key,
                JSON.stringify(this.testReport)
            );

            sys.localStorage.setItem(
                'testBot.latest.' + this.testReport.mode,
                key
            );

            return true;

        } catch(error) {
            console.error(
                '[TEST BOT] Report save failed',
                error
            );

            return false;
        }
    }

    private startAttempt() {
        const data =
            GameData.instance.levels[this.currentLevelIndex];

        this.currentAttempt = {
            level: this.currentLevelIndex + 1,
            iteration: this.currentIteration,

            difficulty: data.difficulty,
            initialMoves: data.movesCount,

            initialGoals: data.goals
                .filter(goal => goal.count > 0)
                .map(goal => ({
                    id: goal.id,
                    count: goal.count
                })),

            startedAt: Date.now(),
            ready: false
        };

        this.lastProgressAt = Date.now();
        this.lastObservedMoves = 0;
    }

    private onTestLevelInit() {
        if(this.isBotActive && this.currentAttempt) {
            this.currentAttempt.ready = true;
            this.lastProgressAt = Date.now();
        }
    }

    private finishAttempt(
        status: 'win' | 'loss' | 'timeout' | 'stopped' | 'error',
        score: number | null
    ): boolean {

        if(!this.currentAttempt || !this.testReport) {
            return false;
        }

        const attempt = this.currentAttempt;

        const metrics = attempt.ready
            ? this.fieldComp.getTestMetrics()
            : null;

        const currentGoals = attempt.ready
            ? this.levelComp.getGoals()
            : [];

        const result = {
            ...attempt,

            status,
            isWin: status === 'win',
            score,

            movesUsed: metrics?.playerMoves ?? null,

            movesRemaining:
                metrics?.movesAfterLastAction ?? null,

            remainingGoals: attempt.ready
                ? attempt.initialGoals.map(goal => ({
                    id: goal.id,
                    count: currentGoals.find(
                        g => g.id === goal.id
                    )?.count ?? null
                }))
                : null,

            botDecisions: this.movesCounter,

            durationSeconds:
                (Date.now() - attempt.startedAt) / 1000,

            metrics
        };

        this.testReport.attempts.push(result);
        this.currentAttempt = null;

        if(metrics && (status === 'win' || status === 'loss')) {
            this.pushOutput(
                'level_' + attempt.level,
                metrics.playerMoves,
                score ?? 0
            );
        }

        const saved = this.persistTestReport();

        console.log('[TEST BOT] Result', {
            level: result.level,
            iteration: result.iteration,
            status,
            movesUsed: result.movesUsed,
            movesRemaining: result.movesRemaining,
            dynamicPicks: metrics?.dynamicPicks ?? 0,
            saved
        });

        return saved;
    }

    private checkAttemptTimeout() {
        if(
            !this.isBotActive ||
            !this.currentAttempt ||
            this.isLevelChangeScheduled
        ) {
            return;
        }

        if(this.currentAttempt.ready) {

            const metrics =
                this.fieldComp.getTestMetrics();

            if(metrics.playerMoves !== this.lastObservedMoves) {

                this.lastObservedMoves = metrics.playerMoves;
                this.lastProgressAt = Date.now();
            }
        }

        if(
            Date.now() - this.lastProgressAt <
            this.attemptTimeoutMs
        ) {
            return;
        }

        console.error('[TEST BOT] Attempt timeout', {
            level: this.currentLevelIndex + 1,
            iteration: this.currentIteration
        });

        const saved = this.finishAttempt('timeout', null);

        this.endTestRun(
            saved ? 'timeout' : 'storage_error'
        );
    }

    activateBot(
        startLevel: number,
        endLevel: number,
        iterations: number
    ) {
        if(this.isBotActive) return;

        if(!UserData.instance.isDevMode()) {
            console.error('[TEST BOT] Dev Mode required');
            return;
        }

        if(!GameData.instance.levels.length) return;

        this.currentLevelIndex = clamp(
            startLevel,
            0,
            GameData.instance.levels.length - 1
        );

        this.maxLevels = clamp(
            endLevel,
            this.currentLevelIndex + 1,
            GameData.instance.levels.length
        );

        this.maxIterations = clamp(iterations, 1, 100);

        this.currentIteration = 0;
        this.movesCounter = 0;

        this.isMoveScheduled = false;
        this.isLevelChangeScheduled = false;

        this.currentAttempt = null;

        const mode = this.fieldComp.getDynamicTestMode()
            ? 'dynamic'
            : 'static';

        this.testReport = {
            version: 1,
            id: `${Date.now()}_${mode}`,
            campaign: 'v1.1 Extended Dynamic Generation',
            mode,

            state: 'running',

            firstLevel: this.currentLevelIndex + 1,
            lastLevel: this.maxLevels,

            iterations: this.maxIterations,
            startedAt: new Date().toISOString(),

            attempts: []
        };

        this.initOutput(
            this.currentLevelIndex,
            this.maxLevels
        );

        if(!this.persistTestReport()) return;

        this.isBotActive = true;

        this.setQuietTestConsole();

        this.setNextLevel(-100);
    }

    stopBot() {
        if(!this.isBotActive) return;

        const saved = this.currentAttempt ? this.finishAttempt('stopped', null) : true;

        this.endTestRun( saved ? 'stopped' : 'storage_error' );
    }

    private endTestRun(reason: string) {
        this.unscheduleAllCallbacks();

        this.isMoveScheduled = false;
        this.isLevelChangeScheduled = false;
        this.isBotActive = false;

        this.restoreTestConsole?.();
        this.restoreTestConsole = null;

        if(!this.testReport) return;

        this.testReport.state = reason;
        this.testReport.finishedAt =
            new Date().toISOString();

        const attempts = this.testReport.attempts;

        const wins = attempts.filter(
            result => result.status === 'win'
        ).length;

        const losses = attempts.filter(
            result => result.status === 'loss'
        ).length;

        const completed = wins + losses;

        const winRate = completed > 0
            ? wins / completed * 100
            : 0;

        this.testReport.summary = {
            completed,
            wins,
            losses,
            incomplete: attempts.length - completed,
            winRate
        };

        const saved = this.persistTestReport();

        const output = [
            `Mode: ${this.testReport.mode}`,
            `State: ${reason}`,
            `Completed: ${completed}`,
            `Wins: ${wins}`,
            `Losses: ${losses}`,
            `Win rate: ${winRate.toFixed(2)}%`,
            `Report saved: ${saved}`,
            `Report ID: ${this.testReport.id}`
        ].join('\n');

        if(this.inputField?.isValid) {
            this.inputField.string = output;
        }

        console.log('[TEST BOT] Run finished', output);
    }

    initOutput(startLevel: number, endLevel: number) {
        this.outputData = [];

        for(let i = startLevel + 1; i < endLevel + 1; i++) {
            let data = new TestOutputData();
            data.id = "level_" + i.toString();
            this.outputData.push(data);
        }
    }

    pushOutput(level_id: string, moves: number, score: number) {
        let foundItem = this.outputData.find((item) => item.id === level_id);

        if(foundItem) {
            let itemData = new TestOutputDataItem();
            itemData.moves = moves;
            itemData.score = score;

            foundItem.items.push(itemData);
        }
    }

    generateOutput(outputData: TestOutputData[]): string {
        let output = '';

        outputData.forEach(data => {
            const moves = data.items.map(item => item.moves);
            const scores = data.items.map(item => item.score);

            const minMoves = Math.min(...moves);
            const maxMoves = Math.max(...moves);
            const medianMoves = this.getMedian(moves);

            const minScore = Math.min(...scores);
            const maxScore = Math.max(...scores);
            const medianScore = this.getMedian(scores);

            output += `${data.id}\n`;
            output += `min movesCount value: ${minMoves}, max movesCount value: ${maxMoves}, median movesCount: ${medianMoves}\n`;
            output += `min score value: ${minScore}, max score value: ${maxScore}, median score: ${medianScore}\n\n`;
        });

        return output;
    }

    generateSingleOutput(outputData: TestOutputData[], id: string): string {
        const data = outputData.find(item => item.id === id);

        if (!data) {
            console.error(`Item with ID '${id}' not found.`);
            return ''; // Return an empty string or handle the error as needed.
        }

        const moves = data.items.map(item => item.moves);
        const scores = data.items.map(item => item.score);

        const minMoves = Math.min(...moves);
        const maxMoves = Math.max(...moves);
        const medianMoves = this.getMedian(moves);

        const minScore = Math.min(...scores);
        const maxScore = Math.max(...scores);
        const medianScore = this.getMedian(scores);

        let output = `${data.id}\n`;
        output += `min movesCount value: ${minMoves}, max movesCount value: ${maxMoves}, median movesCount: ${medianMoves}\n`;
        output += `min score value: ${minScore}, max score value: ${maxScore}, median score: ${medianScore}\n\n`;

        return output;
    }

    getMedian(values: number[]): number {
        const sorted = values.sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }

    setNextLevel(score: number) {

        if(!this.isBotActive) return;

        if(this.currentIteration >= this.maxIterations) {

            this.currentLevelIndex++;
            this.currentIteration = 0;
        }

        if(this.currentLevelIndex >= this.maxLevels) {

            this.endTestRun('finished');
            return;
        }

        this.currentIteration++;
        this.movesCounter = 0;

        this.startAttempt();

        this.schedule(this.checkAttemptTimeout, 5);

        try {

            this.fieldComp.unloadAssets();

            this.fieldComp.spawnInitialBoard(
                GameData.instance.levels[this.currentLevelIndex]
            );

            this.levelResult.hide();

        } catch(error) {

            console.error('[TEST BOT] Level start failed', error);

            const saved = this.finishAttempt('error', null);

            this.endTestRun(
                saved ? 'error' : 'storage_error'
            );
        }
    }

    makeMove(tiles: Node[][], statuses: Node[][]) {

        if(!this.isBotActive) {
            return;
        }

        this.movesCounter++;

        this.updateGoalsData();

        if(this.checkHighPriorityComboBonus(
            tiles, statuses
        )) return;

        if(this.checkComboBonus(
            tiles, statuses
        )) return;

        if(this.checkBestCommonMatch(
            tiles, statuses, 5
        )) return;

        if(this.checkBonusTiles(
            tiles, statuses
        )) return;

        if(this.checkAbsolutePrioritySpecTiles(
            tiles, statuses
        )) return;

        if(this.checkPrioritySpecTiles(
            tiles, statuses
        )) return;

        if(this.checkBestCommonMatch(
            tiles, statuses, 2
        )) return;

        if(this.checkSpecTiles(
            tiles, statuses
        )) return;

        if(this.checkStatuses(
            tiles, statuses
        )) return;

        if(this.checkSpecTiles_Circle_1(
            tiles, statuses
        )) return;

        if(this.checkSpecTiles_Circle_2(
            tiles, statuses
        )) return;

        if(this.checkBonusTilesLowPriority(
            tiles, statuses
        )) return;
    }

    scheduleLevelChange(score: number, isWin: boolean) {
        if(
            !this.isBotActive ||
            this.isLevelChangeScheduled ||
            !this.currentAttempt
        ) {
            return;
        }

        this.unscheduleAllCallbacks();

        this.isMoveScheduled = false;
        this.isLevelChangeScheduled = true;

        const saved = this.finishAttempt(
            isWin ? 'win' : 'loss',
            score
        );

        if(!saved) {
            this.endTestRun('storage_error');
            return;
        }

        this.scheduleOnce(() => {

            this.isLevelChangeScheduled = false;

            this.setNextLevel(score);

        }, 0.2);
    }

    scheduleMakeMove(tiles: Node[][], statuses: Node[][]) {
        if( !this.isBotActive || this.isMoveScheduled || this.isLevelChangeScheduled ) {
            return;
        }

        this.isMoveScheduled = true;

        this.scheduleOnce(() => {
            this.isMoveScheduled = false;

            if( !this.isBotActive ||  this.isLevelChangeScheduled ) {
                return;
            }

            this.makeMove(tiles, statuses);

        }, 0.03);
    }

    updateGoalsData() {
        this.goals = [];

        let levelGoals = this.levelComp.getGoals();

        for(let i = 0; i < levelGoals.length; i++) {
            if(levelGoals[i].count > 0) {
                this.goals.push(levelGoals[i].id);
            }
        }
    }


    checkSpecTiles(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isSpecialTile()) {
                        let tileType = tileComp.getTileType();
                        let isColored = false;
                        let typeSplit = tileType.split("_");
                        let color = "none";

                        if(typeSplit.length >= 2) {
                            isColored = this.availableColors.includes(typeSplit[1]);
                            color = typeSplit[1];
                        }

                        if( tileType === "duck" || tileType === "gargoyle" || tileType === "ufo") {
                            if(this.findBottomMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                        else if(tileType === "big_duck"  || tileType === "big_gargoyle") {
                            if(this.findBottomMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                            if(this.findBigBottomMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                        else if(isColored) {
                            if(this.findAdjacentMatchByColor(tiles, statuses, tileComp, color)) {
                                return true;
                            }
                            if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                        else if(this.priorityList.includes(tileType)) {
                            if(tileComp.getCustomParameter() > 0) {
                                if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                    return true;
                                }
                            }
                        }
                        else {
                            if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                    }
                }
            }
        }

        return false;
    }


    findAdjacentMatch(tiles: Node[][], statuses: Node[][], tileComp: TileBase) {
        let clickCandidates = tileComp.getAdjacentTiles(tiles);
        let choosenTile = null;
        let maximalMatch = 1;

        for(let i = 0; i < clickCandidates.length; i++) {
            if(clickCandidates[i] !== null) {
                let candTileComp = clickCandidates[i].getComponent(TileBase);
                if(candTileComp.isCommonTile()) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > maximalMatch) {
                            maximalMatch = matches.length;

                            choosenTile = clickCandidates[i];
                        }
                    }
                }
            }
        }

        if(choosenTile !== null) {
            this.fieldComp.onTileClick(choosenTile);

            return true;
        }

        return false;
    }



    findAdjacentMatchByColor(tiles: Node[][], statuses: Node[][], tileComp: TileBase, color: string) {
        let clickCandidates = tileComp.getAdjacentTiles(tiles);
        let choosenTile = null;
        let maximalMatch = 1;

        for(let i = 0; i < clickCandidates.length; i++) {
            if(clickCandidates[i] !== null) {
                let candTileComp = clickCandidates[i].getComponent(TileBase);
                if(candTileComp.isCommonTile() && candTileComp.getTileType() === color) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > maximalMatch) {
                            maximalMatch = matches.length;

                            choosenTile = clickCandidates[i];
                        }
                    }
                }
            }
        }

        if(choosenTile !== null) {
            this.fieldComp.onTileClick(choosenTile);

            return true;
        }

        return false;
    }

    findBottomMatch(tiles: Node[][], statuses: Node[][], tileComp: TileBase) {
        let col = tileComp.getCol();
        let row = tileComp.getRow();

        for(let i = row; i >= 0; i--) {
            let tile = tiles[i][col];
            if(tile !== null) {
                let candTileComp = tile.getComponent(TileBase);
                if(candTileComp.isCommonTile()) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > 1) {
                            this.fieldComp.onTileClick(tile);

                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }

    findBigBottomMatch(tiles: Node[][], statuses: Node[][], tileComp: TileBase) {
        let col = tileComp.getCol();
        let row = tileComp.getRow();

        for(let i = row; i >= 0; i--) {
            let tile = tiles[i][col + 1];
            if(tile !== null) {
                let candTileComp = tile.getComponent(TileBase);
                if(candTileComp.isCommonTile()) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > 1) {
                            this.fieldComp.onTileClick(tile);

                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }


    checkBonusTiles(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isBonusTile()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {

                            let bonusType = tileComp.getTileType();
                            if(bonusType === "rocket_horizontal") {
                                if(this.checkRocketHorizontalPattern(tiles, statuses, candRow, candCol)) {
                                    this.fieldComp.onTileClick(tile);

                                    return true;
                                }
                            }
                            else if(bonusType === "rocket_vertical") {
                                if(this.checkRocketVerticalPattern(tiles, statuses, candCol, candRow)) {
                                    this.fieldComp.onTileClick(tile);

                                    return true;
                                }
                            }
                            else if(bonusType === "bomb") {
                                if(this.checkBombPattern(tiles, statuses, candRow, candCol)) {
                                    this.fieldComp.onTileClick(tile);

                                    return true;
                                }
                            }
                        }
                    }
                }
            }
        }

        return false;
    }

    checkRocketHorizontalPattern( tiles: Node[][], statuses: Node[][], row: number, rocketCol: number): boolean {
        for(let col = 0; col < tiles[row].length; col++) {

            if(col === rocketCol) continue;

            const tile = tiles[row][col];
            const status = statuses[row]?.[col];

            if(tile?.isValid) {
                const tileComp = tile.getComponent(TileBase);

                if( tileComp?.isSpecialTile() || tileComp?.isBonusTile() ) {
                    return true;
                }
            }

            if(status?.isValid) {
                return true;
            }
        }

        return false;
    }

    checkRocketVerticalPattern( tiles: Node[][], statuses: Node[][], col: number, rocketRow: number): boolean {
        for(let row = 0; row < tiles.length; row++) {

            if(row === rocketRow) continue;

            const tile = tiles[row]?.[col];
            const status = statuses[row]?.[col];

            if(tile?.isValid) {
                const tileComp = tile.getComponent(TileBase);

                if( tileComp?.isSpecialTile() || tileComp?.isBonusTile() ) {
                    return true;
                }
            }

            if(status?.isValid) {
                return true;
            }
        }

        return false;
    }

    checkBombPattern(
        tiles: Node[][],
        statuses: Node[][],
        row: number,
        col: number
    ): boolean {

        for(let i = row - 1; i <= row + 1; i++) {
            for(let j = col - 1; j <= col + 1; j++) {

                if(
                    i < 0 ||
                    i >= tiles.length ||
                    j < 0 ||
                    j >= tiles[i].length
                ) {
                    continue;
                }

                if(i === row && j === col) {
                    continue;
                }

                const tile = tiles[i][j];
                const status = statuses[i]?.[j];

                if(tile?.isValid) {
                    const tileComp = tile.getComponent(TileBase);

                    if(
                        tileComp?.isSpecialTile() ||
                        tileComp?.isBonusTile()
                    ) {
                        return true;
                    }
                }

                if(status?.isValid) {
                    return true;
                }
            }
        }

        return false;
    }

    private checkBestCommonMatch(
        tiles: Node[][],
        statuses: Node[][],
        minMatches: number = 2
    ): boolean {

        let bestTile: Node | null = null;
        let bestScore = -Infinity;

        const directions = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ];

        for(let row = 0; row < tiles.length; row++) {
            for(let col = 0; col < tiles[row].length; col++) {

                const tile = tiles[row][col];

                if(!tile?.isValid) continue;

                const tileComp = tile.getComponent(TileBase);

                if(!tileComp?.isCommonTile()) continue;

                if(!this.fieldComp.isInteractionAvailable(
                    row,
                    col
                )) {
                    continue;
                }

                const matches = tileComp.getMatches(
                    tiles,
                    statuses,
                    false
                );

                if(matches.length < minMatches) continue;

                const matchSize = matches.length;

                let bonusScore = 0;

                if(matchSize >= 9) {
                    bonusScore = 10000;
                }
                else if(matchSize >= 7) {
                    bonusScore = 5000;
                }
                else if(matchSize >= 5) {
                    bonusScore = 2000;
                }

                const adjacentSpecials = new Set<Node>();
                const affectedStatuses = new Set<Node>();

                let directGoals = 0;

                for(const matchedTile of matches) {

                    if(!matchedTile?.isValid) continue;

                    const matchedComp =
                        matchedTile.getComponent(TileBase);

                    if(!matchedComp) continue;

                    const r = matchedComp.getRow();
                    const c = matchedComp.getCol();

                    const status = statuses[r]?.[c];

                    if(status?.isValid) {
                        affectedStatuses.add(status);
                    }

                    if(this.goals.includes(
                        matchedComp.getTileType()
                    )) {
                        directGoals++;
                    }

                    for(const [dr, dc] of directions) {

                        const neighbour =
                            tiles[r + dr]?.[c + dc];

                        if(!neighbour?.isValid) continue;

                        const neighbourComp =
                            neighbour.getComponent(TileBase);

                        if(neighbourComp?.isSpecialTile()) {
                            const type = neighbourComp.getTileType();

                            const bonusOnly = type === 'hive' || type === 'big_hive' || type === 'box_iron';

                            if(!bonusOnly) {
                                adjacentSpecials.add(neighbour);
                            }
                        }
                    }
                }

                let comboPotential = 0;

                if(matchSize >= 5) {
                    for(const [dr, dc] of directions) {

                        const neighbour =
                            tiles[row + dr]?.[col + dc];

                        if(!neighbour?.isValid) continue;

                        const comp = neighbour.getComponent(TileBase);

                        if(!comp?.isBonusTile() || comp.isTileActivated() || matches.includes(neighbour)) {
                            continue;
                        }

                        if(!this.fieldComp.isInteractionAvailable( comp.getRow(), comp.getCol() )) {
                            continue;
                        }

                        const type = comp.getTileType();

                        const isDisco =
                            type === 'multi' ||
                            type === 'super' ||
                            type === 'discoball' ||
                            this.availableColors.includes(type);

                        let value = 1500;

                        if(matchSize >= 9 && isDisco) {
                            value = 6000;
                        }
                        else if(matchSize >= 9 || isDisco) {
                            value = 4500;
                        }

                        comboPotential = Math.max(
                            comboPotential,
                            value
                        );
                    }
                }

                const bottomScore = (tiles.length - 1 - row) * 25;

                const score =
                    bonusScore +
                    comboPotential +
                    matchSize * 20 +
                    adjacentSpecials.size * 35 +
                    affectedStatuses.size * 35 +
                    directGoals * 50 +
                    bottomScore;

                if(score > bestScore) {
                    bestScore = score;
                    bestTile = tile;
                }
            }
        }

        if(!bestTile?.isValid) return false;

        this.fieldComp.onTileClick(bestTile);

        return true;
    }

    checkCommonTiles(tiles: Node[][], statuses: Node[][]): boolean {
        let maximalCommonMatch = 1;
        let choosenCommonTile = null;

        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isCommonTile()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                            let matches = tileComp.getMatches(tiles, statuses);
                            if(matches.length > maximalCommonMatch) {
                                maximalCommonMatch = matches.length;

                                choosenCommonTile = tile;
                            }
                        }
                    }
                }
            }
        }

        if(choosenCommonTile !== null) {
            this.fieldComp.onTileClick(choosenCommonTile);

            return true;
        }

        return false;
    }


    checkAbsolutePrioritySpecTiles(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isSpecialTile()) {
                        let tileType = tileComp.getTileType();

                        if(tileType === "shell" || tileType === "mole") {
                            if(tileComp.getStrength() === 1) {
                                if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                    return true;
                                }
                            }
                        }
                        else if(tileType === "duck_tier") {
                            if(tileComp.getStrength() < 4) {
                                if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                    return true;
                                }
                            }
                        }
                        else if(tileType === "small_safe" || tileType === "small_safe_open") {
                            if(tileComp.getCustomParameter() === 0) {
                                if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                    return true;
                                }
                            }
                        }
                        else if(tileType === "jelly") {
                            if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                    }
                }
            }
        }

        return false;
    }


    checkPrioritySpecTiles(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isSpecialTile()) {
                        let tileType = tileComp.getTileType();

                        if(tileType === "pump" || tileType === "otter" || tileType === "frog") {
                            if(tileComp.getCustomParameter() > 0) {
                                if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                    return true;
                                }
                            }
                        }
                        else if(tileType === "soap" || tileType === "washing_machine" || tileType === "flower_pot") {
                            if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                                return true;
                            }
                        }
                    }
                }
            }
        }

        return false;
    }


    checkGoalCommonTiles(tiles: Node[][], statuses: Node[][]): boolean {
        let maximalCommonMatch = 1;
        let choosenCommonTile = null;

        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isCommonTile()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        let tileType = tileComp.getTileType();
                        if(this.goals.includes(tileType)) {
                            if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                                let matches = tileComp.getMatches(tiles, statuses);
                                if(matches.length > maximalCommonMatch) {
                                    maximalCommonMatch = matches.length;

                                    choosenCommonTile = tile;
                                }
                            }
                        }
                    }
                }
            }
        }

        if(choosenCommonTile !== null) {
            this.fieldComp.onTileClick(choosenCommonTile);

            return true;
        }

        return false;
    }


    checkStatuses(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                let status = statuses[row][col];
                if(status !== null && tile !== null) {
                    let statusComp = status.getComponent(StatusBase);
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isCommonTile()) {
                        if(this.fieldComp.isInteractionAvailable(row, col)) {
                            let matches = tileComp.getMatches(tiles, statuses);
                            if(matches.length > 1) {
                                this.fieldComp.onTileClick(tile);

                                return true;
                            }
                        }
                    }

                    if(tileComp.isCommonTile() || tileComp.isSpecialTile()) {
                        if(this.findAdjacentMatch(tiles, statuses, tileComp)) {
                            return true;
                        }
                        if(this.findCircleMatch_1(tiles, statuses, tileComp)) {
                            return true;
                        }
                        if(this.findCircleMatch_2(tiles, statuses, tileComp)) {
                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }


    checkBonusTilesLowPriority(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isBonusTile()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                            this.fieldComp.onTileClick(tile);
                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }


    checkComboBonus(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isBonusTile() && !tileComp.isTileActivated()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {

                            let adjTiles = tileComp.getAdjacentTiles(tiles);
                            for(let i = 0; i < adjTiles.length; i++) {
                                const adjTile = adjTiles[i];
                                if(adjTile?.isValid) {
                                    const adjTileComponent =
                                        adjTile.getComponent(TileBase);
                                    if(
                                        adjTileComponent?.isBonusTile() &&
                                        !adjTileComponent.isTileActivated() &&
                                        this.fieldComp.isInteractionAvailable(
                                            adjTileComponent.getRow(),
                                            adjTileComponent.getCol()
                                        )
                                    ) {
                                        this.fieldComp.onTileClick(tile);
                                        return true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        return false;
    }

    checkHighPriorityComboBonus(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isBonusTile() && !tileComp.isTileActivated()) {
                        let candRow = tileComp.getRow();
                        let candCol = tileComp.getCol();

                        let tileType = tileComp.getTileType();

                        if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {

                            if(this.availableColors.includes(tileType) || tileType === "multi" || tileType === "super") {
                                let adjTiles = tileComp.getAdjacentTiles(tiles);
                                for(let i = 0; i < adjTiles.length; i++) {
                                    const adjTile = adjTiles[i];
                                    if(adjTile?.isValid) {
                                        const adjTileComponent =
                                            adjTile.getComponent(TileBase);
                                        if(
                                            adjTileComponent?.isBonusTile() &&
                                            !adjTileComponent.isTileActivated() &&
                                            this.fieldComp.isInteractionAvailable(
                                                adjTileComponent.getRow(),
                                                adjTileComponent.getCol()
                                            )
                                        ) {
                                            this.fieldComp.onTileClick(tile);
                                            return true;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        return false;
    }


    checkSpecTiles_Circle_1(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isSpecialTile()) {
                        if(this.findCircleMatch_1(tiles, statuses, tileComp)) {
                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }


    findCircleMatch_1(tiles: Node[][], statuses: Node[][], tileComp: TileBase) {
        let clickCandidates = tileComp.getAdditionalTiles_1(tiles);

        for(let i = 0; i < clickCandidates.length; i++) {
            if(clickCandidates[i] !== null) {
                let candTileComp = clickCandidates[i].getComponent(TileBase);
                if(candTileComp.isCommonTile()) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > 1) {
                            this.fieldComp.onTileClick(clickCandidates[i]);

                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }


    checkSpecTiles_Circle_2(tiles: Node[][], statuses: Node[][]): boolean {
        for (let row = tiles.length - 1; row >= 0; row--) {
            for (let col = 0; col < tiles[row].length; col++) {

                let tile = tiles[row][col];
                if(tile !== null) {
                    let tileComp = tile.getComponent(TileBase);

                    if(tileComp.isSpecialTile()) {
                        if(this.findCircleMatch_2(tiles, statuses, tileComp)) {
                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }

    findCircleMatch_2(tiles: Node[][], statuses: Node[][], tileComp: TileBase) {
        let clickCandidates = tileComp.getAdditionalTiles_2(tiles);

        for(let i = 0; i < clickCandidates.length; i++) {
            if(clickCandidates[i] !== null) {
                let candTileComp = clickCandidates[i].getComponent(TileBase);
                if(candTileComp.isCommonTile()) {
                    let candRow = candTileComp.getRow();
                    let candCol = candTileComp.getCol();

                    if(this.fieldComp.isInteractionAvailable(candRow, candCol)) {
                        let matches = candTileComp.getMatches(tiles, statuses);
                        if(matches.length > 1) {
                            this.fieldComp.onTileClick(clickCandidates[i]);

                            return true;
                        }
                    }
                }
            }
        }

        return false;
    }

    private setQuietTestConsole() {
        if(this.restoreTestConsole) return;

        const originalLog = console.log;
        const originalWarn = console.warn;

        const quietLogTags = [
            '[UITILE SPINE DEBUG]',
            '[FIELD TILE CLICK]',
            '[ROCKET SPAWN COMPLETE]',
            '[ROCKET DESTROY]',
            '[ROCKET BEFORE SPAWN]',
            '[ROCKET ACTIVATION PATH]',
            '[ROCKET EXPLOSION OVERLAY]',
            '[BONUS POOL ACTIVATE]',
            '[DISCO SPINE LINE]',
            '[DISCO LINE ARRIVED]',
            '[PUMPKIN ANIMATION]'
        ];

        const quietWarnTags = [
            '[EXTRA HIT ROCKET]',
            '[TileCollectFx] interrupt:',
            '[BONUS COLLECT] Target visual aborted'
        ];

        const quietLog = (...args: any[]) => {

            const message = String(args[0] ?? '');

            if(quietLogTags.some(tag => message.includes(tag))) {
                return;
            }

            originalLog.apply(console, args);
        };

        const quietWarn = (...args: any[]) => {

            const message = String(args[0] ?? '');

            if(quietWarnTags.some(tag => message.includes(tag))) {

                if(this.testReport) {

                    const warnings =
                        this.testReport.suppressedWarnings ?? {};

                    const tag = quietWarnTags.find(
                        value => message.includes(value)
                    );

                    warnings[tag] = (warnings[tag] ?? 0) + 1;

                    this.testReport.suppressedWarnings = warnings;
                }

                return;
            }

            originalWarn.apply(console, args);
        };

        console.log = quietLog;
        console.warn = quietWarn;

        this.restoreTestConsole = () => {

            if(console.log === quietLog) {
                console.log = originalLog;
            }

            if(console.warn === quietWarn) {
                console.warn = originalWarn;
            }
        };
    }

    onDestroy() {
        this.unscheduleAllCallbacks();

        this.restoreTestConsole?.();
        this.restoreTestConsole = null;

        this.field?.off(
            "level_init",
            this.onTestLevelInit,
            this
        );
    }

    isActive(): boolean {
        return this.isBotActive;
    }
}


