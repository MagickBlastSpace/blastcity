import { _decorator } from 'cc';
import { Box } from '../lvl_21/Box';

const { ccclass } = _decorator;

@ccclass('BoxGreen')
export class BoxGreen extends Box {

    getDamage(damageType: string) {
        if(damageType !== 'bonus' && damageType !== 'green') return;

        super.getDamage(damageType);
    }

    startDestroyConsequences() {
        this.node.emit('goal', 'colored_box');
        this.playBoxDestroyAnimation();
    }
}
