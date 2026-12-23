import { _decorator, Component, instantiate, isValid, Node, Prefab, Vec3 } from 'cc';
import { UIDiscoballLine } from './UIDiscoballLine';

const { ccclass, property } = _decorator;

@ccclass('UIDiscoballLineRenderer')
export class UIDiscoballLineRenderer extends Component {

    @property(Prefab)
    linePrefab: Prefab = null;

    private linesSpawned: Node[] = [];

    private lineSkins = new WeakMap<Node, string>();
    private lineOwners = new WeakMap<Node, Node>();

    onDisable(): void {
        for(const lineNode of this.linesSpawned) {
            if(lineNode?.isValid) lineNode.destroy();
        }
        this.linesSpawned = [];
    }

    renderDiscoballLine(
        startPos: Vec3,
        endPos: Vec3,
        skinName: string = 'blue',
        animationName: 'light_color_1' | 'light_color_2' = 'light_color_1',
        onFinished?: (reached: boolean) => void,
        fadeAfterImpact?: number,
        onCloseReady?: (close: () => void) => void,
        owner?: Node
    ): void {
        if(!this.linePrefab || !isValid(this, true) || !isValid(this.node, true) || !this.node.activeInHierarchy) {
            console.warn('[DISCO LINE] Line prefab or renderer unavailable');
            onFinished?.(false);
            return;
        }

        let lineNode: Node | null = null;
        let notified = false;
        const notify = (reached: boolean) => {
            if(notified) return;
            notified = true;
            onFinished?.(reached);
        };

        try {
            lineNode = instantiate(this.linePrefab);
            this.node.addChild(lineNode);
            this.linesSpawned.push(lineNode);
            this.lineSkins.set(lineNode, skinName);
            if(owner) this.lineOwners.set(lineNode, owner);

            const lineComponent = lineNode.getComponent(UIDiscoballLine);
            if(!lineComponent) {
                console.warn('[DISCO LINE] UIDiscoballLine missing');
                lineNode.destroy();
                notify(false);
                return;
            }

            lineComponent.setLinePositions(startPos, endPos, skinName, animationName, reached => {
                if(isValid(this, true)) {
                    this.linesSpawned = this.linesSpawned.filter(node => node !== lineNode && isValid(node, true));
                }
                notify(reached);
            }, fadeAfterImpact);
            onCloseReady?.(() => lineComponent.closeAtImpact());
        } catch(error) {
            console.error('[DISCO LINE] Spawn failed:', error);
            if(lineNode?.isValid) lineNode.destroy();
            notify(false);
        }
    }

    getMaxLineDuration(): number {
        const defaultDuration = 2.0333;

        try {
            const prefabNode = this.linePrefab?.data;

            const spine = prefabNode ?.getComponent(UIDiscoballLine) ?.lineSpine;

            if (!spine || !spine.skeletonData) {return defaultDuration;}

            const first = spine.findAnimation('light_color_1')?.duration ?? 0;

            const second = spine.findAnimation('light_color_2')?.duration ?? 0;

            return Math.max(defaultDuration, first, second);

        } catch (error) {
            return defaultDuration;
        }
    }

    clearWhiteLines(): void {
        const whiteLines = this.linesSpawned.filter(
            lineNode => this.lineSkins.get(lineNode) === 'white'
        );

        this.linesSpawned = this.linesSpawned.filter(
            lineNode =>
                isValid(lineNode, true) &&
                !whiteLines.includes(lineNode)
        );

        for (const lineNode of whiteLines) {
            if (!isValid(lineNode, true)) continue;

            lineNode.active = false;
            lineNode.destroy();
        }

        console.log('[DISCO DUO] White lines cleared', {
            count: whiteLines.length
        });
    }

    clear(owner?: Node): void {
        if(!owner) {
            this.linesSpawned = this.linesSpawned.filter(lineNode => isValid(lineNode, true));
            return;
        }
        // Only this sequence; other balls may still have outstanding hits.
        const stale = this.linesSpawned.filter(node => this.lineOwners.get(node) === owner);
        this.linesSpawned = this.linesSpawned.filter(node =>
            isValid(node, true) && this.lineOwners.get(node) !== owner);
        for(const node of stale) {
            if(!isValid(node, true)) continue;
            const line = node.getComponent(UIDiscoballLine);
            if(line) line.discard();
            else {
                node.active = false;
                node.destroy();
            }
        }
    }
}
