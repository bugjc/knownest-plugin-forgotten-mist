// ============================================================
// forgotten-mist 野外图分箱黄金用例（白泽·遗忘之雾 v2 手感批 W2-a 横版分图）
// 锚什么：plugins/forgotten-mist/index.js binWildMaps 纯函数——§2.7 支柱 1 的
//         插件侧确定性面：due 体量分箱（雾林外围 1~2/雾林深处 3~6/沉书沼泽 ≥7）、
//         空白箱不生成（诚实不放假图）、同 due 分布必同分箱（探针可重放红线）、
//         末图 due 最大概念钉 boss（薄弱概念「遗忘之主」雏形，同因并列取排序首个）。
// 注意：CJS 测试用全局测试函数（vitest globals），禁止 require('vitest')；
//       先例 tests/diagram-studio.test.js。图名走 $t{} 语义键（本测断言键面，
//       词典翻译在宿主 translateDeckPayload 白名单内完成，不属本插件职责）。
// ============================================================

const plugin = require('../index')

/** 确定性概念组（groupDueByConcept 同形态：due 降序+概念名升序的产物序） */
const g = (key, concept, due, rank = 0) => ({ conceptKey: key, concept, due, covered: due, masteryRank: rank, mastery: '未作答', sample: null })

describe('binWildMaps：due 体量分箱（W2-a §2.7 支柱 1）', () => {
  it('分箱规则：1~2→雾林外围 / 3~6→雾林深处 / ≥7→沉书沼泽（id/band/label 原文键逐项锚定）', () => {
    const maps = plugin.binWildMaps([
      g('k1', '甲', 1),
      g('k2', '乙', 2),
      g('k3', '丙', 3),
      g('k4', '丁', 6),
      g('k5', '戊', 7),
      g('k6', '己', 30),
    ])
    expect(maps.map((m) => m.id)).toEqual(['mist-fringe', 'mist-deep', 'mist-marsh'])
    expect(maps.map((m) => m.band)).toEqual(['fringe', 'deep', 'marsh'])
    expect(maps.map((m) => m.label)).toEqual(['雾林外围', '雾林深处', '沉书沼泽'])
    expect(maps[0].entities.map((e) => e.id)).toEqual(['k1', 'k2'])
    expect(maps[1].entities.map((e) => e.id)).toEqual(['k3', 'k4'])
    expect(maps[2].entities.map((e) => e.id)).toEqual(['k5', 'k6'])
  })

  it('空白箱不生成（诚实不放假图）：只有 due 3~6 → 仅雾林深处一图', () => {
    const maps = plugin.binWildMaps([g('a', '甲', 3), g('b', '乙', 5)])
    expect(maps).toHaveLength(1)
    expect(maps[0].id).toBe('mist-deep')
    expect(maps[0].band).toBe('deep')
  })

  it('零到期概念=零野外图（世界只剩雾港镇，不造假图）', () => {
    expect(plugin.binWildMaps([])).toEqual([])
  })

  it('确定性：同 due 分布两次分箱全等（JSON 深比对；探针可重放红线）', () => {
    const input = [g('x', '甲', 1), g('y', '乙', 4), g('z', '丙', 9)]
    const a = plugin.binWildMaps(input)
    const b = plugin.binWildMaps(input.map((x) => ({ ...x })))
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('BOSS=末图 due 最大概念（薄弱概念钉图末最右）；同 due 并列取排序首个=确定性', () => {
    const maps = plugin.binWildMaps([
      g('fringe-1', '外围甲', 1),
      g('boss-a', '沼泽巨雾', 12),
      g('boss-b', '沼泽并雾', 12),
      g('deep-1', '深处甲', 4),
    ])
    const marsh = maps[maps.length - 1]
    expect(marsh.id).toBe('mist-marsh')
    const bosses = marsh.entities.filter((e) => e.boss === true)
    expect(bosses).toHaveLength(1)
    expect(bosses[0].id).toBe('boss-a') // due 并列 12 → 排序首个（丙序=入参序）钉 boss
    expect(maps[0].entities.every((e) => e.boss === false)).toBe(true)
  })

  it('实体字段投影完整：mastery 钳制 0..3、due 整数化、id/label 原样透传', () => {
    const maps = plugin.binWildMaps([g('k', '概念名', 5, 99)])
    const e = maps[0].entities[0]
    expect(e).toMatchObject({ id: 'k', label: '概念名', due: 5, mastery: 3 })
  })

  it('全箱同因边界：due=1 与 due=2 都进外围、due=7 恰进沼泽（箱界不漂移）', () => {
    const maps = plugin.binWildMaps([g('a', '甲', 1), g('b', '乙', 2), g('c', '丙', 7)])
    expect(maps.map((m) => m.id)).toEqual(['mist-fringe', 'mist-marsh'])
    expect(maps[0].entities.map((e) => e.due)).toEqual([1, 2])
    expect(maps[1].entities.map((e) => e.due)).toEqual([7])
  })
})

// ---------------- v3 R2（沉浸做题与 NPC 城）：雾核种子抽取 + 到期题只读 ----------------

describe('markElites：雾核种子抽取（§2.8-4 出现率真实挂钩到期量，确定性）', () => {
  const elitesOf = (maps) => maps.flatMap((m) => m.entities.filter((e) => e.eliteQuiz === true).map((e) => e.id))

  it('到期量挂钩：totalDue 6（deep 双实体）恰抽 1 只；due 1~2（外围）0 只——无到期量不出雾核', () => {
    const deep = plugin.binWildMaps([g('k1', '甲', 3), g('k2', '乙', 3)])[0]
    expect(deep.id).toBe('mist-deep')
    // boss 钉 due 并列排序首个=k1 → 雾核只能在非 boss 候选=k2
    expect(elitesOf([deep])).toEqual(['k2'])
    const fringe = plugin.binWildMaps([g('f1', '外围', 2)])[0]
    expect(fringe.id).toBe('mist-fringe')
    expect(elitesOf([fringe])).toEqual([])
  })

  it('单调不减：到期越多雾核越常见（2 只抽取高于 1 只档）', () => {
    const maps = plugin.binWildMaps([
      g('a', '甲', 3), g('b', '乙', 3), g('c', '丙', 3), g('d', '丁', 3),
    ])
    // 全落 deep（3~6）同图：totalDue=12 → ⌊12/6⌋=2 ≤ ⌈4/2⌉=2 → 2 只雾核
    expect(elitesOf(maps)).toHaveLength(2)
  })

  it('稀有度上限：至多一半非 boss 实体（雾核始终稀有）', () => {
    const maps = plugin.binWildMaps([
      g('a', '甲', 7), g('b', '乙', 7), g('c', '丙', 7),
    ])
    // marsh 同图：totalDue=21 → ⌊21/6⌋=3 > cap=⌈(3-1 非boss=2)/2⌉... boss 钉 due 最大=a
    const marsh = maps[0]
    expect(elitesOf([marsh]).length).toBeLessThanOrEqual(1)
    expect(elitesOf([marsh])).not.toContain('a') // boss 永不出雾核（薄弱概念=纯战斗试炼）
  })

  it('确定性：同实体集两次标注全等（种子序可重放红线）；同 seed 不同实体集各自稳定', () => {
    const input = [g('x', '甲', 4), g('y', '乙', 4), g('z', '丙', 4)]
    const a = plugin.binWildMaps(input)
    const b = plugin.binWildMaps(input.map((x) => ({ ...x })))
    expect(JSON.stringify(a.map((m) => m.entities.map((e) => e.eliteQuiz === true))))
      .toBe(JSON.stringify(b.map((m) => m.entities.map((e) => e.eliteQuiz === true))))
  })

  it('黄金锚（探针夹具形态）：boss 种 due 8（marsh 钉 boss）+ 雾核种 due 6（deep 独占）+ 粮草种 due 2（fringe）——雾核恰落在 deep 独占种且 boss 永不沾', () => {
    const maps = plugin.binWildMaps([
      g('boss-kp', 'boss种', 8),
      g('elite-kp', '雾核种', 6),
      g('fodder-kp', '粮草种', 2),
    ])
    expect(maps.map((m) => m.id)).toEqual(['mist-fringe', 'mist-deep', 'mist-marsh'])
    const deep = maps[1]
    expect(deep.entities.map((e) => e.id)).toEqual(['elite-kp'])
    expect(deep.entities[0].eliteQuiz).toBe(true) // deep 独占非 boss 种 → totalDue 6 恰抽 1 只=它
    const marsh = maps[2]
    expect(marsh.entities.find((e) => e.boss === true).id).toBe('boss-kp')
    expect(marsh.entities.every((e) => e.eliteQuiz === false)).toBe(true) // boss 永不出雾核
    expect(maps[0].entities[0].eliteQuiz).toBe(false) // fringe due 2：无雾核（诚实地带）
  })
})

describe('pickDueQuizRows：雾核到期题只读（quizForConcept 纯核）', () => {
  const q = (id, kp, type, nextReviewAt = null) => ({
    id, knowledgePointId: kp, type, nextReviewAt,
    status: 'confirmed', optionsJson: '[]', answer: '探针词', question: `题 ${id}`,
  })

  it('只取该概念的到期行；next_review_at 升序（最久到期优先，NULL=立即到期排最前——与 startHunt 调度序同口径）', () => {
    const rows = [
      q('q1', 'kpA', 'single_choice', '2099-01-01T00:00:00Z'), // 未到期
      q('q2', 'kpB', 'single_choice'),
      q('q3', 'kpB', 'single_choice', '2000-01-01T00:00:00Z'),
      q('q4', 'kpB', 'single_choice', '2100-01-01T00:00:00Z'),
      q('q5', 'kpB', 'short_answer'), // 主观题：面板不能如实作答 → 不出（宁缺勿假）
    ]
    const picked = plugin.pickDueQuizRows(rows, 'kpB', Date.parse('2026-10-18T00:00:00Z'))
    expect(picked.map((r) => r.id)).toEqual(['q2', 'q3'])
  })

  it('封闭题型词汇过滤：dictation（零音频资产）与主观题不出雾核；单选/判断/多选/填空/排序在列', () => {
    const rows = ['single_choice', 'true_false', 'multi_choice', 'fill_blank', 'ordering', 'dictation', 'short_answer', 'essay', 'mixed']
      .map((type, i) => q(`t${i}`, 'kp', type))
    const picked = plugin.pickDueQuizRows(rows, 'kp', Date.now())
    expect(picked.map((r) => r.type)).toEqual(['single_choice', 'true_false', 'multi_choice', 'fill_blank', 'ordering'])
    // 与 core/game/town.ts QUIZ_TYPES 对账（两处清单由黄金用例锁定）
    expect(picked.every((r) => ['single_choice', 'true_false', 'multi_choice', 'fill_blank', 'ordering'].includes(r.type))).toBe(true)
  })

  it('retired 行不取（退役题退出雾核队列）；窗口上限=8（BATTLE_QUESTION_CAP）', () => {
    const rows = []
    for (let i = 0; i < 12; i++) rows.push(q(`w${i}`, 'kp', 'single_choice'))
    rows.push({ ...q('r1', 'kp', 'single_choice'), status: 'retired' })
    expect(plugin.pickDueQuizRows(rows, 'kp', Date.now())).toHaveLength(8)
    expect(plugin.pickDueQuizRows(rows, 'kp', Date.now()).some((r) => r.id === 'r1')).toBe(false)
  })
})

describe('pickLessonRows：学院课业题源（R5 §2.9-5 lessonQueue 纯核）', () => {
  const q = (id, kp, type, nextReviewAt = null) => ({
    id, knowledgePointId: kp, type, nextReviewAt,
    status: 'confirmed', optionsJson: '[]', answer: '探针词', question: `题 ${id}`,
  })

  it('跨概念到期队列取 5（调度序=next_review_at 升序、最久到期优先）', () => {
    const rows = [
      q('a1', 'kpA', 'single_choice', '2026-10-19T00:00:00Z'),
      q('a2', 'kpA', 'single_choice', '2026-10-17T00:00:00Z'),
      q('b1', 'kpB', 'true_false', null), // NULL=立即到期排最前
      q('c1', 'kpC', 'fill_blank', '2026-10-18T00:00:00Z'),
      q('d1', 'kpD', 'multi_choice', '2026-10-20T00:00:00Z'),
      q('e1', 'kpE', 'ordering', '2026-10-21T00:00:00Z'), // 未来=未到期不取
      q('f1', 'kpF', 'single_choice', '2026-10-22T00:00:00Z'), // 未来=未到期不取
    ]
    const picked = plugin.pickLessonRows(rows, Date.parse('2026-10-20T00:00:00Z'))
    expect(picked.map((r) => r.id)).toEqual(['b1', 'a2', 'c1', 'a1', 'd1']) // 调度序跨概念
  })
  it('窗口上限=5（与平台 academy.LESSON_SIZE 对账）；不足 5 如实交现有量', () => {
    expect(plugin.LESSON_SIZE).toBe(5)
    const rows = [q('x1', 'kp', 'single_choice'), q('x2', 'kp', 'true_false'), q('x3', 'kp', 'fill_blank')]
    expect(plugin.pickLessonRows(rows, Date.now())).toHaveLength(3)
    const many = []
    for (let i = 0; i < 9; i++) many.push(q(`m${i}`, `kp${i}`, 'single_choice'))
    expect(plugin.pickLessonRows(many, Date.now())).toHaveLength(5)
  })
  it('retired 行不取；封闭题型词汇外不取（与 pickDueQuizRows 同词汇对账）', () => {
    const rows = [
      { ...q('r1', 'kp', 'single_choice'), status: 'retired' },
      q('d1', 'kp', 'dictation'),
      q('d2', 'kp', 'short_answer'),
      q('d3', 'kp', 'single_choice'),
    ]
    const picked = plugin.pickLessonRows(rows, Date.now())
    expect(picked.map((r) => r.id)).toEqual(['d3'])
  })
})
