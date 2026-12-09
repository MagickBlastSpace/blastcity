import { _decorator } from 'cc';
import { Box } from '../lvl_21/Box';

const { ccclass } = _decorator;

@ccclass('BoxRed')
export class BoxRed extends Box {

    getDamage(damageType: string) {
        if(damageType !== 'bonus' && damageType !== 'red') return;

        super.getDamage(damageType);
    }

    startDestroyConsequences() {
        this.node.emit('goal', 'colored_box');
        this.playBoxDestroyAnimation();
    }
}
