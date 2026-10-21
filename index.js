'use strict'

/**
 * forgotten-mist 遗忘之雾（白泽·遗忘之雾 A0 换皮验证批 → v2 手感批 W2-a，第一方数据型插件）
 *
 * 核心：雾=SM-2 真实到期量的可视化（禁焦虑营销/虚假稀缺）；雾魉=到期题目按概念聚合；
 *       讨伐=题库轨做题会话（start_practice 通道 + battle 元数据），作答经既有 recordAttempt
 *       推进 SM-2，演出层零重复记账。
 * 数据纪律（ADR-300 / 计划反清单 #5）：零新表、零自建调度/记账/统计——一切数据经
 *       ctx.invokeAsset 资产门消费 quiz-maker/questions（listQuestions）与
 *       quiz-maker/stats（getStudyStats），分组与掌握度标注是本插件内的展示投影。
 * 页面形态（D1=PackPage；v3.5 R4 §2.9-3 载荷 v5=纯游戏画布）：nav.entry → world
 *       主卡 maps 分图序列（顶部做题统计行与概念名录表格卡已退役——统计活进 HUD
 *       委托读数/镇读数牌、概念浏览活进图鉴官；窄档=画布等比缩放仍可玩；
 *       pageEncounter/startHunt 随表格视图退役，方法保留导出留档）——雾港镇 hub（四 NPC：长老/药师/传送师/图鉴官，R2）+
 *       野外图按 due 体量分箱（雾林外围 1~2/雾林深处 3~6/沉书沼泽 ≥7），空白箱不生成
 *       ——诚实不放假图；图布局/门户衔接/巡逻=平台 core/game/world-gen 单源，
 *       本插件只交分箱结果（纯确定性，黄金用例 tests/mist-maps.test.js 锁定）；
 *       雾核怪=少部分怪按种子抽取（markElites，出现率真实挂钩到期量），攻击开雾盾
 *       弹平台侧沉浸式做题面板（quizForConcept 资产门只读到期题，判分/入账全在
 *       平台权威：gradeResponse+recordAttempt 漏斗，SM-2 真实推进）；行级动作
 *       「遭遇」与世界卡按 G/触怪遭遇同走 pageEncounter → 页面型结果就地换页为
 *       遭遇裁决卡（先例=错题归因换页）——**窄档无障碍回退专用**；遭遇卡「讨伐」
 *       返回 start_practice 意图（携 battle 元数据），「离开」= 返回主页面
 *       载荷（零副作用）。
 * i18n：声明位走 $t{forgotten-mist.*} 语义键（§16 协议 v2）；JS 载荷静态标签（图名/
 *       长老名/表格列名等）走原文键过渡链（en-US 面追加原文条目，翻译在宿主
 *       translateDeckPayload 白名单内完成）；动态标题/概念名为数据（永不翻译）。
 */

const PLUGIN_ID = 'forgotten-mist'

/** 单场讨伐题量上限（计划 §2.4 节奏：一场 5~8 题 ≈ 2-3 分钟；取上限 8，余量留给下一场） */
const BATTLE_QUESTION_CAP = 8
/** 题库读窗口（与 quiz-maker 题库页同窗，消费资产门 listQuestions 的 limit 契约） */
const BANK_WINDOW = 500
/** 未挂接知识点的题目的聚合键与展示名（数据单元格值，诚实披露不造概念） */
const NO_KP_KEY = '__none__'
const NO_KP_LABEL = '未挂接知识点'
/** 雾区世界布局种子（确定性：同 seed+同实体集必同布局；布局算法=core/game/world-gen
 *  单源，本插件只交种子与实体数据，禁插件侧第二套撒点） */
const WORLD_SEED = 'forgotten-mist/mist-realm/v1'
/** 雾港镇图 id（hub 首图约定：无怪安全区，Canvas 镇专属渲染判定=maps[].town 在场） */
const TOWN_MAP_ID = 'mist-town'

// ---------------- v3 R2（沉浸做题与 NPC 城）→ v3.7 R8 语义迁移：精英分档种子抽取 ----------------
//
// v3.7 R8 §2.11-1 语义迁移（残卷系统落地）：本函数保留为**精英怪分档种子抽取**
//（eliteQuiz 字段名兼容保留）——原「雾核怪开雾盾+沉浸做题」野外触发链退役（雾盾/
// openQuiz 平台侧已拆除），抽取出的怪现为精英技能怪（telegraphed 技能战斗/掉落
// 蓝保底/90s 刷新/「狂」缀全保留）。学习轴改由残卷道具承载：怪物击杀按概率表掉
// 残卷（平台侧 scrolls.rollScrollDrop 种子化），背包双击残卷开沉浸做题面板
//（quizForConcept 取题通道复用）。出现率与到期量挂钩的抽取规则不变（到期概念越多
// 精英越常见；无到期概念的图不出精英=诚实不假装），种子抽取在本插件侧确定性完成
//（同 seed+同实体集必同标注，黄金用例 tests/mist-maps.test.js 锁定）：
//   - 每张野外图 totalDue=Σ实体 due；抽取目标=min(⌊totalDue/6⌋, ⌈非 boss 实体数/2⌉)
//     ——due 越多目标越多（单调不减），至多一半非 boss 实体（精英始终稀有）；
//   - totalDue≤0 → 0 只（诚实：没有到期量就没有精英）；
//   - 候选序=fnvUnit(seed+mapId+entityId) 升序（种子洗牌等价的确定性全序），
//     取前 target 个标 eliteQuiz=true；boss 实体永不参与（薄弱概念=纯战斗试炼）。
// 沉浸面板题型词汇：与 core/game/town.ts QUIZ_TYPES 同一封闭清单（插件 JS 不可
// import core TS，两处清单由两侧黄金用例对账锁定）——判分唯一走
// core/knowledge/question-types.ts gradeResponse（与 QuestionCard 同权威），
// dictation 需音频播放（零音频资产红线）、short_answer/essay/mixed 为主观自评
// （客观判分需要客观对错）——都不在列，宁缺勿假。

/** 雾核抽取密度分母：每 6 道到期题 1 只雾核（出现率真实挂钩到期量的系数面） */
const ELITE_DUE_PER_UNIT = 6
/** 沉浸面板支持题型（封闭词汇；与 core/game/town.ts QUIZ_TYPES 对账） */
const QUIZ_TYPES = ['single_choice', 'true_false', 'multi_choice', 'fill_blank', 'ordering']

/** 纯 JS 确定性 [0,1) 单元（禁 Math.random；FNV-1a 单 hash——先例
 *  core/knowledge/frontmatter.ts deriveQuestionId 的纯 JS hash 惯例） */
function fnvUnit(salt) {
  let h = 0x811c9dc5
  const s = String(salt)
  for (let i = 0; i < s.length; i++) h = ((h ^ s.charCodeAt(i)) * 0x01000193) >>> 0
  return h / 4294967296
}

/**
 * 精英分档标注（唯一实现，纯函数；R8 前名 markElites=雾核标注，语义迁移见文件头
 * 「v3.7 R8 语义迁移」节）：对分箱产物逐图按「到期量挂钩+种子序」抽取精英怪。
 * 同 seed+同实体集必同标注（黄金用例锁定）；town 图无实体天然不出。
 */
function markElites(maps, seed) {
  const s = String(seed || WORLD_SEED)
  for (const map of maps || []) {
    const ents = (map && map.entities) || []
    if (!ents.length) continue
    const totalDue = ents.reduce((sum, e) => sum + Math.max(0, Math.floor(Number(e.due) || 0)), 0)
    const candidates = ents.filter((e) => e && e.boss !== true)
    const cap = Math.ceil(candidates.length / 2)
    const target = totalDue <= 0 ? 0 : Math.min(Math.floor(totalDue / ELITE_DUE_PER_UNIT), cap)
    const ordered = candidates
      .map((e) => ({ e, u: fnvUnit(`${s}\u0000elite\u0000${map.id}\u0000${e.id}`) }))
      .sort((a, b) => a.u - b.u || String(a.e.id).localeCompare(String(b.e.id)))
    for (let i = 0; i < target && i < ordered.length; i++) ordered[i].e.eliteQuiz = true
  }
  return maps
}

/** 野外分箱定义（W2-a §2.7 支柱 1：due 体量分箱=难度阶梯；label=JS 载荷静态标签，
 *  走原文键过渡链——en 面经 plugin.json i18n 原文键译文，翻译在宿主白名单内完成） */
const WILD_BANDS = [
  { band: 'fringe', id: 'mist-fringe', label: '雾林外围', min: 1, max: 2 },
  { band: 'deep', id: 'mist-deep', label: '雾林深处', min: 3, max: 6 },
  { band: 'marsh', id: 'mist-marsh', label: '沉书沼泽', min: 7, max: null },
]

/** 模块级上下文：nav.entry 页数据方法（plugin:invoke 直调）运行于 activate 作用域外 */
let moduleCtx = null

// ---------------- 数据面（全部经 quiz-maker 资产门，零自拼 SQL） ----------------

/** 题库窗口行（questions 资产 listQuestions：camelCase 契约键，含 optionsJson/repetition/nextReviewAt） */
async function fetchBankRows() {
  if (!moduleCtx) return []
  try {
    return (await moduleCtx.invokeAsset('quiz-maker/questions', 'listQuestions', [{ limit: BANK_WINDOW }])) || []
  } catch {
    return []
  }
}

/** 学习统计（stats 资产节化取数：summary + attemptsByDay；失败降级空对象不拖垮页面） */
async function fetchStats() {
  if (!moduleCtx) return {}
  try {
    return (await moduleCtx.invokeAsset('quiz-maker/stats', 'getStudyStats', [{ sections: ['summary', 'attemptsByDay'] }])) || {}
  } catch {
    return {}
  }
}

/** 知识点标题表（kpId → 标题；kernel ctx 只读面，失败降级空表=回退展示 kpId） */
async function fetchKpTitles() {
  if (!moduleCtx) return new Map()
  try {
    const kps = (await moduleCtx.getKnowledgePoints()) || []
    return new Map(kps.map((k) => [String(k.id), String(k.title || k.id)]))
  } catch {
    return new Map()
  }
}

/** 到期口径（与 quiz-maker 题库页同式：非 retired 且 next_review_at 空或 ≤now——NULL=立即到期） */
function isDueRow(q, now) {
  return q && q.status !== 'retired' &&
    (!q.nextReviewAt || new Date(q.nextReviewAt).getTime() <= now)
}

/** 掌握度标注（SM-2 repetition 展示投影，同 quiz-maker 题库页语义：未作答→学习中→已掌握→精通） */
function masteryOf(q) {
  if (q.status === 'retired') return '已下架'
  if (!q.attempts) return '未作答'
  if ((q.repetition || 0) >= 5) return '精通'
  if ((q.repetition || 0) >= 2) return '已掌握'
  return '学习中'
}

/** 到期题按概念聚合（确定性：雾魉数降序 → 概念名升序；概念=知识点挂接，未挂接诚实单列） */
function groupDueByConcept(rows, kpTitles, now) {
  const groups = new Map()
  for (const q of rows) {
    if (!isDueRow(q, now)) continue
    const kpId = q.knowledgePointId ? String(q.knowledgePointId) : NO_KP_KEY
    const title = kpId === NO_KP_KEY ? NO_KP_LABEL : String(kpTitles.get(kpId) || kpId)
    const g = groups.get(kpId) || {
      conceptKey: kpId,
      concept: title,
      due: 0,
      covered: 0,
      masteryRank: 99,
      mastery: '未作答',
      sample: q,
    }
    g.due += 1
    if (q.status !== 'retired') g.covered += 1
    // 组掌握度=最弱题标注（雾魉强度=最生疏面；rank 越小越弱）
    const m = masteryOf(q)
    const rank = { 未作答: 0, 学习中: 1, 已掌握: 2, 精通: 3 }[m] ?? 0
    if (rank < g.masteryRank) { g.masteryRank = rank; g.mastery = m }
    groups.set(kpId, g)
  }
  return [...groups.values()].sort((a, b) => b.due - a.due || a.concept.localeCompare(b.concept))
}

/** 野外图分箱（W2-a §2.7 支柱 1，纯确定性——同 due 分布必同分箱，黄金用例锁定）：
 *  groups（groupDueByConcept 产物，已按 due 降序+概念名升序）按 due 落箱
 *  （1~2→雾林外围 / 3~6→雾林深处 / ≥7→沉书沼泽），空白箱不生成（诚实不放假图）；
 *  末图（最难箱）due 最大的概念钉 boss=true（图末 BOSS 位=薄弱概念，同因并列取
 *  排序首个=确定性）。图内实体顺序=入参序（due 降序），布局归平台 world-gen。
 *  v3 R1（游戏优先）：实体新增 eliteQuiz 钩子位。
 *  v3 R2（沉浸做题）：eliteQuiz 真实标注——markElites 按种子抽取少部分怪为雾核
 *  （出现率与到期量真实挂钩：到期概念越多雾核越常见；无到期量不出=诚实不假装，
 *  抽取规则与黄金用例见文件头注释）。 */
function binWildMaps(groups) {
  const banded = WILD_BANDS
    .map((b) => {
      const ents = groups.filter((g) => {
        const d = Math.max(0, Math.floor(Number(g.due) || 0))
        return d >= b.min && (b.max === null || d <= b.max)
      }).map((g) => ({
        id: g.conceptKey,
        label: g.concept,
        due: Math.max(0, Math.floor(Number(g.due) || 0)),
        mastery: Math.max(0, Math.min(3, Number(g.masteryRank) || 0)),
        boss: false,
        eliteQuiz: false,
      }))
      return { band: b, ents }
    })
    .filter((x) => x.ents.length > 0)
  const last = banded[banded.length - 1]
  if (last) {
    let boss = null
    for (const e of last.ents) {
      if (!boss || e.due > boss.due) boss = e
    }
    if (boss) boss.boss = true
  }
  return markElites(banded.map(({ band, ents }) => ({ id: band.id, label: band.label, band: band.band, entities: ents })), WORLD_SEED)
}

/** 到期题过滤（唯一实现，纯函数）：该概念的到期队列（调度序=next_review_at 升序，
 *  最久到期优先，单次窗口上限 BATTLE_QUESTION_CAP），按沉浸面板封闭题型词汇过滤
 *  （QUIZ_TYPES——宁缺勿假：面板不能如实作答的题型不出雾核）。 */
function pickDueQuizRows(rows, key, now) {
  return rows
    .filter((q) => isDueRow(q, now)
      && (q.knowledgePointId ? String(q.knowledgePointId) : NO_KP_KEY) === key
      && QUIZ_TYPES.includes(String(q.type || '')))
    .sort((a, b) => {
      const ta = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0
      const tb = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0
      return ta - tb
    })
    .slice(0, BATTLE_QUESTION_CAP)
}

/** 到期题跨概念课业选取（唯一实现，纯函数，§2.9-5 上课题源）：全题库到期队列
 *  （调度序=next_review_at 升序、最久到期优先）按封闭题型词汇过滤后取前
 *  LESSON_SIZE 题——「到期队列顺序跨概念取 5」正典；不足 5 题如实交现有量。 */
function pickLessonRows(rows, now) {
  return rows
    .filter((q) => isDueRow(q, now) && QUIZ_TYPES.includes(String(q.type || '')))
    .sort((a, b) => {
      const ta = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0
      const tb = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0
      return ta - tb
    })
    .slice(0, LESSON_SIZE)
}

/** 行字段映射（questions 资产行 → 做题会话题载荷，与 quiz-maker toPracticeQuestion 同构：
 *  optionsJson 反序列化、知识点锚点、来源路径；判分与入账由做题链路权威承载） */
async function toPracticeQuestions(rows) {
  let docs = []
  try { docs = (await moduleCtx.getDocuments()) || [] } catch { docs = [] }
  const docPathById = new Map(docs.map((d) => [d.id, d.filePath]))
  return rows.map((q) => {
    let options = q.options
    if (!Array.isArray(options) && typeof q.optionsJson === 'string' && q.optionsJson) {
      try { options = JSON.parse(q.optionsJson) } catch { options = undefined }
    }
    return {
      id: q.id,
      documentId: q.documentId,
      documentPath: docPathById.get(q.documentId) || undefined,
      knowledgePointId: q.knowledgePointId || null,
      knowledgePointTitle: q.knowledgePointId ? String(q.knowledgePointId) : null,
      type: q.type,
      question: q.question,
      options: Array.isArray(options) ? options.map((o) => String(o)) : undefined,
      answer: q.answer,
      explanation: q.explanation || undefined,
      sourceSnippet: q.sourceSnippet || undefined,
      pluginId: q.pluginId || 'quiz-maker',
      verified: Number(q.verified) === 1,
      generator: q.generator || undefined,
      cognitiveLevel: q.cognitiveLevel || undefined,
    }
  })
}

// ---------------- 页面：雾区（nav.entry 主页面；v3.5 R4 §2.9-3 载荷 v5=纯游戏画布） ----------------

/** 雾区世界（载荷 v5，全屏游戏窗口 §2.9-3）：只余 world 主卡（maps=雾港镇 hub + 野外
 *  due 分箱图序列，镇数据/分箱纯确定性；图布局/门户/巡逻=world-gen 单源）。顶部做题
 *  统计行（stats 摘要卡）与概念名录表格卡**全部退役**（统计活进游戏：HUD 委托读数=
 *  今日已答/到期真实读数、镇读数牌/长老气泡=同源读数；概念浏览活进图鉴官收藏格）；
 *  窄档=画布等比缩放仍可玩（不再降级表格）。学习与统计从此只以游戏机制形态出现。 */
async function pageMistRealm() {
  if (!moduleCtx) return { error: '遗忘之雾正在激活，请稍后刷新重试' }
  const now = Date.now()
  const [rows, kpTitles, stats] = await Promise.all([fetchBankRows(), fetchKpTitles(), fetchStats()])
  // 今日已答（stats 资产 attemptsByDay 节，本地时区日键与派生层同口径——镇读数/委托清偿真实读数）
  const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  const todayAttempts = ((stats.attemptsByDay || []).find((r) => String(r.day) === today) || {}).n || 0
  // 雾量读数（题库空=零雾：诚实不放假图，世界只剩雾港镇）
  const groups = rows.length ? groupDueByConcept(rows, kpTitles, now) : []
  const dueTotal = groups.reduce((s, g) => s + g.due, 0)

  // v3 分图：雾港镇 hub（长老+篝火读数牌=今日清偿真实读数）+ 野外分箱图序列
  // （图名/长老名=JS 载荷静态标签走原文键过渡链；实体概念名=用户数据永不翻译）
  const wildMaps = binWildMaps(groups)
  const maps = [
    {
      id: TOWN_MAP_ID,
      label: '雾港镇',
      band: 'town',
      entities: [],
      town: {
        elderName: '白泽长老',
        todayDone: Number(todayAttempts) || 0,
        todayDue: dueTotal,
      },
    },
    ...wildMaps,
  ]

  return {
    title: dueTotal > 0
      ? `雾区 · 雾魉 ${groups.length} 只 · 雾中题 ${dueTotal}`
      : '雾区 · 雾已散尽（今日无到期题）',
    cards: [
      {
        // world 卡（Deck 词汇 v3；v5=页面唯一卡）：v3 R1 游戏优先——宽档世界**无主动进
        // 战斗入口**（遭遇确认卡已移除，战斗因玩家攻击或主动怪仇恨自然发生，平台
        // GameWorldCanvas 承载动作战斗）；encounter 契约不再交付。实体 mastery=概念组
        // 最弱题掌握度档 0..3（净化概念不出怪）；eliteQuiz=精英怪分档位（R8 §2.11-1
        // 语义迁移：原「雾核开盾做题」钩子退役，现=精英技能怪/掉落分档/刷新分型驱动，
        // 字段名兼容保留）。quest=HUD 今日清偿真实读数（与镇读数同源 stats 资产，
        // 禁假装）。fillHeight=R8 §2.11-5 满高直通（deck-world-fill 链——大屏画布
        // 占满内容区）。
        type: 'world',
        seed: WORLD_SEED,
        fillHeight: true,
        maps,
        quest: { done: Number(todayAttempts) || 0, due: dueTotal },
      },
    ],
  }
}

// ---------------- 退役留档：遭遇裁决卡与讨伐链（v3.5 R4 §2.9-3 全屏化） ----------------
//
// pageEncounter/startHunt **随表格视图退役**（名录表格卡=唯一入口，v5 载荷已不再交付），
// 方法保留导出+注释留档（退役留档纪律）：窄档历史回放语义=A0/窄档表格时代的行级
// 「遭遇」→裁决卡→讨伐链（PracticeSessionPanel 战斗皮肤）；v3 宽档战斗在世界内自然
// 发生、R2 雾核怪沉浸面板接 recordAttempt（quizForConcept）——本链零调用方，如需
// 历史回放可经 plugin:invoke 直调（契约不变，零副作用）。

// ---------------- 页面：遭遇裁决卡（页面型结果换页，先例=错题归因页） ----------------

/** 遭遇卡载荷（裁决档）：**随表格视图退役**（v3.5 R4 §2.9-3 全屏化——名录表格卡不再
 *  交付，本方法保留导出=退役留档纪律/窄档历史回放语义；见文件内「退役留档」节）。
 *  卡面=概念/掌握度/雾中题/预计题数 + 复盘预览；动作=讨伐/离开。进入与否是用户主权
 *  ——离开返回主页面载荷（零副作用），讨伐开战（题库轨做题会话）。 */
async function pageEncounter(conceptKey) {
  if (!moduleCtx) return { error: '遗忘之雾未激活' }
  const key = String(conceptKey || NO_KP_KEY)
  const now = Date.now()
  const [rows, kpTitles] = await Promise.all([fetchBankRows(), fetchKpTitles()])
  const groups = groupDueByConcept(rows, kpTitles, now)
  const g = groups.find((x) => x.conceptKey === key)
  if (!g) return { error: '这只雾魉已经散了（概念下没有到期题）——回雾区刷新再看' }
  const battleCount = Math.min(g.due, BATTLE_QUESTION_CAP)
  // 复盘预览（诚实内容=该概念最久到期题的题干原文，数据非文案，永不翻译）
  const sampleText = g.sample && g.sample.question
    ? `${String(g.sample.question).slice(0, 80)}${String(g.sample.question).length > 80 ? '…' : ''}`
    : '——'
  return {
    title: `遭遇 · ${g.concept}`,
    cards: [
      {
        type: 'stats',
        items: [
          { label: '当前掌握度', value: g.mastery },
          { label: '雾中题', value: g.due },
          { label: '预计题数', value: battleCount },
          { label: '覆盖题数', value: g.covered },
        ],
      },
      { type: 'markdown', content: sampleText },
    ],
    action: { label: '讨伐', method: 'startHunt', args: [g.conceptKey] },
    secondaryActions: [{ label: '离开', method: 'pageMistRealm' }],
  }
}

// ---------------- 动作：讨伐（start_practice 通道 + battle 元数据；窄档回退链专用） ----------------

/** 讨伐（遭遇卡页级动作，**随表格视图退役**——v3.5 R4 §2.9-3 全屏化后零入口，方法
 *  保留导出=退役留档纪律/窄档历史回放语义）：该概念到期队列（调度序=next_review_at
 *  升序，最久到期优先，单场上限 BATTLE_QUESTION_CAP）→ start_practice 意图开战斗会话。
 *  battle 元数据由本入口写入（怪物展示名=概念名、conceptId）；血量=总题数由演出层派生。
 *  作答走题库轨 recordAttempt（推进 SM-2）——战斗=复习，复习=雾退。 */
async function startHunt(conceptKey) {
  if (!moduleCtx) return { error: '遗忘之雾未激活' }
  const key = String(conceptKey || NO_KP_KEY)
  const now = Date.now()
  const [rows, kpTitles] = await Promise.all([fetchBankRows(), fetchKpTitles()])
  const dueRows = rows
    .filter((q) => isDueRow(q, now) && (q.knowledgePointId ? String(q.knowledgePointId) : NO_KP_KEY) === key)
    .sort((a, b) => {
      const ta = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0
      const tb = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0
      return ta - tb
    })
    .slice(0, BATTLE_QUESTION_CAP)
  if (dueRows.length === 0) {
    return { error: '这只雾魉已经散了（概念下没有到期题）——回雾区刷新再看' }
  }
  const kpId = key === NO_KP_KEY ? undefined : key
  const concept = kpId ? String(kpTitles.get(kpId) || kpId) : NO_KP_LABEL
  const questions = await toPracticeQuestions(dueRows)
  return {
    message: `雾魉「${concept}」现身（${questions.length} 题）——讨伐即复习，作答照常推进记忆调度。`,
    ui: {
      intent: 'start_practice',
      questions,
      title: `讨伐「${concept}」· 雾中 ${questions.length} 题`,
      battle: {
        monsterName: concept,
        ...(kpId ? { conceptId: kpId } : {}),
      },
    },
  }
}

// ---------------- 方法：雾核到期题（quizForConcept，资产门只读取题） ----------------

/**
 * 雾核怪沉浸做题面板的题源（v3 R2 新方法，平台 GameWorldCanvas 经
 * backend.plugin.invoke('forgotten-mist', 'quizForConcept', [conceptKey]) 消费）：
 * 该概念当前到期队列（调度序=next_review_at 升序，单窗口上限 BATTLE_QUESTION_CAP）
 * 经资产门只读取题（quiz-maker/questions listQuestions——零新账本零新调度），按
 * 封闭题型词汇过滤后交 PracticeQuestion 形态载荷；判分与作答入账由平台侧
 * gradeResponse + recordAttempt 唯一权威承载（本方法零判分零记账）。
 * 无到期题/题型全部不在列 → questions 空数组（平台侧诚实降级为普通怪，禁假装）。
 */
async function quizForConcept(conceptKey) {
  if (!moduleCtx) return { error: '遗忘之雾未激活' }
  const key = String(conceptKey || NO_KP_KEY)
  const now = Date.now()
  const [rows, kpTitles] = await Promise.all([fetchBankRows(), fetchKpTitles()])
  const dueRows = pickDueQuizRows(rows, key, now)
  const kpId = key === NO_KP_KEY ? undefined : key
  const concept = kpId ? String(kpTitles.get(kpId) || kpId) : NO_KP_LABEL
  const questions = await toPracticeQuestions(dueRows)
  return { concept, questions }
}

// ---------------- 方法：学院课业题（lessonQueue，§2.9-5 上课=5 题沉浸课业） ----------------

/** 一次课业题量（§2.9-5 正典=5；与平台 core/game/academy LESSON_SIZE 对账——
 *  插件 JS 不可 import core TS，两侧黄金用例锁同值） */
const LESSON_SIZE = 5

/**
 * 学院课业题源（v3.5 R5 新方法，平台 GameWorldCanvas 经
 * backend.plugin.invoke('forgotten-mist', 'lessonQueue', []) 消费）：全题库当前
 * 到期队列跨概念取 5（调度序=next_review_at 升序、最久到期优先——「到期队列顺序
 * 跨概念」正典），经资产门只读取题（quizForConcept 同款通道扩展——零新账本零新
 * 调度），按封闭题型词汇过滤后交 PracticeQuestion 形态载荷；判分与作答入账由
 * 平台侧 gradeResponse + recordAttempt 唯一权威承载（本方法零判分零记账）。
 * 不足 5 题如实交现有量（平台侧按实际题数上课，禁凑数假装）。
 */
async function lessonQueue() {
  if (!moduleCtx) return { error: '遗忘之雾未激活' }
  const now = Date.now()
  const rows = await fetchBankRows()
  const questions = await toPracticeQuestions(pickLessonRows(rows, now))
  return { questions }
}

module.exports = {
  id: PLUGIN_ID,
  name: '遗忘之雾',
  version: '0.7.0',
  description: '白泽·遗忘之雾（v3.7 R8 机制与界面 §2.11：残卷系统学习道具化——野外雾核开盾做题退役，怪物击杀种子掷点掉残卷（残页/完卷两档，conceptId 标注），背包双击残卷开沉浸做题面板（判分唯一 gradeResponse+recordAttempt 唯一漏斗，答对焚卷得雾晶 8/14 表驱动，答错卷保留可重做零惩罚，无到期题如实提示不消耗）；朝左普攻特效向右 bug 修复（弧光角度 π−θ 真镜像+锚点统一走 facing 镜像纯函数）；右侧可收起功能区（物品停靠模块=纸娃娃+装备卡+属性+背包格分类 Tab，与 I 面板同数据同组件禁双实现，停靠不暂停世界）；M 世界地图+点击自动导航（门户链 BFS+图内折线寻路纯函数+门户步行过图，任何玩家输入即时打断）；大屏满高直通（world 卡 fillHeight 声明+deck-world-fill 链）。载荷 v5+fillHeight+lessonQueue/quizForConcept（残卷/学院取题复用），零新账本零新依赖零资产）。',
  pageMistRealm,
  pageEncounter,
  startHunt,
  quizForConcept,
  lessonQueue,

  // 纯函数导出（黄金用例 tests/mist-maps.test.js 消费；插件宿主只读已知字段，多导出惰性无害）
  binWildMaps,
  markElites,
  pickDueQuizRows,
  pickLessonRows,
  LESSON_SIZE,

  activate(context) { moduleCtx = context },
  deactivate() { moduleCtx = null },
}
