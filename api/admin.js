import { ADMIN_ID, endpoint, requireValid, telegram, localTime } from './_shared.js'

export default endpoint(async (supabase, me, action, payload) => {
  requireValid(me.id === ADMIN_ID, 'Нет доступа', 403)
  if (action === 'get_users') {
			const { data: users } = await supabase
				.from('users')
				.select(
					'id, first_name, diamonds, streak_days, goal_reached_date, is_banned, zone'
				)
				.order('created_at', { ascending: false }).throwOnError()

			const list = (users || []).map(u => {
        const today = localTime(u.zone).day
        return { ...u, streak_days: Date.parse(u.goal_reached_date) >= Date.parse(today)-86400000 ? u.streak_days : 0 }
      })
      const { count: familyCount } = await supabase
				.from('families')
				.select('*', { count: 'exact', head: true }).throwOnError()

			const { data: logs } = await supabase
				.from('water_logs')
				.select('amount_ml').throwOnError()

			const totalWater = (logs || []).reduce((sum, l) => sum + l.amount_ml, 0)

			return ({
				users: list,
				stats: {
					totalUsers: list.length,
					totalWater,
					totalFamilies: familyCount || 0
				}
			})
		}

		if (action === 'update_diamonds') {
			const { targetId, amount } = payload
			const { data: prof } = await supabase
				.from('users')
				.select('diamonds')
				.eq('id', targetId)
				.single().throwOnError()

			const newBalance = Math.max(0, (prof?.diamonds || 0) + Number(amount))
			await supabase
				.from('users')
				.update({ diamonds: newBalance })
				.eq('id', targetId).throwOnError()

			return ({ ok: true })
		}

		if (action === 'reset_streak') {
			const { data: target } = await supabase.from('users').select('zone').eq('id', payload.targetId).single().throwOnError()
			await supabase
				.from('users')
				.update({ streak_days: 0, goal_reached_date: null, streak_reset: localTime(target.zone).day })
				.eq('id', payload.targetId).throwOnError()

			return ({ ok: true })
		}

		if (action === 'toggle_ban') {
			await supabase
				.from('users')
				.update({ is_banned: payload.isBanned })
				.eq('id', payload.targetId).throwOnError()

			return ({ ok: true })
		}

		if (action === 'give_item') {
			await supabase
				.from('inventory')
				.insert({ user_id: payload.targetId, item_id: payload.itemId }).throwOnError()

			return ({ ok: true })
		}

		if (action === 'remove_item') {
			await supabase
				.from('inventory')
				.delete()
				.eq('user_id', payload.targetId)
				.eq('item_id', payload.itemId).throwOnError()

			return ({ ok: true })
		}

		if (action === 'clear_inventory') {
			await supabase.from('inventory').delete().eq('user_id', payload.targetId).throwOnError()

			return ({ ok: true })
		}

		if (action === 'send_message') {
			await telegram('sendMessage', { chat_id:payload.targetId,text:'✉️ Сообщение от администратора\n' + payload.text })
			return ({ ok: true })
		}

		if (action === 'update_prices') {
			await supabase
				.from('settings')
				.upsert({ id: 'shop_prices', value: payload.prices }).throwOnError()

			return ({ ok: true })
		}

		if (action === 'get_prices') {
			const { data } = await supabase
				.from('settings')
				.select('value')
				.eq('id', 'shop_prices')
				.maybeSingle().throwOnError()

			return ({ prices: data?.value || {} })
		}
  requireValid(false)
})
