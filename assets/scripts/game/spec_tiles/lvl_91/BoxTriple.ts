import { _decorator, Sprite, SpriteFrame } from 'cc';
import { Box } from '../lvl_21/Box';

const { ccclass, property } = _decorator;

@ccclass('BoxTriple')
export class BoxTriple extends Box {

    @property(Sprite)
    picture: Sprite = null;

    @property(SpriteFrame)
    hp3: SpriteFrame | null = null;

    @property(SpriteFrame)
    hp2: SpriteFrame | null = null;

    @property(SpriteFrame)
    hp1: SpriteFrame | null = null;


    init(row: number, col: number, tileType: string) {
        super.init(row, col, tileType);

        this.strength = 3;
        this.refresh();
    }


    protected onLayerDamaged(): void {
        this.playDamageSound();
        super.onLayerDamaged();
    }


    playDamageSound() {
        this.playSound(0);
    }
}
