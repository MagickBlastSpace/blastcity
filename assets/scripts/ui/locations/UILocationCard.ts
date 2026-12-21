import { _decorator, Component, Label, Sprite, SpriteFrame, Node, UITransform, Mask, UIOpacity } from 'cc';
import { Localization } from '../../utils/Localization';

const { ccclass, property } = _decorator;

@ccclass('UILocationCard')
export class UILocationCard extends Component {
    @property(Sprite)
    locationImage: Sprite = null;

    @property(Label)
    chapterLabel: Label = null;

    @property(Label)
    levelsLabel: Label = null;

    private previewMask: Node | null = null;
    private previewWidth = 0;
    private previewHeight = 0;
    private leagueRays: Node | null = null;
    private leagueGlow: UIOpacity | null = null;
    private glowTime = 0;


    private ribbonArcSource: Label | null = null;
    private ribbonArcText = '';

    private refreshRibbonArc(): void {
        const source = this.node.getChildByName('LocationTitle')?.getComponent(Label)
            ?? (this.node.getChildByName('LeagueRays') ? this.chapterLabel : null);
        if (!source || !source.string) return;

        const old = source.node.getChildByName('RibbonArc');
        if (old && this.ribbonArcText === source.string && this.ribbonArcSource === source) return;
        if (old) {
            old.removeFromParent();
            old.destroy();
        }

        const text = source.string;
        const chars = Array.from(text);
        // Browser uses the actual system font metrics. Native builds also
        // work, with deterministic proportional glyph-width estimates.
        let context: CanvasRenderingContext2D | null = null;
        try {
            if (typeof document !== 'undefined') {
                context = document.createElement('canvas').getContext('2d');
            }
        } catch { context = null; }
        const originalSize = source.fontSize;
        if (context) {
            context.font = (source.isBold ? 'bold ' : '') + originalSize + 'px ' + source.fontFamily;
        }
        const estimate = (ch: string): number => {
            if (ch === ' ') return 0.30;
            if ('ШЩЖЮФЫМWШщжюфымw'.includes(ch)) return 0.88;
            if ('IilІі!.,:;|'.includes(ch)) return 0.31;
            if ('гтrft'.includes(ch)) return 0.46;
            if ('УДЛАДОЗХКНПЦЯRABCDGHKNOPQSTUVXYZ'.includes(ch)) return 0.72;
            if ('0123456789'.includes(ch)) return 0.56;
            return 0.58;
        };
        const widths = chars.map(ch =>
            Math.max(1, context?.measureText(ch).width ?? originalSize * estimate(ch))
        );
        const tracking = 1.5;
        const fullWidth = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
        const scale = Math.min(1, 745 / Math.max(1, fullWidth));
        const fontSize = Math.max(1, Math.floor(originalSize * scale));
        const actualScale = fontSize / originalSize;
        let pen = -fullWidth * actualScale / 2;

        const group = new Node('RibbonArc');
        group.layer = source.node.layer;
        group.setParent(source.node);
        group.addComponent(UITransform);
        for (let i = 0; i < chars.length; i++) {
            const width = widths[i] * actualScale;
            const x = pen + width / 2;
            pen += width + tracking * actualScale;
            if (/\s/.test(chars[i])) continue;

            const glyph = new Node('RibbonLetter' + i);
            glyph.layer = group.layer;
            glyph.setParent(group);
            // Common curve for short and long titles; the ribbon is
            // highest in the middle and gradually slopes at the sides.
            const curve = 3200;
            glyph.setPosition(x, 5 - x * x / curve, 0);
            glyph.setRotationFromEuler(0, 0, Math.atan(-2 * x / curve) * 180 / Math.PI);
            glyph.addComponent(UITransform).setContentSize(fontSize * 2, fontSize * 1.5);
            const label = glyph.addComponent(Label);
            label.font = source.font;
            label.isSystemFontUsed = source.isSystemFontUsed;
            label.fontFamily = source.fontFamily;
            label.fontSize = fontSize;
            label.lineHeight = Math.round(fontSize * 1.14);
            label.horizontalAlign = source.horizontalAlign;
            label.verticalAlign = source.verticalAlign;
            label.isBold = source.isBold;
            label.overflow = Label.Overflow.NONE;
            label.enableWrapText = false;
            label.color = source.color;
            label.enableOutline = source.enableOutline;
            label.outlineColor = source.outlineColor;
            label.outlineWidth = source.outlineWidth;
            label.string = chars[i];
        }
        source.enabled = false;
        this.ribbonArcSource = source;
        this.ribbonArcText = text;
    }

    onLoad() {
        this.fitPreview();
        this.refreshRibbonArc();
        this.leagueRays = this.node.getChildByName('LeagueRays');
        const glow = this.node.getChildByName('LeagueGlow');
        if (glow) {
            this.leagueGlow = glow.getComponent(UIOpacity) ?? glow.addComponent(UIOpacity);
        }
    }

    update(dt: number) {
        if (this.ribbonArcSource && this.ribbonArcSource.string !== this.ribbonArcText) {
            this.refreshRibbonArc();
        }
        if (this.leagueRays) this.leagueRays.angle = (this.leagueRays.angle + dt * 8) % 360;
        if (this.leagueGlow) {
            this.glowTime += dt;
            this.leagueGlow.opacity = Math.round(160 + 65 * Math.sin(this.glowTime * 2));
        }
    }

    // Crop only the image, never the decorative frame or text. Keep the
    // original aspect ratio of both portrait cards and legacy landscapes.
    private fitPreview() {
        const image = this.locationImage;
        const transform = image?.node.getComponent(UITransform);
        if (!image || !transform) return;
        if (!this.previewMask) {
            this.previewWidth = transform.width;
            this.previewHeight = transform.height;
            if (this.previewWidth <= 0 || this.previewHeight <= 0) return;
            const clip = new Node('PreviewClip');
            clip.layer = image.node.layer;
            clip.setParent(this.node);
            clip.setSiblingIndex(image.node.getSiblingIndex());
            clip.setPosition(image.node.position);
            clip.addComponent(UITransform).setContentSize(this.previewWidth, this.previewHeight);
            clip.addComponent(Mask); // default rectangular graphics mask
            image.node.setParent(clip);
            image.node.setPosition(0, 0, 0);
            this.previewMask = clip;
        }
        const rect = image.spriteFrame?.rect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        const scale = Math.max(this.previewWidth / rect.width, this.previewHeight / rect.height);
        image.sizeMode = Sprite.SizeMode.CUSTOM;
        transform.setContentSize(rect.width * scale, rect.height * scale);
    }

    setup(chapterNumber: number, startLevel: number, endLevel: number, spriteFrame: SpriteFrame | null) {
        if (this.locationImage && spriteFrame) this.locationImage.spriteFrame = spriteFrame;
        this.fitPreview();
        const tr = Localization.instance;
        const chapter = tr.getLabelByKey("locations.chapter") + " " + chapterNumber;
        const titleLabel = this.node.getChildByName('LocationTitle')?.getComponent(Label);
        const titleKey = "locations.chapterNames." + chapterNumber;
        const hasName = chapterNumber === 3;
        const title = hasName ? tr.getLabelByKey(titleKey) : chapter;
        if (this.chapterLabel) {
            this.chapterLabel.string = chapter;
            this.chapterLabel.node.active = !titleLabel || hasName;
        }
        if (titleLabel) titleLabel.string = hasName ? title : chapter;
        this.refreshRibbonArc();
        if (this.levelsLabel) {
            this.levelsLabel.string = tr.getLabelByKey("locations.levels") + " " + startLevel + "–" + endLevel;
        }
    }
}
