import type { PersonaTone } from './types';

function pick<T>(arr: T[], rand: () => number = Math.random): T {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

const QUOTES: Record<PersonaTone, string[]> = {
  cozy: [
    '慢慢来也没关系，今天哪怕完成一件小事也很棒。',
    '记得喝一口温水，伸个懒腰再继续出发吧。',
    '你正在一点点把普通日子过成闪闪发光的冒险。',
    '累了就歇五分钟，伙伴会一直在这里陪着你。',
  ],
  buddy: [
    '今日份经验包已空投，再划水 Boss 就要笑出声啦。',
    '先斩最烦的那一只任务怪，后面全是顺风局！',
    '别看手机了（嗯，看本 App 可以），开一局番茄钟？',
    '连胜条正在发光，今天别让它断在半路上。',
  ],
  system: [
    '[系统提示] 每日委托已刷新，请优先执行高优先级节点。',
    '[状态监测] 持续专注可显著提升 XP 获取与装备掉落概率。',
    '[日程同步] 当日时间轴已就绪，建议按序清空主线模块。',
    '[策略建议] 保持连续活跃以维持连胜倍率加成。',
  ],
};

const COMPLETE_MSG: Record<PersonaTone, string[]> = {
  cozy: ['做得真好！稳稳收下这份小奖励。', '太棒了，今天的你又进步了一点点。', '辛苦啦，继续保持这份温柔的节奏。'],
  buddy: ['漂亮！这一刀直接砍在 DDL 大动脉上！', '丝滑拿下！经验值狂飙中～', '你今天状态好得像开了外挂！'],
  system: ['[结算完成] 任务节点已核销，奖励已入账。', '[执行成功] 属性参数已上调。', '[目标达成] 进度已同步至本周讨伐面板。'],
};

const CRIT_MSG: Record<PersonaTone, string[]> = {
  cozy: ['惊喜暴击！好运悄悄站在你这边。', '额外掉落闪闪发光的奖励！'],
  buddy: ['暴击 x1.5！欧皇附体，快趁热再推一个！', '大爆！金币叮铃铃掉了一地！'],
  system: ['[暴击判定] 触发 1.5x 收益倍率。', '[稀有事件] 额外经验与金币已发放。'],
};

const PET_MSG: Record<PersonaTone, string[]> = {
  cozy: ['蹭蹭你的手心，今天也会顺顺利利的。', '呼噜呼噜～心情变得暖洋洋的。'],
  buddy: ['嘿嘿，别光撸我，旁边还有任务等着你呢！', '被摸到满血复活，我们现在就能冲！'],
  system: ['[互动记录] 伙伴心情值 +4，同步率提升。', '[响应反馈] 伙伴已进入高昂待命状态。'],
};

const FOCUS_DONE_MSG: Record<PersonaTone, string[]> = {
  cozy: ['安安静静专注完这一段，真为你开心。', '远征归来，记得站起来放松一下眼睛哦。'],
  buddy: [' Boss 挨了结结实实一闷棍！战利品拿到手软！', '硬核专注通关，摸鱼怪已经被打懵了！'],
  system: ['[副本通关] 专注计时完成，Boss 伤害与掉落已结算。', '[任务报告] 深度工作时段结束，建议进入短休。'],
};

const ABANDON_MSG: Record<PersonaTone, string[]> = {
  cozy: ['没关系，下次状态更好时再出发。HP 少了一点点，多歇会。', '偶尔中断很正常，记得照顾好自己。'],
  buddy: ['撤退啦？扣了点血，赶紧喘口气再回来报仇！', '策略性撤退！下次一定把这只 Boss 拿下。'],
  system: ['[远征中止] 已扣除少量生命值，状态已重置。', '[记录更新] 专注未满时长，未触发掉落。'],
};

export function getDailyQuote(tone: PersonaTone, seedIdx?: number): string {
  const list = QUOTES[tone];
  return list[Math.abs(seedIdx ?? 0) % list.length];
}

export function getCompleteMessage(tone: PersonaTone, crit: boolean, rand: () => number = Math.random): string {
  return crit ? pick(CRIT_MSG[tone], rand) : pick(COMPLETE_MSG[tone], rand);
}

export function getPetMessage(tone: PersonaTone, rand: () => number = Math.random): string {
  return pick(PET_MSG[tone], rand);
}

export function getFocusDoneMessage(tone: PersonaTone, rand: () => number = Math.random): string {
  return pick(FOCUS_DONE_MSG[tone], rand);
}

export function getFocusAbandonMessage(tone: PersonaTone, rand: () => number = Math.random): string {
  return pick(ABANDON_MSG[tone], rand);
}
