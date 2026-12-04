import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { PGlite } from '@electric-sql/pglite'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { emailOTP, organization } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { build } from 'esbuild'

import { afterSignIn, signInPath } from '../app/lib/auth/return-to.ts'
import * as schema from '../app/lib/db/schema/index.ts'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../', import.meta.url))
const ddl = execFileSync(
	process.execPath,
	[
		fileURLToPath(
			new URL('../node_modules/drizzle-kit/bin.cjs', import.meta.url),
		),
		'export',
		'--dialect=postgresql',
		'--schema=./app/lib/db/schema/index.ts',
	],
	{ cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH } },
)
const databaseKey = Symbol.for('belly-buddy-integration-db')

const fixtures = {
	'~/lib/db/db.server':
		'export const db = globalThis[Symbol.for("belly-buddy-integration-db")];',
	'~/lib/auth/auth.server': `export const auth = { api: { async getSession({ headers }) {
    const id = headers.get('x-fixture-user');
    return id ? { user: { id, role: id === 'admin' ? 'admin' : 'user' } } : null;
  } } };`,
}

async function loadRoute(path, overrides = {}) {
	// Use the actual route and SQL. Replace only the session and database adapters.
	const bundle = await build({
		absWorkingDir: root,
		entryPoints: [path],
		write: false,
		bundle: true,
		packages: 'external',
		platform: 'node',
		format: 'cjs',
		plugins: [
			{
				name: 'offline-fixtures',
				setup(context) {
					context.onResolve(
						{ filter: /^~\/lib\/(auth\/auth\.server|db\/db\.server)$/ },
						args => ({
							path: args.path,
							namespace: 'fixture',
						}),
					)
					context.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({
						contents: overrides[args.path] ?? fixtures[args.path],
					}))
				},
			},
		],
	})
	const module = { exports: {} }
	new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
		require,
		module,
		module.exports,
	)
	return module.exports
}

async function openDatabase(context) {
	const client = new PGlite()
	context.after(() => client.close())
	await client.exec(ddl)
	const db = drizzle(client, { schema })
	const now = new Date()
	await db.insert(schema.user).values(
		['host', 'guest', 'third', 'admin'].map(id => ({
			id,
			name: id,
			email: `${id}@offline.invalid`,
			emailVerified: true,
			createdAt: now,
			updatedAt: now,
		})),
	)
	return { db, client }
}

test('meetup discovery, handoff, recruitment and moderation use the actual database schema', async t => {
	const { db } = await openDatabase(t)
	globalThis[databaseKey] = db
	t.after(() => {
		delete globalThis[databaseKey]
	})
	const [
		home,
		rooms,
		membership,
		restaurants,
		reports,
		details,
		personalRooms,
	] = await Promise.all([
		loadRoute('app/routes/web/index/route.tsx'),
		loadRoute('app/routes/web/api/group.ts'),
		loadRoute('app/routes/web/api/membership.ts'),
		loadRoute('app/routes/web/api/restaurant.ts'),
		loadRoute('app/routes/web/api/report.ts'),
		loadRoute('app/routes/web/restaurant/route.tsx'),
		loadRoute('app/routes/web/my-rooms/route.tsx'),
	])

	const startsIn = minutes => new Date(Date.now() + minutes * 60_000)
	const [noodles, curry] = await db
		.insert(schema.restaurant)
		.values([
			{ name: '木柵手工麵', address: '指南路', cuisineType: '台式' },
			{ name: 'Caribbean Curry', address: '指南路', cuisineType: 'Curry' },
		])
		.returning()
	const [soon, later, started, unscheduled, full] = await db
		.insert(schema.group)
		.values([
			{
				name: '午餐100%自付',
				creatorId: 'host',
				restaurantID: noodles.id,
				startTime: startsIn(10),
				numofPeople: 2,
				proposedBudget: 120,
			},
			{
				name: '晚餐',
				creatorId: 'host',
				restaurantID: curry.id,
				startTime: startsIn(20),
				numofPeople: 4,
				proposedBudget: 300,
			},
			{
				name: '舊飯局',
				creatorId: 'host',
				startTime: startsIn(-20),
				numofPeople: 3,
			},
			{
				name: '時間未定',
				creatorId: 'host',
				restaurantID: noodles.id,
				startTime: null,
				numofPeople: 3,
			},
			{
				name: '客滿',
				creatorId: 'host',
				startTime: startsIn(8),
				numofPeople: 2,
			},
		])
		.returning()
	await db.insert(schema.groupMember).values([
		...[soon, later, started, unscheduled, full].map(room => ({
			groupId: room.id,
			userId: 'host',
			role: 'Admin',
		})),
		{ groupId: full.id, userId: 'third' },
	])
	await db
		.insert(schema.rating)
		.values({ restaurantId: noodles.id, userId: 'guest', score: 4 })

	const origin = 'http://offline.invalid'
	const search = filters =>
		home.loader({
			request: new Request(`${origin}/?${new URLSearchParams(filters)}`, {
				headers: { 'x-fixture-user': 'guest' },
			}),
		})
	const ids = result => result.activeGroups.map(room => room.id)
	const submit = (handler, viewer, method, id, fields = {}) =>
		handler.action({
			request: new Request(`${origin}/api/fixture/${id}`, {
				method,
				headers: { 'x-fixture-user': viewer },
				body: new URLSearchParams(fields),
			}),
			params: { id },
		})
	const findRoom = id =>
		db.query.group.findFirst({ where: eq(schema.group.id, id) })

	await t.test(
		'matches restaurant keywords and budget, ignores past/full rooms, and preserves safe search URLs',
		async () => {
			assert.deepEqual(ids(await search({})), [
				soon.id,
				later.id,
				unscheduled.id,
			])
			assert.deepEqual(ids(await search({ q: '木柵' })), [
				soon.id,
				unscheduled.id,
			])
			assert.deepEqual(ids(await search({ q: 'curry', budget: '299' })), [])
			assert.deepEqual(ids(await search({ q: 'curry', budget: '300' })), [
				later.id,
			])
			assert.deepEqual(ids(await search({ q: '%' })), [soon.id])
			assert.deepEqual(ids(await search({ budget: '0' })), [])
			assert.equal(
				(await search({ q: '木柵' })).restaurantRatings[noodles.id],
				4,
			)

			const url = '/?q=%E6%9C%A8%E6%9F%B5&budget=200'
			assert.equal(
				afterSignIn(
					new Request(origin + signInPath(new Request(origin + url))),
				),
				url,
			)
			assert.equal(
				afterSignIn(new Request(origin + '/auth?next=%2F%2Fexample.invalid')),
				'/',
			)

			await db.insert(schema.group).values(
				Array.from({ length: 13 }, (_, index) => ({
					name: `分頁飯局 ${index}`,
					creatorId: 'host',
					numofPeople: 5,
					startTime: startsIn(30 + index),
				})),
			)
			const first = await search({ q: '分頁飯局' })
			assert.equal(first.activeGroups.length, 12)
			assert.equal(first.hasNext, true)
			assert.equal(
				(await search({ q: '分頁飯局', page: '2' })).activeGroups.length,
				1,
			)
		},
	)

	await t.test(
		'enforces start time, transfers the host, and pauses recruiting without removing members',
		async () => {
			assert.match(
				(await submit(membership, 'guest', 'POST', started.id)).err,
				/開始時間/,
			)
			assert.ok((await submit(membership, 'guest', 'POST', soon.id)).msg)
			assert.match(
				(await submit(membership, 'third', 'POST', soon.id)).err,
				/已滿/,
			)
			assert.ok(
				(
					await submit(rooms, 'host', 'DELETE', soon.id, {
						action: 'assign',
						newAdminId: 'guest',
					})
				).msg,
			)
			assert.equal((await findRoom(soon.id)).creatorId, 'guest')
			assert.equal((await findRoom(soon.id)).status, 'active')

			assert.match(
				(await submit(rooms, 'host', 'PATCH', soon.id, { action: 'close' }))
					.err,
				/只有房主/,
			)
			assert.ok(
				(await submit(rooms, 'guest', 'PATCH', soon.id, { action: 'close' }))
					.msg,
			)
			assert.deepEqual(ids(await search({ q: '100%' })), [])
			assert.match(
				(await submit(membership, 'third', 'POST', soon.id)).err,
				/不開放/,
			)
			const remaining = await db.query.groupMember.findMany({
				where: eq(schema.groupMember.groupId, soon.id),
			})
			assert.deepEqual(
				remaining.map(member => member.userId),
				['guest'],
			)
			assert.ok(
				(await submit(rooms, 'guest', 'PATCH', soon.id, { action: 'reopen' }))
					.msg,
			)
			assert.deepEqual(ids(await search({ q: '100%' })), [soon.id])
			assert.match(
				(await submit(rooms, 'host', 'PATCH', started.id, { action: 'reopen' }))
					.err,
				/開始時間/,
			)
		},
	)

	await t.test(
		'separates upcoming rooms from history without showing unrelated rooms',
		async () => {
			const [older] = await db
				.insert(schema.group)
				.values({
					name: '更早的飯局',
					creatorId: 'host',
					numofPeople: 5,
					startTime: startsIn(-50),
				})
				.returning()
			await db
				.insert(schema.groupMember)
				.values({ groupId: older.id, userId: 'guest' })
			const historyPath = '/my-rooms?view=past'
			const myRooms = (viewer, path) =>
				personalRooms.loader({
					request: new Request(origin + path, {
						headers: { 'x-fixture-user': viewer },
					}),
				})
			const hostHistory = await myRooms('host', historyPath)
			assert.deepEqual(
				hostHistory.myGroups.map(room => room.id),
				[started.id, older.id],
			)
			const guestHistory = await myRooms('guest', historyPath)
			assert.deepEqual(
				guestHistory.myGroups.map(room => room.id),
				[older.id],
			)
			assert.deepEqual(guestHistory.transferCandidates, [])
			const upcoming = await myRooms('host', '/my-rooms')
			assert.ok(upcoming.myGroups.some(room => room.id === unscheduled.id))
			assert.ok(
				upcoming.myGroups.every(
					room => ![started.id, older.id].includes(room.id),
				),
			)
			assert.equal(
				afterSignIn(
					new Request(origin + signInPath(new Request(origin + historyPath))),
				),
				historyPath,
			)
		},
	)

	await t.test(
		'updates only the selected restaurant and keeps dependent data and unique reports',
		async () => {
			await assert.rejects(
				submit(restaurants, 'guest', 'PUT', noodles.id, {
					name: '新名稱',
					address: '新地址',
				}),
				response => response.status === 302,
			)
			assert.ok(
				(
					await submit(restaurants, 'admin', 'PUT', noodles.id, {
						name: noodles.name,
						address: '新地址',
						rating: '0',
					})
				).msg,
			)
			const updated = await db.query.restaurant.findFirst({
				where: eq(schema.restaurant.id, noodles.id),
			})
			assert.equal(updated.rating, 0)
			assert.equal(updated.phone, null)
			assert.equal((await findRoom(soon.id)).restaurantID, noodles.id)
			assert.match(
				(await submit(restaurants, 'admin', 'DELETE', noodles.id)).err,
				/無法刪除/,
			)
			assert.ok(
				(
					await submit(reports, 'guest', 'POST', started.id, {
						reason: '測試檢舉',
					})
				).msg,
			)
			assert.match(
				(
					await submit(reports, 'guest', 'POST', started.id, {
						reason: '重複檢舉',
					})
				).err,
				/已經檢舉/,
			)
		},
	)

	await t.test(
		'shows only the selected restaurant’s latest feedback without author data',
		async () => {
			await db.insert(schema.rating).values([
				{ restaurantId: noodles.id, userId: 'host', score: 2 },
				{ restaurantId: noodles.id, userId: 'third', score: 99 },
				{ restaurantId: curry.id, userId: 'host', score: 5 },
			])
			await db.insert(schema.comment).values([
				...Array.from({ length: 6 }, (_, index) => ({
					restaurantId: noodles.id,
					userId: 'guest',
					content: `留言 ${index + 1}`,
					createdAt: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
				})),
				{
					restaurantId: curry.id,
					userId: 'guest',
					content: '另一家餐廳的留言',
				},
			])
			const path = `${origin}/restaurant/${soon.id}`
			const { feedback } = await details.loader({
				request: new Request(path, { headers: { 'x-fixture-user': 'guest' } }),
				params: { id: soon.id },
			})
			assert.equal(feedback.average, 3)
			assert.equal(feedback.ratingCount, 2)
			assert.deepEqual(
				feedback.comments.map(note => note.content),
				['留言 6', '留言 5', '留言 4', '留言 3', '留言 2'],
			)
			assert.ok(feedback.comments.every(note => !('userId' in note)))
			await assert.rejects(
				details.loader({ request: new Request(path), params: { id: soon.id } }),
				response => response.status === 302,
			)
		},
	)
})

test('the targeted upgrade is repeatable and never deletes existing meetups', async t => {
	const { db, client } = await openDatabase(t)
	// Convert only this in-memory fixture to the pre-upgrade shape.
	await client.exec(`
    DROP TABLE public.room_report;
    ALTER TABLE public."group"
      DROP CONSTRAINT group_restaurant_id_restaurant_res_id_fk,
      ADD CONSTRAINT group_restaurant_id_restaurant_res_id_fk
        FOREIGN KEY (restaurant_id) REFERENCES public.restaurant(res_id) ON DELETE CASCADE;
  `)
	const [restaurant] = await db
		.insert(schema.restaurant)
		.values({ name: '舊餐廳', address: '指南路' })
		.returning()
	const [room] = await db
		.insert(schema.group)
		.values({
			name: '既有飯局',
			creatorId: 'host',
			restaurantID: restaurant.id,
			numofPeople: 2,
		})
		.returning()
	const migrate = await readFile(
		new URL('../scripts/db/20261204-room-moderation.sql', import.meta.url),
		'utf8',
	)
	await client.exec(migrate)
	await client.exec(migrate)

	await assert.rejects(
		db.delete(schema.restaurant).where(eq(schema.restaurant.id, restaurant.id)),
		error => error.cause?.code === '23503' || error.code === '23503',
	)
	assert.ok(
		await db.query.group.findFirst({ where: eq(schema.group.id, room.id) }),
	)
	assert.ok(
		await db
			.insert(schema.report)
			.values({
				roomId: room.id,
				roomName: room.name,
				reporterId: 'guest',
				reason: '升級後測試',
			})
			.returning(),
	)
})

test('account updates only the signed-in user through Better Auth and forwards session cookies', async t => {
	const { db } = await openDatabase(t)
	const origin = 'http://offline.invalid'
	const auth = betterAuth({
		baseURL: origin,
		secret: 'isolated-test-value-not-a-deployment-secret',
		database: drizzleAdapter(db, { provider: 'pg' }),
		emailAndPassword: { enabled: true },
		plugins: [organization({ teams: { enabled: true } })],
	})
	const key = Symbol.for('belly-buddy-test-auth')
	globalThis[key] = auth
	t.after(() => {
		delete globalThis[key]
	})
	const account = await loadRoute('app/routes/web/account/route.tsx', {
		'~/lib/auth/auth.server':
			'export const auth = globalThis[Symbol.for("belly-buddy-test-auth")];',
	})
	const email = 'nickname-test@offline.invalid'
	const signedUp = await auth.api.signUpEmail({
		body: {
			name: '原暱稱',
			email,
			password: 'ephemeral-account-test-password',
		},
		asResponse: true,
	})
	assert.equal(signedUp.status, 200)
	const cookie = signedUp.headers
		.getSetCookie()
		.map(item => item.split(';', 1)[0])
		.join('; ')
	assert.ok(cookie)
	const submit = (fields, headers = {}) =>
		account.action({
			request: new Request(origin + '/account', {
				method: 'POST',
				headers,
				body: new URLSearchParams(fields),
			}),
		})

	await assert.rejects(
		submit(
			{ name: '跨站修改' },
			{
				Cookie: cookie,
				Origin: 'https://external.invalid',
			},
		),
		response => response.status === 403,
	)
	await assert.rejects(
		submit({ name: '未登入' }),
		response =>
			response.status === 302 &&
			response.headers.get('location') === '/auth?next=%2Faccount',
	)
	assert.match((await submit({ name: '  ' }, { Cookie: cookie })).err, /暱稱/)
	const result = await submit(
		{
			name: ' 新暱稱 ',
			id: 'host',
			email: 'ignored@offline.invalid',
			role: 'admin',
		},
		{ Cookie: cookie, Origin: origin },
	)
	assert.equal(result.data.msg, '暱稱已更新')
	assert.ok(result.init.headers.getSetCookie().length)
	const updated = await db.query.user.findFirst({
		where: eq(schema.user.email, email),
	})
	assert.equal(updated.name, '新暱稱')
	assert.notEqual(updated.role, 'admin')
	assert.equal(
		(await db.query.user.findFirst({ where: eq(schema.user.id, 'host') })).name,
		'host',
	)
})

test('OTP resend migration retains the newest code and reissued codes are single-use', async t => {
	const { db, client } = await openDatabase(t)
	// Simulate a legacy database with duplicate temporary records, never real mail.
	await client.exec(
		'DROP INDEX public.verification_sign_in_otp_identifier_uidx',
	)
	const legacy = 'sign-in-otp-legacy@offline.invalid'
	const now = Date.now()
	await db.insert(schema.verification).values([
		{
			id: 'old-sign-in-code',
			identifier: legacy,
			value: 'old:0',
			createdAt: new Date(now - 1000),
			expiresAt: new Date(now + 300_000),
		},
		{
			id: 'new-sign-in-code',
			identifier: legacy,
			value: 'new:0',
			createdAt: new Date(now),
			expiresAt: new Date(now + 301_000),
		},
		{
			id: 'other-flow-one',
			identifier: 'other-flow',
			value: 'one',
			expiresAt: new Date(now + 300_000),
		},
		{
			id: 'other-flow-two',
			identifier: 'other-flow',
			value: 'two',
			expiresAt: new Date(now + 300_000),
		},
	])
	const upgrade = await readFile(
		new URL('../scripts/db/20261204-otp-resend.sql', import.meta.url),
		'utf8',
	)
	await client.exec(upgrade)
	await client.exec(upgrade)
	const legacyCodes = await db.query.verification.findMany({
		where: eq(schema.verification.identifier, legacy),
	})
	assert.deepEqual(
		legacyCodes.map(record => record.id),
		['new-sign-in-code'],
	)
	assert.equal(
		(
			await db.query.verification.findMany({
				where: eq(schema.verification.identifier, 'other-flow'),
			})
		).length,
		2,
	)

	const sent = []
	const auth = betterAuth({
		baseURL: 'http://offline.invalid',
		secret: 'isolated-otp-test-secret-never-used-in-production',
		database: drizzleAdapter(db, { provider: 'pg' }),
		plugins: [
			emailOTP({
				expiresIn: 300,
				generateOTP: () => String(101010 + sent.length),
				async sendVerificationOTP(message) {
					sent.push(message)
				},
			}),
		],
	})
	const email = 'otp-test@offline.invalid'
	const send = () =>
		auth.api.sendVerificationOTP({
			body: { email, type: 'sign-in' },
			asResponse: true,
		})
	const login = otp =>
		auth.api.signInEmailOTP({ body: { email, otp }, asResponse: true })
	assert.equal((await send()).status, 200)
	assert.equal((await send()).status, 200)
	assert.equal(sent.length, 2)

	const identifier = `sign-in-otp-${email}`
	assert.equal(
		(
			await db.query.verification.findMany({
				where: eq(schema.verification.identifier, identifier),
			})
		).length,
		1,
	)
	assert.equal((await login(sent[0].otp)).status, 400)
	const authenticated = await login(sent[1].otp)
	assert.equal(authenticated.status, 200)
	assert.ok(authenticated.headers.getSetCookie().length)
	assert.ok(
		(await db.query.user.findFirst({ where: eq(schema.user.email, email) }))
			.emailVerified,
	)
	assert.equal((await login(sent[1].otp)).status, 400)

	assert.equal((await send()).status, 200)
	await db
		.update(schema.verification)
		.set({ expiresAt: new Date(now - 1000) })
		.where(eq(schema.verification.identifier, identifier))
	assert.equal((await login(sent[2].otp)).status, 400)
})

test('the Better Auth schema upgrade keeps legacy team membership and is repeatable', async t => {
	const { db, client } = await openDatabase(t)
	const createdAt = new Date()
	await db
		.insert(schema.organization)
		.values({ id: 'org', slug: 'org', name: '測試組織', createdAt })
	await db
		.insert(schema.team)
		.values({ id: 'team', name: '測試小組', organizationId: 'org', createdAt })
	await db.insert(schema.member).values({
		id: 'legacy',
		organizationId: 'org',
		userId: 'host',
		role: 'member',
		teamId: 'team',
		createdAt,
	})
	await client.exec(`
		DROP TABLE public.team_member;
		ALTER TABLE public.session DROP COLUMN active_team_id;
		ALTER TABLE public.invitation DROP COLUMN created_at;
		ALTER TABLE public.team DROP COLUMN member_count;
	`)
	const upgrade = await readFile(
		new URL('../scripts/db/20261204-auth-team-schema.sql', import.meta.url),
		'utf8',
	)
	await client.exec(upgrade)
	await client.exec(upgrade)
	const members = await db.query.teamMember.findMany({
		where: eq(schema.teamMember.teamId, 'team'),
	})
	assert.deepEqual(
		members.map(member => member.userId),
		['host'],
	)
	assert.equal(
		(await db.query.team.findFirst({ where: eq(schema.team.id, 'team') }))
			.memberCount,
		1,
	)
})
