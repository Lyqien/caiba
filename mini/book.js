// 轮次只在“结束本轮”时写入历史。批次覆盖连续且不重叠的轮次。
function fresh() {
  return {
    version: 1, stage: 'guess', nextId: 5, history: [], batches: [],
    questions: [
      { id: 1, title: '赢还是输？', a: '赢', b: '输' },
      { id: 2, title: '有没有MVP？', a: '有', b: '没有' },
      { id: 3, title: '评分小数点是奇数还是偶数？', a: '奇数', b: '偶数' },
      { id: 4, title: 'KDA加起来是奇数还是偶数？', a: '奇数', b: '偶数' }
    ]
  }
}

const OLD_QUESTIONS = [
  ['这次能达成目标吗？', '能', '不能'],
  ['会在约定时间前完成吗？', '会', '不会'],
  ['结果是奇数还是偶数？', '奇数', '偶数'],
  ['结果会超过约定数值吗？', '会', '不会']
]
function migrate(s) {
  const same = s.stage === 'guess' && s.questions.length === OLD_QUESTIONS.length &&
    s.questions.every((q, i) => q.title === OLD_QUESTIONS[i][0] && q.a === OLD_QUESTIONS[i][1] && q.b === OLD_QUESTIONS[i][2])
  return same ? { ...s, questions: fresh().questions } : s
}

function check(ok, message) {
  if (!ok) throw new Error(message || '操作已完成，请查看当前记录')
}
function score(list) {
  return list.reduce((n, q) => n + (q.pick === q.actual ? 1 : -1), 0)
}
function pending(s) {
  const last = s.batches[s.batches.length - 1]
  const start = last ? last.end : 0
  const rounds = s.history.slice(start)
  return { start, end: s.history.length, count: rounds.length,
    net: rounds.reduce((n, r) => n + r.net, 0) }
}
function label(n) {
  return n >= 0 ? '+' + n : String(n)
}
function update(s, action, args = {}, now = Date.now()) {
  const list = s.questions
  const draft = s.stage === 'guess'
  switch (action) {
    case 'save': {
      check(draft, '本轮已锁定')
      const { id } = args
      const title = args.title.trim(), a = args.a.trim(), b = args.b.trim()
      check(title && a && b, '请填好问题和两个选项')
      check(a !== b, '两个选项需要不同')
      const data = { title, a, b }
      if (id) {
        check(list.some(q => q.id === id))
        return { ...s, questions: list.map(q => {
          if (q.id !== id || (title === q.title && a === q.a && b === q.b)) return q
          return { ...data, id }
        }) }
      }
      return { ...s, nextId: s.nextId + 1,
        questions: list.concat({ ...data, id: s.nextId }) }
    }
    case 'remove':
      check(draft && list.some(q => q.id === args.id))
      return { ...s, questions: list.filter(q => q.id !== args.id) }
    case 'pick':
    case 'actual':
      check((action === 'pick' && draft) || (action === 'actual' && s.stage === 'actual'), '本轮答案已锁定')
      check(list.some(q => q.id === args.id) && ['a','b'].includes(args.value))
      return { ...s, questions: list.map(q => q.id === args.id ? { ...q, [action]: args.value } : q) }
    case 'lock':
      check(draft && list.length && list.every(q => q.pick), '请先完成全部预测')
      return { ...s, stage: 'actual' }
    case 'score':
      check(s.stage === 'actual' && list.every(q => q.actual), '请选完全部实际结果')
      return { ...s, stage: 'result' }
    case 'finish': {
      check(s.stage === 'result')
      const record = { number: s.history.length + 1, time: now, net: score(list), questions: list }
      const questions = list.map(({id, title, a, b}) => ({id, title, a, b}))
      return { ...s, stage: 'guess', questions, history: s.history.concat(record) }
    }
    case 'clearHistory':
      check(s.history.length, '暂无历史记录')
      return { ...s, history: [], batches: [] }
    case 'settle': {
      const bill = pending(s)
      check(bill.count && args.end === bill.end && args.start === bill.start, '没有可结算的新记录')
      return { ...s, batches: s.batches.concat({ ...bill, time: now }) }
    }
    default: throw new Error('未知操作')
  }
}

module.exports = { fresh, migrate, update, pending, score, label }
