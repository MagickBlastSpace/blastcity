import {
    _decorator,
    Component,
    Node,
    ProgressBar,
    Sprite,
    SpriteFrame,
    UITransform,
    Vec3,
    view,
    Widget,
} from 'cc';

const { ccclass, property } = _decorator;

@ccclass('UIPreloadAdaptivity')
export class UIPreloadAdaptivity extends Component {

    @property(Node)
    back: Node = null;

    @property(Node)
    frame: Node = null;

    @property(SpriteFrame)
    desktopBackground: SpriteFrame = null;

    @property(SpriteFrame)
    mobileBackground: SpriteFrame = null;

    @property
    desktopLogoTopRatio: number = 0.32;

    @property
    desktopTopPaddingRatio: number = 0.06;

    start() {
        this.updateLayout();
        view.on('canvas-resize', this.updateLayout, this);
    }

    onDestroy() {
        view.off('canvas-resize', this.updateLayout, this);
    }

    private updateLayout(): void {
        if (!this.back || !this.frame) return;

        const size = view.getVisibleSize();
        const width = size.width;
        const height = size.height;

        if (width <= 0 || height <= 0) return;

        const isPortrait = width / height < 1;

        const backgroundSprite = this.back.getComponent(Sprite);
        const backgroundTransform = this.back.getComponent(UITransform);

        if (!backgroundSprite || !backgroundTransform) return;

        const selectedBackground = isPortrait
            ? this.mobileBackground || this.desktopBackground
            : this.desktopBackground || this.mobileBackground;

        backgroundSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        if (selectedBackground) {
            backgroundSprite.spriteFrame = selectedBackground;
        }

        const backgroundWidget = this.back.getComponent(Widget);
        if (backgroundWidget) backgroundWidget.enabled = false;

        const frameWidget = this.frame.getComponent(Widget);
        if (frameWidget) frameWidget.enabled = false;

        const spriteFrame = backgroundSprite.spriteFrame;

        let backgroundOffsetY = 0;

        if (spriteFrame) {
            const imageWidth = spriteFrame.rect.width;
            const imageHeight = spriteFrame.rect.height;

            const scale = Math.max(
                width / imageWidth,
                height / imageHeight
            );

            const scaledWidth = imageWidth * scale;
            const scaledHeight = imageHeight * scale;

            backgroundTransform.setContentSize(
                scaledWidth,
                scaledHeight
            );

            if (!isPortrait) {
                const logoTopY =
                    scaledHeight * (0.5 - this.desktopLogoTopRatio);

                const desiredLogoTopY =
                    height / 2 -
                    height * this.desktopTopPaddingRatio;

                const maxOffsetY = Math.max(
                    0,
                    (scaledHeight - height) / 2
                );

                backgroundOffsetY = Math.max(
                    -maxOffsetY,
                    Math.min(
                        0,
                        desiredLogoTopY - logoTopY
                    )
                );
            }
        }

        this.back.setPosition(0, backgroundOffsetY, 0);
        this.back.setScale(1, 1, 1);

        const progress = this.frame.getComponentInChildren(ProgressBar);

        if (!progress?.barSprite) return;

        const progressNode = progress.node;
        const track = progressNode.getComponent(Sprite);
        const trackTransform = progressNode.getComponent(UITransform);
        const fill = progress.barSprite;
        const fillTransform = fill.node.getComponent(UITransform);

        if (
            !track?.spriteFrame ||
            !trackTransform ||
            !fill?.spriteFrame ||
            !fillTransform
        ) return;

        const progressWidget = progressNode.getComponent(Widget);
        if (progressWidget) progressWidget.enabled = false;

        const fillWidget = fill.node.getComponent(Widget);
        if (fillWidget) fillWidget.enabled = false;

        const barWidth = 440;

        const original = track.spriteFrame.originalSize;
        const barHeight = barWidth * original.height / original.width;

        track.type = Sprite.Type.SIMPLE;
        track.sizeMode = Sprite.SizeMode.CUSTOM;
        track.trim = false;

        progressNode.setPosition(Vec3.ZERO);
        progressNode.setScale(1, 1, 1);

        trackTransform.setAnchorPoint(0.5, 0.5);
        trackTransform.setContentSize(barWidth, barHeight);

        const currentProgress = progress.progress;

        fill.sizeMode = Sprite.SizeMode.CUSTOM;
        fill.type = Sprite.Type.FILLED;
        fill.fillType = Sprite.FillType.HORIZONTAL;
        fill.trim = true;

        progress.mode = ProgressBar.Mode.FILLED;
        progress.reverse = false;
        progress.totalLength = 1;

        const fillFrame = fill.spriteFrame;
        const fillOriginal = fillFrame.originalSize;
        const fillRect = fillFrame.rect;

        const sx = barWidth / fillOriginal.width;
        const sy = barHeight / fillOriginal.height;

        fillTransform.setAnchorPoint(0.5, 0.5);
        fillTransform.setContentSize(
            fillRect.width * sx,
            fillRect.height * sy
        );

        fill.node.setScale(1, 1, 1);
        fill.node.setPosition(
            fillFrame.offset.x * sx,
            fillFrame.offset.y * sy,
            0
        );

        fill.fillStart = 0;
        fill.fillRange = currentProgress;
        progress.progress = currentProgress;

        const animation = progressNode.getChildByName('Animation');

        if (animation) {
            animation.setPosition(Vec3.ZERO);
            animation.setScale(1, 1, 1);

            animation.children.forEach((starNode, index) => {
                const starSprite = starNode.getComponent(Sprite);
                const starTransform = starNode.getComponent(UITransform);

                if (!starSprite?.spriteFrame || !starTransform) return;

                const widget = starNode.getComponent(Widget);
                if (widget) widget.enabled = false;

                const starRect = starSprite.spriteFrame.rect;

                starSprite.type = Sprite.Type.SIMPLE;
                starSprite.sizeMode = Sprite.SizeMode.CUSTOM;
                starSprite.trim = true;

                starTransform.setAnchorPoint(0.5, 0.5);
                starTransform.setContentSize(
                    80,
                    80 * starRect.height / starRect.width
                );

                starNode.setScale(1, 1, 1);
                starNode.setPosition(
                    (index - 1) * 160,
                    barHeight / 2 + 55,
                    0
                );
            });
        }

        const targetWidth = isPortrait
            ? width * 0.61
            : Math.min(width * 0.23, height * 0.46);

        const frameScale = targetWidth / barWidth;

        this.frame.setScale(frameScale, frameScale, 1);

        this.frame.setPosition(
            0,
            -height * 0.40,
            0
        );
    }
}
