import {
    _decorator,
    AssetManager,
    assetManager,
    EventMouse,
    instantiate,
    Node,
    Prefab,
    ScrollView,
    SpriteFrame,
    UITransform,
    Vec2,
    Vec3,
    Widget
} from 'cc';

import { UserData } from '../../data/UserData';
import { Chest } from '../../game/Chest';
import { UIFrameBase } from '../UIFrameBase';
import { UILocationCard } from './UILocationCard';

const { ccclass, property } = _decorator;

@ccclass('UILocationsFrame')
export class UILocationsFrame extends UIFrameBase {

    @property(ScrollView)
    scrollView: ScrollView = null;

    @property(Node)
    content: Node = null;

    @property(Prefab)
    unlockedCardPrefab: Prefab = null;

    @property(Prefab)
    lockedCardPrefab: Prefab = null;

    @property(Prefab)
    royalLeagueUnlockedCardPrefab: Prefab = null;

    @property(Prefab)
    royalLeagueLockedCardPrefab: Prefab = null;

    @property(Chest)
    chest: Chest = null;

    private cardsCreated = false;
    private cardsCreating = false;


    private cardNodes: Node[] = [];

    private currentCardScale = 1;
    private rowGap = 60;
    private topPadding = 60;
    private bottomPadding = 60;
    private viewportSignature = '';

    private bigGraphicsBundlePromise: Promise<AssetManager.Bundle> | null = null;

    private preloadPromise: Promise<void> | null = null;

    private preparePromise: Promise<void> | null = null;

    private locationSpriteFrames: (SpriteFrame | null)[] = [];

    private locationLoadPromises: (Promise<SpriteFrame | null> | null)[] = [];

    private boundResize: (() => void) | null = null;

    private lastDevMode: boolean | null = null;

    private lastStage: number | null = null;

    private lastRoyalLeagueUnlocked:
        boolean | null = null;

    onEnable() {
        this.viewportSignature = '';
        if (typeof window !== 'undefined') {
            this.boundResize = () => {
                this.scheduleOnce(() => {
                    this.updateCardsLayout();
                    this.scrollToCurrentLocation();
                }, 0);
            };

            window.addEventListener('resize', this.boundResize);
        }

        this.scrollView?.node.off(
            Node.EventType.MOUSE_WHEEL,
            this.onSagaMouseWheel,
            this
        );

        this.scrollView?.node.on(
            Node.EventType.MOUSE_WHEEL,
            this.onSagaMouseWheel,
            this
        );
    }

    onDisable() {
        if (this.boundResize && typeof window !== 'undefined') {
            window.removeEventListener('resize', this.boundResize);
        }

        this.boundResize = null;

        this.scrollView?.node.off(
            Node.EventType.MOUSE_WHEEL,
            this.onSagaMouseWheel,
            this
        );
    }

    show() {

        super.show();

        const isDevMode = UserData.instance?.isDevMode() ?? false;

        const currentStage = this.chest.getProgressStage();

        const royalLeagueUnlocked = true;

        // const royalLeagueUnlocked =
        //     isDevMode ||
        //     UserData.instance.getProgress() >=
        //         this.chest.getMainLocationsEndLevel();

        const stateChanged =
            (
                this.lastDevMode !== null &&
                this.lastDevMode !== isDevMode
            ) ||
            (
                this.lastStage !== null &&
                this.lastStage !== currentStage
            ) ||
            (
                this.lastRoyalLeagueUnlocked !== null &&
                this.lastRoyalLeagueUnlocked !==
                    royalLeagueUnlocked
            );

        if(stateChanged) {

            console.log(
                "[LOCATIONS] State changed, rebuilding cards",
                {
                    currentStage,
                    royalLeagueUnlocked,
                    isDevMode
                }
            );

            this.clearCards();
        }

        this.lastDevMode = isDevMode;

        this.lastStage = currentStage;

        this.lastRoyalLeagueUnlocked = royalLeagueUnlocked;

        if(!this.cardsCreated) {

            if(!this.cardsCreating) {
                void this.createCards();
            }

            return;
        }

        this.scheduleOnce(() => {

            this.updateCardsLayout();

            this.scrollToCurrentLocation();

        }, 0);
    }

    public prepareInBackground(): Promise<void> {

        if(this.preparePromise) {
            return this.preparePromise;
        }

        this.preparePromise = (async () => {
            console.log( "[LOCATIONS] Background preparation started" );

            await this.preloadAssets();

            if(
                !this.cardsCreated &&
                !this.cardsCreating
            ) {
                await this.createCards();
            }

            console.log( "[LOCATIONS] Background preparation finished" );
        })();

        return this.preparePromise;
    }

    // Use the real Cocos layout, not CSS window width. The navigation panel
    // determines the visible central column in both orientations.
    private refreshSagaViewport(): number {
        const root = this.node.getComponent(UITransform);
        const scroll = this.scrollView?.node;
        const viewport = this.scrollView?.view?.node;
        const background = this.node.getChildByName('Background');
        const header = this.node.getChildByName('Header');
        const nav = this.node.parent?.getChildByName('MainMenuButtonsPanel');
        const navTransform = nav?.getComponent(UITransform);
        if (!root || !scroll || !viewport || !header || root.width <= 0 || root.height <= 0) {
            return this.currentCardScale;
        }

        const top = root.height * (1 - root.anchorY);
        const rootBottom = -root.height * root.anchorY;
        let bottom = rootBottom;
        let width = root.width;
        let centerX = root.width * (0.5 - root.anchorX);

        if (navTransform && nav?.activeInHierarchy && navTransform.width > 0) {
            const navTopY = navTransform.height * (1 - navTransform.anchorY);
            const left = root.convertToNodeSpaceAR(navTransform.convertToWorldSpaceAR(
                new Vec3(-navTransform.width * navTransform.anchorX, navTopY, 0)
            ));
            const right = root.convertToNodeSpaceAR(navTransform.convertToWorldSpaceAR(
                new Vec3(navTransform.width * (1 - navTransform.anchorX), navTopY, 0)
            ));
            width = Math.min(root.width, Math.abs(right.x - left.x));
            centerX = (left.x + right.x) / 2;
            if (left.y > rootBottom && left.y < top - 300) bottom = left.y;
        }

        const usableHeight = Math.max(1, top - bottom);
        // 1500 is the card canvas height; 226 + 26 reserve the title.
        const scale = Math.max(0.01, Math.min(width * 0.94 / 1150, usableHeight * 0.97 / 1752));
        const headerHeight = 600 * 546 / 1446 * scale;
        const scrollTop = top - headerHeight - 14 * scale;
        
        const navBackground =
            this.node.parent?.getChildByName('MainBtnsFrame');

        const navBackgroundTransform =
            navBackground?.getComponent(UITransform);

        if (navBackgroundTransform && navBackground?.activeInHierarchy) {
            const edge = root.convertToNodeSpaceAR(
                navBackgroundTransform.convertToWorldSpaceAR(
                    new Vec3(
                        0,
                        navBackgroundTransform.height *
                            (1 - navBackgroundTransform.anchorY),
                        0
                    )
                )
            );

            if (edge.y >= rootBottom && edge.y < scrollTop) {
                bottom = edge.y;
            }
        }

        const scrollHeight = Math.max(1, scrollTop - bottom);


        const place = (node: Node | null, x: number, y: number, w: number, h: number) => {
            if (!node) return;
            const widget = node.getComponent(Widget);
            if (widget) widget.enabled = false;
            node.getComponent(UITransform)?.setContentSize(w, h);
            node.setPosition(x, y, node.position.z);
        };
        place(background, centerX, (top + rootBottom) / 2, width, root.height);
        place(scroll, centerX, (scrollTop + bottom) / 2, width, scrollHeight);
        place(viewport, 0, 0, width, scrollHeight);
        header.setScale(scale, scale, 1);
        header.setPosition(centerX, top - headerHeight / 2 - 7 * scale, header.position.z);
        place(this.node.getChildByName('SagaHeaderShade'), centerX, scrollTop - 60 * scale, width, 120 * scale);
        place(this.node.getChildByName('SagaHeaderSeam'), centerX, scrollTop, width, 15 * scale);
        return scale;
    }

    lateUpdate() {
        const root = this.node.getComponent(UITransform);
        const nav = this.node.parent?.getChildByName('MainMenuButtonsPanel');
        const nt = nav?.getComponent(UITransform);
        if (!root) return;
        const signature = [
            root.width, root.height, nt?.width, nt?.height,
            nav?.position.x, nav?.position.y, nav?.scale.x, nav?.scale.y,
            nav?.activeInHierarchy
        ].join('|');
        if (signature === this.viewportSignature) return;
        this.viewportSignature = signature;
        this.updateCardsLayout();
        if (this.cardsCreated) this.scrollToCurrentLocation();
    }


    private async createCards() {

        this.cardsCreating = true;

        await this.preloadAssets();

        this.content.active = false;

        this.cardNodes.length = 0;

        const locationsCount = this.chest.getLocationCount();

        const currentLocation = this.chest.getProgressStage();

        const isDevMode = UserData.instance?.isDevMode() ?? false;

        console.log('[LOCATIONS PROGRESS AUDIT]', {
            gamepushProgress: UserData.instance.getProgress(),
            progressStage: currentLocation,
            displayedChapter: currentLocation + 1,
            savedChestStage: this.chest.getStage(),
            isDevMode
        });

        const cardsToLoad: {
            index: number;
            cardNode: Node;
            card: UILocationCard;
            startLevel: number;
            endLevel: number;
        }[] = [];

        for(
            let index = 0;
            index < locationsCount;
            index++
        ) {

            const isUnlocked = isDevMode || index <= currentLocation;

            const prefab =
                isUnlocked
                    ? this.unlockedCardPrefab
                    : this.lockedCardPrefab;

            const cardNode =
                instantiate(prefab);

            this.content.addChild(cardNode);
            this.cardNodes.push(cardNode);

            const card =
                cardNode.getComponent(UILocationCard);

            if(!card) {

                console.warn(
                    `[LOCATIONS] UILocationCard not found: ${index + 1}`
                );

                continue;
            }

            const startLevel =
                this.chest.getLocationStartLevel(
                    index
                );

            const endLevel =
                this.chest.getLocationEndLevel(
                    index
                );

            const spriteFrame =
                this.locationSpriteFrames[index];

            card.setup(index + 1, startLevel, endLevel, spriteFrame ?? null);
            if (!spriteFrame) {
                cardsToLoad.push({index, cardNode, card, startLevel, endLevel});
            }
        }

        const royalLeaguePrefab = this.royalLeagueUnlockedCardPrefab;

        // const royalLeagueUnlocked = isDevMode || UserData.instance.getProgress() >= this.chest.getMainLocationsEndLevel();

        // const royalLeaguePrefab = royalLeagueUnlocked ? this.royalLeagueUnlockedCardPrefab : this.royalLeagueLockedCardPrefab;

        if(royalLeaguePrefab) {

            const royalLeagueCard =
                instantiate(royalLeaguePrefab);

            this.content.addChild(
                royalLeagueCard
            );

            this.cardNodes.push(
                royalLeagueCard
            );
        }
        else {
            console.warn(
                "[LOCATIONS] Royal League card prefab is missing"
            );
        }

        this.updateCardsLayout();

        await this.loadCardImagesSequentially(
            cardsToLoad
        );

        this.cardsCreated = true;
        this.cardsCreating = false;

        this.content.active = true;

        this.scheduleOnce(() => {
            this.updateCardsLayout();
            this.scrollToCurrentLocation();
        }, 0);

    }

    private async loadCardImagesSequentially(
        items: {
            index: number;
            cardNode: Node;
            card: UILocationCard;
            startLevel: number;
            endLevel: number;
        }[]
    ) {

        for(const item of items) {

            try {

                const spriteFrame =
                    await this.ensureLocationImage(
                        item.index
                    );

                if(
                    !spriteFrame ||
                    !item.cardNode.isValid
                ) {
                    continue;
                }

                item.card.setup(
                    item.index + 1,
                    item.startLevel,
                    item.endLevel,
                    spriteFrame
                );

            }
            catch(error) {

                console.error(
                    `[LOCATIONS] Failed to load location ${item.index + 1}`,
                    error
                );
            }
        }
    }

    private async loadLocationImage(
        locationIndex: number
    ): Promise<SpriteFrame> {

        const bundle =
            await this.getBigGraphicsBundle();

        const number =
            locationIndex < 10
                ? `0${locationIndex}`
                : `${locationIndex}`;

        const legacyPath =
            `back${locationIndex}/spriteFrame`;

        // Р”Р»СЏ РЅРѕРІС‹С… Р»РѕРєР°С†РёР№ 1вЂ“7 РёСЃРїРѕР»СЊР·СѓРµРј С‚РѕР»СЊРєРѕ РѕР±Р»РµРіС‡С‘РЅРЅС‹Рµ РёР·РѕР±СЂР°Р¶РµРЅРёСЏ РєР°СЂС‚РѕС‡РµРє
        if(locationIndex <= 7) {

            const cardPath =
                `redesign/cards/location_${number}_card/spriteFrame`;

            try {

                return await new Promise<SpriteFrame>(
                    (resolve, reject) => {

                        bundle.load(
                            cardPath,
                            SpriteFrame,
                            (error, spriteFrame) => {

                                if(error) {
                                    reject(error);
                                    return;
                                }

                                resolve(spriteFrame);
                            }
                        );
                    }
                );
            }
            catch(error) {

                console.warn(
                    `[LOCATIONS] Card preview not found: ${cardPath}. Using legacy background.`,
                    error
                );
            }
        }

        // Р›РѕРєР°С†РёРё 8вЂ“19 РїРѕРєР° РёСЃРїРѕР»СЊР·СѓСЋС‚ СЃС‚Р°СЂС‹Рµ backN
        return await new Promise<SpriteFrame>(
            (resolve, reject) => {

                bundle.load(
                    legacyPath,
                    SpriteFrame,
                    (error, spriteFrame) => {

                        if(error) {
                            reject(error);
                            return;
                        }

                        resolve(spriteFrame);
                    }
                );
            }
        );
    }





    private scrollToCurrentLocation() {
        if (!this.scrollView?.view || !this.cardNodes.length) return;
        const viewTransform = this.scrollView.view.getComponent(UITransform);
        const contentTransform = this.content.getComponent(UITransform);
        const first = this.cardNodes[0].getComponent(UITransform);
        if (!viewTransform || !contentTransform || !first) return;
        const index = Math.max(0, Math.min(this.chest.getProgressStage(), this.cardNodes.length - 1));
        const cardHeight = first.height * this.currentCardScale;
        const center = this.topPadding + cardHeight / 2
            + (this.cardNodes.length - 1 - index) * (cardHeight + this.rowGap);
        const max = Math.max(0, contentTransform.height - viewTransform.height);
        const offset = Math.max(0, Math.min(max, center - viewTransform.height / 2));
        this.scrollView.stopAutoScroll();
        this.scrollView.scrollToOffset(new Vec2(0, offset), 0);
    }







    private updateCardsLayout() {
        const scale = this.refreshSagaViewport();
        if (!this.content || !this.scrollView?.view || !this.cardNodes.length) return;
        const first = this.cardNodes[0].getComponent(UITransform);
        const contentTransform = this.content.getComponent(UITransform);
        const viewTransform = this.scrollView.view.getComponent(UITransform);
        if (!first || !contentTransform || !viewTransform) return;
        const widget = this.content.getComponent(Widget);
        if (widget) widget.enabled = false;
        this.currentCardScale = scale;
        const cardHeight = first.height * scale;
        this.rowGap = 65 * scale;
        // A little more padding at both ends allows the first and last cards
        // to be centered in the viewport as well.
        this.topPadding = this.bottomPadding = Math.max(28 * scale, (viewTransform.height - cardHeight) / 2);
        for (let index = 0; index < this.cardNodes.length; index++) {
            const card = this.cardNodes[index];
            card.setScale(scale, scale, 1);
            card.setPosition(0, -this.topPadding - cardHeight / 2
                - (this.cardNodes.length - 1 - index) * (cardHeight + this.rowGap), 0);
        }
        const height = this.topPadding + this.bottomPadding + this.cardNodes.length * cardHeight
            + Math.max(0, this.cardNodes.length - 1) * this.rowGap;
        contentTransform.setContentSize(viewTransform.width, height);
        this.content.setPosition(0, this.content.position.y, this.content.position.z);
    }


    private getBigGraphicsBundle(): Promise<AssetManager.Bundle> {

        const loadedBundle =
            assetManager.getBundle('big_graphics');

        if(loadedBundle) {
            return Promise.resolve(loadedBundle);
        }

        if(this.bigGraphicsBundlePromise) {
            return this.bigGraphicsBundlePromise;
        }

        this.bigGraphicsBundlePromise =
            new Promise((resolve, reject) => {

                assetManager.loadBundle(
                    'big_graphics',
                    (error, bundle) => {

                        if(error) {
                            this.bigGraphicsBundlePromise = null;
                            reject(error);
                            return;
                        }

                        resolve(bundle);
                    }
                );
            });

        return this.bigGraphicsBundlePromise;
    }

    public preloadAssets(): Promise<void> {

        if(this.preloadPromise) {
            return this.preloadPromise;
        }

        this.preloadPromise =
            this.preloadLocationImagesInBackground();

        return this.preloadPromise;
    }


    private async preloadLocationImagesInBackground():
        Promise<void> {

        this.ensureLocationCacheSize();

        const currentStage = this.chest.getProgressStage();

        const locationsCount = this.chest.getLocationCount();

        const loadOrder: number[] = [];

        for(const stage of [ currentStage, currentStage - 1, currentStage + 1, currentStage - 2, currentStage + 2 ]) {
            if( stage >= 0 && stage < locationsCount && !loadOrder.includes(stage) ) {
                loadOrder.push(stage);
            }
        }

        for( let stage = 0; stage < locationsCount; stage++ ) {
            if(!loadOrder.includes(stage)) {
                loadOrder.push(stage);
            }
        }

        console.log(
            "[LOCATIONS PRELOAD] Background order:",
            loadOrder.map(
                stage => stage + 1
            )
        );

        for(const stage of loadOrder) {
            await this.ensureLocationImage(
                stage
            );
        }

        console.log(
            "[LOCATIONS PRELOAD] Background finished"
        );
    }

    public async getLocationSpriteFrame(
        stage: number
    ): Promise<SpriteFrame | null> {

        return await this.ensureLocationImage(
            stage
        );
    }

    private ensureLocationCacheSize() {

        const locationsCount =
            this.chest.getLocationCount();

        while(
            this.locationSpriteFrames.length <
            locationsCount
        ) {
            this.locationSpriteFrames.push(
                null
            );
        }

        while(
            this.locationLoadPromises.length <
            locationsCount
        ) {
            this.locationLoadPromises.push(
                null
            );
        }

        if(
            this.locationSpriteFrames.length >
            locationsCount
        ) {
            this.locationSpriteFrames.length =
                locationsCount;
        }

        if(
            this.locationLoadPromises.length >
            locationsCount
        ) {
            this.locationLoadPromises.length =
                locationsCount;
        }
    }


    private ensureLocationImage(
        stage: number
    ): Promise<SpriteFrame | null> {

        this.ensureLocationCacheSize();

        const locationsCount =
            this.chest.getLocationCount();

        if(
            stage < 0 ||
            stage >= locationsCount
        ) {
            return Promise.resolve(null);
        }

        const cached =
            this.locationSpriteFrames[stage];

        if(cached) {
            return Promise.resolve(cached);
        }

        const existingPromise =
            this.locationLoadPromises[stage];

        if(existingPromise) {
            return existingPromise;
        }

        const loadPromise =
            this.loadLocationImage(
                stage + 1
            )
                .then((spriteFrame) => {

                    this.locationSpriteFrames[stage] =
                        spriteFrame;

                    this.locationLoadPromises[stage] =
                        null;

                    return spriteFrame;
                })
                .catch((error) => {

                    this.locationLoadPromises[stage] =
                        null;

                    console.error(
                        `[LOCATIONS PRELOAD] ` +
                        `Failed location ${stage + 1}`,
                        error
                    );

                    return null;
                });

        this.locationLoadPromises[stage] =
            loadPromise;

        return loadPromise;
    }

    private onSagaMouseWheel(event: EventMouse) {
        if (!this.scrollView || !this.scrollView.node.activeInHierarchy) {
            return;
        }

        const wheelSpeed = 1.5;
        const wheelDelta = event.getScrollY();

        const currentOffset = this.scrollView.getScrollOffset();
        const maxOffset = this.scrollView.getMaxScrollOffset();

        const nextOffsetY = Math.max(
            0,
            Math.min(
                maxOffset.y,
                currentOffset.y - wheelDelta * wheelSpeed
            )
        );

        this.scrollView.scrollToOffset(
            new Vec2(currentOffset.x, nextOffsetY),
            0
        );
    }

    private clearCards() {

        for(const cardNode of this.cardNodes) {

            if(cardNode && cardNode.isValid) {
                cardNode.removeFromParent();
                cardNode.destroy();
            }
        }

        this.cardNodes.length = 0;

        this.cardsCreated = false;
        this.cardsCreating = false;
    }
}
