const book = require('../../book')
const KEY = 'xiagu.book.v1'
const pad = v => (v < 10 ? '0' : '') + v
function date(t) {
  const d = new Date(t)
  return d.getFullYear() + '/' + pad(d.getMonth()+1) + '/' + pad(d.getDate()) +
    '  ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
function detail(q) {
  return { ...q, predicted: q[q.pick] || '', outcome: q[q.actual] || '', hit: q.pick === q.actual }
}
function overview(s) {
  const stage = s.stage
  const questions = s.questions.map(detail)
  const total = questions.length
  const count = questions.filter(q => stage === 'guess' ? q.pick : q.actual).length
  const net = stage === 'result' ? book.score(questions) : 0
  return { stage, questions, total, count, number: s.history.length + 1,
    hits: (total + net) / 2, earnings: book.label(net), ready: !!total && total === count }
}
function ledger(s) {
  const bill = book.pending(s)
  const groups = [bill].concat(s.batches.slice().reverse()).map((b, i) => ({
    id: b.start, closed: i > 0, title: i ? date(b.time) : '待总结算',
    amount: book.label(b.net), count: b.count,
    rounds: s.history.slice(b.start,b.end).reverse().map(r => ({
      number: r.number, date: date(r.time), amount: book.label(r.net), net: r.net
    }))
  }))
  return {groups, bill, payment: book.label(bill.net)}
}
function navigation() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const capsule = wx.getMenuButtonBoundingClientRect()
    if (capsule.height && capsule.left > 0) return {
      top: info.statusBarHeight, bar: Math.max(44, capsule.height + 2*(capsule.top-info.statusBarHeight)),
      right: info.windowWidth - capsule.left + 10
    }
  } catch(e) {}
  return { top: 26, bar: 48, right: 100 }
}
function notice(title) {
  wx.showToast({title, icon: 'none', duration: 2100})
}
Page({
  data: { screen: 'main', stage: 'guess', top: 24, bar: 48, right: 100, questions: [], groups: [],
    modal: '', editing: {}, selected: 0, expanded: [], error: '' },
  onLoad() {
    this.setData(navigation())
    this.restore()
  },
  restore() {
    try {
      const saved = wx.getStorageSync(KEY)
      const s = saved || book.fresh()
      if (s.version !== 1 || !Array.isArray(s.history) || !Array.isArray(s.batches)) throw Error()
      this.state = book.migrate(s)
      this.setData({ ...overview(s), failed: false })
    } catch(e) {
      this.setData({ failed:true })
    }
  },
  commit(action, args, extra = {}) {
    let next
    try { next = book.update(this.state,action,args) }
    catch(e) {
      if (this.data.modal === 'edit') this.setData({error:e.message})
      else notice(e.message)
      return false
    }
    try { wx.setStorageSync(KEY,next) }
    catch(e) { notice('保存失败，请检查设备空间后重试'); return false }
    this.state = next
    this.setData({ ...overview(next), ...extra })
    return true
  },
  topOfPage() { wx.pageScrollTo({ scrollTop:0, duration:0 }) },
  back() {
    this.setData({screen:'main', selected:0, expanded:[], groups:[]})
    this.topOfPage()
  },
  history() {
    this.setData({screen:'history', ...ledger(this.state)})
    this.topOfPage()
  },
  manage() {
    if (this.state.stage !== 'guess') return
    this.setData({screen:'manage'})
    this.topOfPage()
  },
  choose(e) {
    const {id,value,mode} = e.currentTarget.dataset
    this.commit(mode, {id:Number(id),value})
  },
  edit(e) {
    if (this.state.stage !== 'guess') return
    const id = Number(e.currentTarget.dataset.id)
    const q = this.state.questions.find(q => q.id === id)
    this.form = q ? { id:q.id,title:q.title,a:q.a,b:q.b } : {id:0,title:'',a:'',b:''}
    this.setData({modal:'edit', editing:{ ...this.form }, error:''})
  },
  input(e) {
    this.form[e.currentTarget.dataset.field] = e.detail.value
    if (this.data.error) this.setData({error:''})
  },
  save() {
    this.commit('save', this.form, {modal:'', error:''})
  },
  askRemove() {
    this.setData({modal:'remove'})
  },
  remove() {
    this.commit('remove', {id:this.form.id}, {modal:''})
  },
  cancel() {
    this.setData({modal:'',error:''})
  },
  advance() {
    if (this.data.modal || this.data.screen !== 'main') return
    if (this.state.stage === 'result') {
      if (this.commit('finish')) {
        this.topOfPage()
        notice('已存入历史，开始下一轮')
      }
      return
    }
    if (!this.data.total) { this.manage(); return }
    if (!this.data.ready) {
      const field = this.state.stage === 'guess' ? 'pick' : 'actual'
      const q = this.state.questions.find(q => !q[field])
      notice('还有 ' + (this.data.total-this.data.count) + ' 项未选')
      if (q) wx.pageScrollTo({selector:'#q'+q.id,duration:160,offsetTop:-105})
      return
    }
    if (this.state.stage === 'guess') this.setData({modal:'lock'})
    else if (this.commit('score')) this.topOfPage()
  },
  lock() {
    if (this.commit('lock', {}, {modal:''})) this.topOfPage()
  },
  toggle(e) {
    const n = Number(e.currentTarget.dataset.number)
    const selected = n === this.data.selected ? 0 : n
    this.setData({selected,expanded:selected ? this.state.history[n-1].questions.map(detail) : []})
  },
  askClearHistory() {
    if (this.data.screen === 'history' && this.state.history.length) this.setData({modal:'clear'})
  },
  clearHistory() {
    if (this.data.screen !== 'history' || this.data.modal !== 'clear') return
    if (this.commit('clearHistory', {}, {modal:'',selected:0,expanded:[]})) {
      this.history()
      notice('历史记录已清空')
    }
  },
  askSettle() {
    if (this.data.bill.count) this.setData({ modal:'settle' })
  },
  settle() {
    if (this.commit('settle',this.data.bill,{modal:'',selected:0,expanded:[]})) {
      this.history()
      notice('已结清，记录已保留')
    }
  },
  noop(){}
})
