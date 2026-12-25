import { endpoint, record, requireValid } from './_shared.js'

export default endpoint(async (db, me, action, { amount, requestId }) => {
  requireValid(typeof requestId === 'string' && /^[a-f0-9-]{36}$/i.test(requestId))
  return record(db, me.id, amount, 'app:' + requestId)
})