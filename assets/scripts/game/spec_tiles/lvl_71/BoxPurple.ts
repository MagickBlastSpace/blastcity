import { _decorator } from 'cc';
import { Box } from '../lvl_21/Box';

const { ccclass } = _decorator;

@ccclass('BoxPurple')
export class BoxPurple extends Box {

    getDamage(damageType: string) {
        if(damageType !== 'bonus' && damageType !== 'purple') return;

        super.getDamage(damageType);
    }

    startDestroyConsequences() {
        this.node.emit('goal', 'colored_box');
        this.playBoxDestroyAnimation();
    }
}
