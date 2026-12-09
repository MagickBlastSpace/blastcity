/** v1.1: exact checkpoint predicates, adapted settled-turn statistics and frozen color ranks. No Cocos dependency. */
export type DynamicTarget = { sourceType: string; goalId: string | null; threshold: number; sourceTotal?: number; adaptedTotal?: number };
export type DynamicRule = { moveCount: number; priority: number; variant: number; name: string; targets: DynamicTarget[] };
export type GroupRatioRow = { moveCount: number; priority: number; variant: number; name: string; ratios: number[] };
export type DynamicGroup = { id: string; weight: number; useForDrop: boolean; cols: number[]; items: string[]; ratios: GroupRatioRow[] };
export type DynamicSpawnData = { version: 2; runtime?: DynamicRuntime; initialMoves: number; rules: DynamicRule[]; groups: DynamicGroup[] };
export type DynamicContext = { movesPerformed: number; goals: ReadonlyArray<{id:string;count:number}>; colorCounts: Readonly<Record<string,number>>; solidCount: number; specialCount: number; uselessMoveCount: number };
export type DynamicRuntime = { lastMove: number; uselessMoveCount: number; activeKey: string | null; colorCounts: Record<string,number>; disabled: boolean };
export type CheckpointResult = { move: number; checkpoint: boolean; rule: DynamicRule | null; activeRule: DynamicRule | null };
export function evaluateTarget(t: DynamicTarget, ctx: DynamicContext): boolean {
    if(t.sourceType === 'Solid') return ctx.solidCount < t.threshold;
    if(t.sourceType === 'Special') return ctx.specialCount < t.threshold;
    if(t.sourceType === 'Useless') return ctx.uselessMoveCount > t.threshold;
    if(!t.goalId) return false;
    const goal = ctx.goals.find(g => g.id === t.goalId);
    if(!goal) return false;
    // Soda adaptation: compare remaining fraction in source units, without rounding.
    if(t.sourceTotal !== undefined && t.adaptedTotal !== undefined)
        return goal.count * t.sourceTotal > t.threshold * t.adaptedTotal;
    return goal.count > t.threshold;
}
const COLORS = ['yellow','red','blue','green','purple'];
const integer = (v: any) => Number.isSafeInteger(v);
const check = (v: any, msg: string) => {if(!v) throw new Error('[DYNAMIC SPAWN] '+msg);};
const key = (r: {moveCount:number;priority:number;variant:number;name:string}) => JSON.stringify([r.moveCount,r.priority,r.variant,r.name]);
export function parseDynamicSpawn(raw: unknown): DynamicSpawnData | null {
    if(raw == null) return null;
    // Old v1.0 saves lack history. Keep them playable in static mode.
    if((raw as any).version === 1) return null;
    const d = raw as DynamicSpawnData;
    check(d.version===2 && integer(d.initialMoves) && d.initialMoves>0 && Array.isArray(d.rules) && d.rules.length>0 && d.rules.length<=1000 && Array.isArray(d.groups) && d.groups.length>0 && d.groups.length<=11,'invalid config');
    const validRow=(r: any) => r && integer(r.moveCount) && r.moveCount<0 && d.initialMoves+r.moveCount>=0 && integer(r.priority) && r.priority>=0 && r.variant===1 && r.name==='default';
    const keys=new Set<string>();
    for(const r of d.rules){check(validRow(r)&&Array.isArray(r.targets)&&r.targets.length>0&&r.targets.every(t=>t&&typeof t.sourceType==='string'&&(t.goalId===null||typeof t.goalId==='string')&&integer(t.threshold)&&t.threshold>=0&&(['Solid','Special','Useless'].includes(t.sourceType)?t.goalId===null:!!t.goalId)&&(t.sourceType==='Soda'?integer(t.sourceTotal)&&t.sourceTotal!>0&&integer(t.adaptedTotal)&&t.adaptedTotal!>0:t.sourceTotal===undefined&&t.adaptedTotal===undefined)),'invalid rule');check(!keys.has(key(r)),'duplicate rule');keys.add(key(r));}
    const matched=new Set<string>(), ids=new Set<string>();
    for(const g of d.groups){
        check(g&&typeof g.id==='string'&&!ids.has(g.id)&&integer(g.weight)&&g.weight>=0&&g.weight<=100&&typeof g.useForDrop==='boolean'&&Array.isArray(g.cols)&&g.cols.every(c=>integer(c)&&c>=0&&c<9)&&Array.isArray(g.items)&&g.items.length>0&&g.items.length<=10000&&g.items.every(i=>typeof i==='string'&&i.length>0)&&Array.isArray(g.ratios),'invalid group');ids.add(g.id);
        const groupKeys=new Set<string>();
        for(const r of g.ratios){check(validRow(r)&&keys.has(key(r))&&!groupKeys.has(key(r))&&Array.isArray(r.ratios)&&r.ratios.length===new Set(g.items).size&&g.items.every(i=>COLORS.includes(i))&&r.ratios.every(w=>integer(w)&&w>0),'invalid ratio row');groupKeys.add(key(r));matched.add(key(r));}
    }
    check(matched.size===keys.size,'rule without ratio row');
    if(d.runtime !== undefined){
        const r=d.runtime;
        check(r&&integer(r.lastMove)&&r.lastMove>=-1&&integer(r.uselessMoveCount)&&r.uselessMoveCount>=0&&r.uselessMoveCount<=Math.max(0,r.lastMove)&&typeof r.disabled==='boolean'&&(r.activeKey===null||typeof r.activeKey==='string'&&keys.has(r.activeKey))&&r.colorCounts&&typeof r.colorCounts==='object'&&!Array.isArray(r.colorCounts)&&Object.keys(r.colorCounts).every(c=>COLORS.includes(c)&&integer(r.colorCounts[c])&&r.colorCounts[c]>=0),'invalid runtime');
        check(r.activeKey===null||d.rules.some(rule=>key(rule)===r.activeKey&&d.initialMoves+rule.moveCount<=r.lastMove),'active rule from future');
        check(!r.disabled||r.activeKey===null,'disabled runtime with active rule');
    }
    return JSON.parse(JSON.stringify(d)) as DynamicSpawnData;
}
export class DynamicSpawnController {
    private data: DynamicSpawnData | null = null;
    private runtime: DynamicRuntime = this.emptyRuntime();
    private emptyRuntime(): DynamicRuntime {return {lastMove:-1,uselessMoveCount:0,activeKey:null,colorCounts:{},disabled:false};}
    init(data: DynamicSpawnData | null, remainingMoves?: number): void {
        this.data=parseDynamicSpawn(data);
        this.runtime=this.data?.runtime ?? this.emptyRuntime();
        if(this.data && this.runtime.lastMove===-1 && remainingMoves!==undefined && remainingMoves!==this.data.initialMoves) this.disable();
    }
    hasConfig(): boolean {return !!this.data;}
    isEnabled(): boolean {return !!this.data&&!this.runtime.disabled;}
    getRuntime(): DynamicRuntime {return JSON.parse(JSON.stringify(this.runtime));}
    getSnapshot(unsafeSave=false): DynamicSpawnData | null {
        if(!this.data) return null;
        const runtime=this.getRuntime();
        if(unsafeSave){runtime.disabled=true;runtime.activeKey=null;}
        return parseDynamicSpawn({...this.data,runtime});
    }
    disable(): void {this.runtime.disabled=true;this.runtime.activeKey=null;}
    getActiveRule(): DynamicRule | null {return this.data?.rules.find(r=>key(r)===this.runtime.activeKey)??null;}
    selectRule(ctx: DynamicContext): DynamicRule | null {
        const d=this.data;
        if(!d||!integer(ctx.movesPerformed)||ctx.movesPerformed<0)return null;
        return d.rules.filter(r=>d.initialMoves+r.moveCount===ctx.movesPerformed&&r.targets.every(t=>evaluateTarget(t,ctx))).sort((a,b)=>a.priority-b.priority)[0]??null;
    }
    /** Once per settled action. Zero is the initial board; useful is ignored at zero. */
    advance(ctx: Omit<DynamicContext,'uselessMoveCount'>, useful: boolean): CheckpointResult | null {
        const d=this.data;
        if(!d||this.runtime.disabled||ctx.movesPerformed===this.runtime.lastMove)return null;
        if(!integer(ctx.movesPerformed)||ctx.movesPerformed!==this.runtime.lastMove+1){this.disable();return null;}
        this.runtime.lastMove=ctx.movesPerformed;
        if(ctx.movesPerformed>0&&!useful)this.runtime.uselessMoveCount++;
        const checkpoint=d.rules.some(r=>d.initialMoves+r.moveCount===ctx.movesPerformed);
        if(!checkpoint)return {move:ctx.movesPerformed,checkpoint:false,rule:null,activeRule:this.getActiveRule()};
        const rule=this.selectRule({...ctx,uselessMoveCount:this.runtime.uselessMoveCount});
        this.runtime.activeKey=rule?key(rule):null;
        this.runtime.colorCounts=rule?{...ctx.colorCounts}:{};
        return {move:ctx.movesPerformed,checkpoint:true,rule,activeRule:rule};
    }
    /** Preserve each eligible group's static mass after ordinary Field pruning.
     * Reweight colors inside a matched group only, never its probability mass.
     * Null -> caller uses original static picker (no RNG consumed).
     */
    getDistribution(col:number, pool:readonly string[]): Array<{id:string;weight:number}> | null {
        const rule=this.getActiveRule(), d=this.data;
        if(!d||!rule||!pool.length)return null;
        const allowed=new Set(pool), out=new Map<string,number>(), baseline=new Map<string,number>();
        let adjusted=false;
        for(const g of d.groups){
            if(!g.useForDrop||g.weight<=0||(g.cols.length&&!g.cols.includes(col)))continue;
            const items=g.items.filter(i=>allowed.has(i));if(!items.length)continue;
            const mass=g.weight*items.length/g.items.length;
            for(const id of items)baseline.set(id,(baseline.get(id)??0)+mass/items.length);
            const row=g.ratios.find(r=>key(r)===key(rule));
            const unique=Array.from(new Set(items));
            if(row&&unique.length===row.ratios.length&&unique.every(i=>COLORS.includes(i))){
                // Experimental approximation: frequency ranking, original order breaks ties.
                unique.sort((a,b)=>(this.runtime.colorCounts[b]??0)-(this.runtime.colorCounts[a]??0)||g.items.indexOf(a)-g.items.indexOf(b));
                const total=row.ratios.reduce((a,b)=>a+b,0);
                unique.forEach((id,i)=>out.set(id,(out.get(id)??0)+mass*row.ratios[i]/total));adjusted=true;
            }else{
                for(const id of items)out.set(id,(out.get(id)??0)+mass/items.length);
            }
        }
        // If a pool was altered in another way, keep existing gameplay instead.
        if(!adjusted||out.size!==allowed.size||Array.from(allowed).some(id=>!out.has(id)))return null;
        const total=Array.from(baseline.values()).reduce((a,b)=>a+b,0);
        const counts=new Map<string,number>();
        for(const id of pool)counts.set(id,(counts.get(id)??0)+1);
        if(total<=0||Array.from(counts).some(([id,count])=>Math.abs((baseline.get(id)??0)/total-count/pool.length)>1e-8))return null;
        return Array.from(out,([id,weight])=>({id,weight}));
    }
    pick(col:number,pool:readonly string[],random:()=>number=Math.random):string|null {
        const dist=this.getDistribution(col,pool);if(!dist)return null;
        const v=random();check(Number.isFinite(v)&&v>=0&&v<1,'invalid RNG');
        let x=v*dist.reduce((n,e)=>n+e.weight,0);
        for(const e of dist){x-=e.weight;if(x<0)return e.id;}
        return dist[dist.length-1].id;
    }
}
