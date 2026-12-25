export async function request(action, payload = {}, route = 'user-action') {
  const initData = window.Telegram?.WebApp?.initData
  if (!initData) throw new Error('Открой Family Water в Telegram')
  const response = await fetch('/api/' + route, {
    method:'POST', headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ initData, action, payload }), signal:AbortSignal.timeout(15000)
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error || 'Не удалось сохранить'), { denied: response.status === 403 })
  return data
}

export const showToast = message => window.dispatchEvent(new CustomEvent('notice', { detail:message }))
async function callAdminApi(action,payload) {
  try { return await request(action,payload,'admin') }
  catch (error) { return { error:error.message } }
}

export async function adminGetUsers() {
	return callAdminApi('get_users')
}
export async function adminUpdateDiamonds(targetId, amount) {
	return callAdminApi('update_diamonds', { targetId, amount })
}
export async function adminResetStreak(targetId) {
	return callAdminApi('reset_streak', { targetId })
}
export async function adminToggleBan(targetId, isBanned) {
	return callAdminApi('toggle_ban', { targetId, isBanned })
}
export async function adminGiveItem(targetId, itemId) {
	return callAdminApi('give_item', { targetId, itemId })
}
export async function adminSendMessage(targetId, text) {
	return callAdminApi('send_message', { targetId, text })
}
export async function adminGetPrices() {
	return callAdminApi('get_prices')
}
export async function adminUpdatePrices(prices) {
	return callAdminApi('update_prices', { prices })
}
export async function adminRemoveItem(targetId, itemId) {
	return callAdminApi('remove_item', { targetId, itemId })
}
export async function adminClearInventory(targetId) {
	return callAdminApi('clear_inventory', { targetId })
}
