import punish from '../core/punisher.js'
import { state } from '../core/registrar.js'
import config from '../core/config.js'

const UINT32_RANGE = 0x100000000
const UINT32_MASK = 0xffffffff
const UINT64_RANGE = 1n << 64n
const UINT64_MASK = UINT64_RANGE - 1n
const GOLDEN32 = 0x9e3779b9
const GOLDEN64 = 0x9e3779b97f4a7c15n

function createEntropySeed() {
	return (BigInt(Date.now()) << 32n) ^ BigInt(Math.floor(Math.random() * UINT32_RANGE))
}

function hashSeed64(seed) {
	if (typeof seed === 'bigint')
		return seed & UINT64_MASK

	if (typeof seed === 'number') {
		if (!Number.isFinite(seed))
			punish('Seed must be a finite number', 'type', state.line, String(seed))

		if (Number.isSafeInteger(seed))
			return BigInt(seed) & UINT64_MASK

		const buffer = new ArrayBuffer(8)
		const view = new DataView(buffer)
		view.setFloat64(0, seed, true)

		let hash = 0xcbf29ce484222325n
		for (let i = 0; i < 8; i++) {
			hash ^= BigInt(view.getUint8(i))
			hash = (hash * 0x100000001b3n) & UINT64_MASK
		}
		return hash
	}

	if (typeof seed === 'string' || typeof seed === 'boolean' || seed === null) {
		let hash = 0xcbf29ce484222325n
		const addByte = byte => {
			hash ^= BigInt(byte & 0xff)
			hash = (hash * 0x100000001b3n) & UINT64_MASK
		}

		if (typeof seed === 'string') {
			addByte(0x53)
			for (let i = 0; i < seed.length; i++) {
				const code = seed.charCodeAt(i)
				addByte(code)
				addByte(code >>> 8)
			}
		} else if (typeof seed === 'boolean') {
			addByte(0x42)
			addByte(seed ? 1 : 0)
		} else {
			addByte(0x4e)
		}

		return hash
	}

	punish('Seed must be a number, bigint, string, boolean, or null', 'type', state.line, typeof seed)
}

function mix32(value) {
	value = (value + GOLDEN32) | 0

	let mixed = value ^ (value >>> 16)
	mixed = Math.imul(mixed, 0x21f0aaad)
	mixed ^= mixed >>> 15
	mixed = Math.imul(mixed, 0x735a2d97)

	return (mixed ^ (mixed >>> 15)) >>> 0
}

// SplitMix64 output permutation. Every operation is invertible modulo 2^64.
function mix64(value) {
	let mixed = (value + GOLDEN64) & UINT64_MASK
	mixed = ((mixed ^ (mixed >> 30n)) * 0xbf58476d1ce4e5b9n) & UINT64_MASK
	mixed = ((mixed ^ (mixed >> 27n)) * 0x94d049bb133111ebn) & UINT64_MASK
	return (mixed ^ (mixed >> 31n)) & UINT64_MASK
}

function rotateLeft64(value, distance) {
	const shift = BigInt(distance)
	return ((value << shift) | (value >> (64n - shift))) & UINT64_MASK
}

export class SeedSequence {
	constructor(masterSeed = createEntropySeed(), capacity = 1_000_000, bits = 64) {
		if (bits !== 32 && bits !== 64)
			punish('Seed width must be either 32 or 64 bits', 'runtime', state.line, String(bits))

		if (typeof capacity === 'number') {
			if (!Number.isSafeInteger(capacity))
				punish('Capacity must be a safe integer or bigint', 'type', state.line, String(capacity))
			capacity = BigInt(capacity)
		}

		if (typeof capacity !== 'bigint' || capacity < 1n || capacity > (1n << BigInt(bits)))
			punish(`Capacity must be between 1 and 2^${bits}`, 'runtime', state.line, String(capacity))

		this.masterSeed = hashSeed64(masterSeed)
		this.capacity = capacity
		this.bits = bits
		this.position = 0n
	}

	at(index) {
		if (typeof index === 'number') {
			if (!Number.isSafeInteger(index))
				punish('Seed index must be a safe integer or bigint', 'type', state.line, String(index))
			index = BigInt(index)
		}

		if (typeof index !== 'bigint' || index < 0n || index >= this.capacity)
			punish('Seed index is outside this sequence capacity', 'runtime', state.line, String(index))

		if (this.bits === 32) {
			const input = Number((this.masterSeed + index) & 0xffffffffn)
			return mix32(input)
		}

		return mix64((this.masterSeed + index) & UINT64_MASK)
	}

	next() {
		if (this.position >= this.capacity)
			punish('SeedSequence capacity exhausted', 'runtime', state.line, String(this.position))

		return this.at(this.position++)
	}

	reset() {
		this.position = 0n
	}
}

export class RNG {
	constructor(seed = createEntropySeed()) {
		this.seed = seed
		this.seedValue = hashSeed64(seed)
		this.normalCache = null
	}

	static create(seed, algorithm = 'mulberry32', ...parameters) {
		return createRNG(seed, algorithm, ...parameters)
	}

	nextUint32() {
		punish('nextUint32() must be implemented by an RNG engine', 'runtime', state.line, this.constructor.name)
	}

	next() {
		const high = this.nextUint32() >>> 5
		const low = this.nextUint32() >>> 6
		return (high * 0x4000000 + low) / 0x20000000000000
	}

	nextClosed() {
		return this.nextUint32() / UINT32_MASK
	}

	integer(lower, upper) {
		if (!Number.isSafeInteger(lower) || !Number.isSafeInteger(upper) || upper < lower)
			punish('Integer bounds must be safe integers, with upper >= lower', 'type', state.line, `[${upper}, ${lower}]`)

		const span = upper - lower + 1
		if (span > UINT32_RANGE)
			punish('Integer interval cannot contain more than 2^32 values', 'runtime', state.line, String(span))

		const limit = Math.floor(UINT32_RANGE / span) * span
		let value

		do {
			value = this.nextUint32()
		} while (value >= limit)

		return lower + (value % span)
	}

	normal(mean = 0, standardDeviation = 1) {
		if (!Number.isFinite(mean) || !Number.isFinite(standardDeviation) || standardDeviation < 0)
			punish('Invalid normal distribution parameters', 'type', state.line, `${mean}, ${standardDeviation}`)

		if (standardDeviation === 0)
			return mean

		if (this.normalCache !== null) {
			const value = this.normalCache
			this.normalCache = null
			return mean + value * standardDeviation
		}

		const first = 1 - this.next()
		const second = this.next()
		const radius = Math.sqrt(-2 * Math.log(first))
		const angle = 2 * Math.PI * second
		const value = radius * Math.cos(angle)

		this.normalCache = radius * Math.sin(angle)
		return mean + value * standardDeviation
	}

	exponential(rate = 1) {
		if (!Number.isFinite(rate) || rate <= 0)
			punish('Exponential rate must be positive and finite', 'type', state.line, String(rate))

		return -Math.log1p(-this.next()) / rate
	}
}

export class Mulberry32 extends RNG {
	constructor(seed = createEntropySeed()) {
		super(seed)
		this.state = Number(this.seedValue & 0xffffffffn)
	}

	nextUint32() {
		this.state = (this.state + 0x6d2b79f5) >>> 0
		let mixed = this.state
		mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
		return (mixed ^ (mixed >>> 14)) >>> 0
	}
}

export class MersenneTwister extends RNG {
	constructor(seed = createEntropySeed()) {
		super(seed)
		this.state = new Uint32Array(624)
		this.index = 624
		this.state[0] = Number(this.seedValue & 0xffffffffn)

		for (let i = 1; i < this.state.length; i++) {
			const previous = this.state[i - 1]
			this.state[i] = (Math.imul(1812433253, previous ^ (previous >>> 30)) + i) >>> 0
		}
	}

	twist() {
		for (let i = 0; i < 624; i++) {
			const combined = (this.state[i] & 0x80000000) | (this.state[(i + 1) % 624] & 0x7fffffff)
			const odd = combined & 1
			this.state[i] = this.state[(i + 397) % 624] ^ (combined >>> 1) ^ (odd ? 0x9908b0df : 0)
		}

		this.index = 0
	}

	nextUint32() {
		if (this.index >= 624)
			this.twist()

		let value = this.state[this.index++]
		value ^= value >>> 11
		value ^= (value << 7) & 0x9d2c5680
		value ^= (value << 15) & 0xefc60000
		value ^= value >>> 18

		return value >>> 0
	}
}

export class PCG32 extends RNG {
	constructor(seed = createEntropySeed(), sequence = 54n) {
		super(seed)

		const sequenceValue = hashSeed64(sequence)
		this.increment = ((sequenceValue << 1n) | 1n) & UINT64_MASK
		this.state = 0n

		this.nextUint32()
		this.state = (this.state + this.seedValue) & UINT64_MASK
		this.nextUint32()
	}

	nextUint32() {
		const previous = this.state
		this.state = (previous * 6364136223846793005n + this.increment) & UINT64_MASK

		const shifted = Number((((previous >> 18n) ^ previous) >> 27n) & 0xffffffffn)
		const rotation = Number(previous >> 59n)

		return ((shifted >>> rotation) | (shifted << ((-rotation) & 31))) >>> 0
	}
}

export class Xoroshiro128StarStar extends RNG {
	constructor(seed = createEntropySeed()) {
		super(seed)
		this.state0 = mix64(this.seedValue)
		this.state1 = mix64((this.seedValue + GOLDEN64) & UINT64_MASK)
	}

	nextUint64() {
		const first = this.state0
		let second = this.state1
		const result = (rotateLeft64((first * 5n) & UINT64_MASK, 7) * 9n) & UINT64_MASK

		second ^= first
		this.state0 = (rotateLeft64(first, 24) ^ second ^ ((second << 16n) & UINT64_MASK)) & UINT64_MASK
		this.state1 = rotateLeft64(second, 37)

		return result
	}

	nextUint32() {
		return Number(this.nextUint64() >> 32n)
	}
}
// The chaotic custom generator. obfuscate(seed) returns a
// 1024-bit binary string (32 chunks of 32 bits). the RNG buffers that
// string and serves 32-bit chunks, so 32 nextUint32() calls amortize
// one expensive obfuscate() call.
export class Oblivion extends RNG {
	static #hash(seed) {
		seed = seed.toString()
		let out = ''
		let buffer = seed.codePointAt(0)
		for (let round = 1; round < 5; round++) {
			buffer += seed.codePointAt(round % seed.length)
			for (let i = 1; i <= 128; i++) {
				let previousBuffer = buffer
				buffer ^= buffer >>> 13
				buffer = Math.imul(previousBuffer, buffer ^ previousBuffer)
					^ (buffer << 17 | buffer >>> 15)
				buffer = (buffer ^ (buffer * seed.codePointAt((i - 1) % seed.length))) >>> 0
			}
			buffer ^= buffer >>> 13
			buffer = Math.imul(buffer, 0xc2b2ae35)
			buffer ^= buffer >>> 16
			out += buffer.toString(16).padStart(8, '0')
		}
		return out
	}

	static #obfuscate(seed) {
		let base = Oblivion.#hash(seed)
		let buffer = seed.toString().codePointAt(0)
		let suffer = ""
		for (let i = 1; i <= base.length; i++) {
			let previousBuffer = buffer + base.codePointAt((i - 1) % base.length)
			buffer =
				parseInt(
					buffer
						.toString(16)
						.padStart(8, '0')
						.split('')
						.reverse()
						.join(''),
					16
				) >>> 0
			const irrational =
				(Math.PI * (buffer ^ previousBuffer) * (i + Math.E))
					.toString()
					.replace('.', '')
			buffer ^= buffer >>> (base.codePointAt(base.length - i) % 5 + 1)
			buffer = (parseInt(irrational, seed.toString().codePointAt(i - 1) % 32 + 4)).toString()
			buffer = Oblivion.#hash(parseInt(buffer + `${Math.sqrt(i + 2 * Math.E)}`, 36))

			buffer ^= previousBuffer >> 17
			buffer ^= Math.imul(
				base.codePointAt(i - 1),
				buffer ^ previousBuffer
			)
			buffer = ((buffer << 15) | (buffer >>> 17)) ^ base.codePointAt(i - 1)
			buffer ^= (
				base.codePointAt(i - 1) *
				base.codePointAt(base.length - i)
			) >>> 0
			const h = Oblivion.#hash(Oblivion.#hash(buffer.toString()) + buffer.toString())
			buffer ^= parseInt(h.slice(0, 8), 16) >>> 0
			suffer += (buffer >>> 0)
				.toString(2)
				.padStart(32, '0')
		}
		return suffer
	}

	constructor(seed = createEntropySeed()) {
		super(seed)
		this.cursor = 0
		this.offset = Number(this.seedValue & 0xffffffffn)
		this.buffer = ''
	}

	nextUint32() {
		if (this.buffer.length < 32) {
			this.buffer += Oblivion.#obfuscate(this.offset + this.cursor++)
		}
		const chunk = this.buffer.slice(0, 32)
		this.buffer = this.buffer.slice(32)
		return parseInt(chunk, 2) >>> 0
	}
}

const RNG_ENGINES = {
	mulberry32: Mulberry32,
	mt19937: MersenneTwister,
	pcg32: PCG32,
	'xoroshiro128**': Xoroshiro128StarStar,
	oblivion: Oblivion,
}

export function createRNG(seed, algorithm = 'mulberry32', ...parameters) {
	const Engine = typeof algorithm === 'function' ? algorithm : RNG_ENGINES[algorithm]
	if (!Engine)
		punish(`Unknown RNG engine: ${algorithm}`, 'runtime', state.line, String(algorithm))

	return new Engine(seed, ...parameters)
}

export function resolveStochasticProperties(stoche, seed, defaultStoche) {
	const settings = config.settings?.stochastic_settings ?? {}
	const resolvedSeed = seed ?? (
		settings.default_seed === false || settings.default_seed == null
			? Math.random() * Date.now()
			: settings.default_seed
	)
	const engine = settings.engine ?? 'mulberry32'

	return {
		stoche: stoche ?? defaultStoche,
		seed: resolvedSeed,
		rng: RNG.create(resolvedSeed, engine),
		explicit: {
			stoche: stoche != null,
			seed: seed != null,
		},
	}
}

export function mergeStochasticProperties(A, B) {
	const left = A.stochastic
	const right = B.stochastic

	return {
		stoche: left.explicit.stoche
			? left.stoche
			: right.explicit.stoche
				? right.stoche
				: left.stoche,
		seed: left.explicit.seed
			? left.seed
			: right.explicit.seed
				? right.seed
				: left.seed,
	}
}

export { mix32, mix64, hashSeed64 }