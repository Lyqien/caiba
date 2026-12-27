// 从项目根目录运行 node test.js，无需第三方依赖。
const assert = require('node:assert/strict')
const {fresh,migrate,update,pending,label}=require('./mini/book')
let s=fresh()
function act(action, args){ s=update(s,action,args) }
function all(key,values){s.questions.forEach((q,i)=>act(key,{id:q.id,value:values[i]}))}
assert.throws(()=>act('lock'))
assert.throws(()=>act('save',{title:'问',a:'A',b:' A '}))
for(let mask=0;mask<16;mask++){
  const correct=mask.toString(2).split('1').length-1
  all('pick','aaaa')
  act('lock')
  assert.throws(()=>act('pick',{id:1,value:'b'}))
  assert.throws(()=>act('remove',{id:1}))
  assert.throws(()=>act('save',{title:'问',a:'a',b:'b'}))
  assert.throws(()=>act('score'))
  all('actual',[1,2,4,8].map(b=>mask&b?'a':'b'))
  act('score')
  assert.throws(()=>act('actual',{id:1,value:'b'}))
  act('finish')
  assert.equal(s.history[mask].net,correct*2-4)
  assert(s.questions.every(q=>!q.pick&&!q.actual))
  assert.throws(()=>act('finish'))
  if(mask===7||mask===15){
    const bill=pending(s)
    assert.equal(bill.net,mask===7?-8:8)
    act('settle',bill)
    assert.equal(pending(s).net,0)
    assert.throws(()=>act('settle',bill))
  }
}
assert.equal(s.history.length,16)
act('save',{id:1,title:'新题',a:'A',b:'B'})
assert.notEqual(s.history[0].questions[0].title,'新题')
s.questions.forEach(q=>act('remove',{id:q.id}))
assert.throws(()=>act('lock'))
act('save',{title:'新题',a:'好',b:'差'})
act('save',{title:'第二题',a:'好',b:'差'})
all('pick','ab');act('lock');all('actual','bb');act('score');act('finish')
assert.equal(pending(s).count,1)
assert.equal(pending(s).net,0)
act('settle',pending(s))
assert.equal(pending(s).count,0)
assert.equal(s.batches.length,3)
assert.equal(label(-1),'-1')
assert.equal(label(2),'+2')
assert.equal(label(0),'+0')
all('pick','bb');act('lock');all('actual','bb');act('score');act('finish')
all('pick','aa');act('lock');all('actual','aa')
const beforeClear=s
act('clearHistory')
assert.deepEqual(s,{...beforeClear,history:[],batches:[]})
assert.deepEqual(pending(s),{start:0,end:0,count:0,net:0})
assert.throws(()=>act('clearHistory'))
act('score');act('finish')
assert.equal(s.history[0].number,1)
assert.equal(pending(s).net,2)
act('settle',pending(s))
assert.equal(s.batches.length,1)
const old=fresh()
old.questions=[
  {id:1,title:'这次能达成目标吗？',a:'能',b:'不能'},
  {id:2,title:'会在约定时间前完成吗？',a:'会',b:'不会'},
  {id:3,title:'结果是奇数还是偶数？',a:'奇数',b:'偶数'},
  {id:4,title:'结果会超过约定数值吗？',a:'会',b:'不会'}
]
assert.equal(migrate(old).questions[0].title,'赢还是输？')
assert.equal(migrate(old).questions[3].title,'KDA加起来是奇数还是偶数？')
const custom={...old,questions:old.questions.map((q,i)=>i?q:{...q,title:'改过的题'})}
assert.equal(migrate(custom).questions[0].title,'改过的题')
assert.equal(migrate({...old,stage:'actual'}).questions[0].title,'这次能达成目标吗？')
console.log('All 16 score combinations, edits, locks, settlement isolation and ties passed')

