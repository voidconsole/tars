import punish from '../core/punisher.js'
import { state } from '../core/registrar.js'
import { RNG, Mulberry32 } from './rngs.js'

function readRange(range) {
	if (!Array.isArray(range) || range.length !== 2)
		punish('Expected an interval in the form [upper, lower]', 'type', state.line, String(range))

	const [lower, upper] = range
	if (!Number.isFinite(upper) || !Number.isFinite(lower) || upper < lower)
		punish('Interval bounds must be finite, with upper >= lower', 'type', state.line, `[ ${lower}, ${upper}]`)
	if (!Number.isFinite(upper - lower))
		punish('Interval width must be finite', 'runtime', state.line, `[ ${lower}, ${upper}]`)

	return { upper, lower }
}

function resolveRNG(seed) {
	return seed instanceof RNG ? seed : new Mulberry32(seed)
}

export function uniform(range, seed) {
	const { upper, lower } = readRange(range)
	const rng = resolveRNG(seed)
	return lower + rng.next() * (upper - lower)
}

export function closedUniform(range, seed) {
	const { upper, lower } = readRange(range)
	const rng = resolveRNG(seed)
	return lower + rng.nextClosed() * (upper - lower)
}

export function gaussian(range, seed, mean, standardDeviation) {
	const { upper, lower } = readRange(range)
	const rng = resolveRNG(seed)

	mean ??= lower + (upper - lower) / 2
	standardDeviation ??= (upper - lower) / 6

	if (!Number.isFinite(mean) || !Number.isFinite(standardDeviation) || standardDeviation < 0)
		punish('Invalid Gaussian distribution parameters', 'type', state.line, `${mean}, ${standardDeviation}`)

	if (standardDeviation === 0) {
		if (mean < lower || mean > upper)
			punish('Gaussian mean lies outside the interval', 'runtime', state.line, String(mean))
		return mean
	}

	for (let attempt = 0; attempt < 10000; attempt++) {
		const value = rng.normal(mean, standardDeviation)
		if (value >= lower && value <= upper)
			return value
	}

	punish('Gaussian rejection sampler exceeded its attempt limit', 'runtime', state.line, `[ ${lower}, ${upper}]`)
}

export function exponential(range, seed, rate = 1) {
	const { upper, lower } = readRange(range)
	if (lower < 0)
		punish('Exponential distribution requires non-negative bounds', 'runtime', state.line, `[ ${lower}, ${upper}]`)
	if (!Number.isFinite(rate) || rate <= 0)
		punish('Exponential rate must be positive and finite', 'type', state.line, String(rate))
	if (upper === lower)
		return lower

	const rng = resolveRNG(seed)
	const scaledWidth = rate * (upper - lower)
	if (scaledWidth === 0)
		return lower + rng.next() * (upper - lower)

	const probabilityMass = -Math.expm1(-scaledWidth)
	return lower - Math.log1p(-rng.next() * probabilityMass) / rate
}

export function poisson(range, seed, lambda) {
	const { upper, lower } = readRange(range)
	const minimum = Math.max(0, Math.ceil(lower))
	const maximum = Math.floor(upper)

	if (minimum > maximum)
		punish('Poisson interval contains no non-negative integers', 'runtime', state.line, `[ ${lower}, ${upper}]`)
	if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum))
		punish('Poisson bounds must be safe integers', 'type', state.line, `[${minimum}, ${maximum}]`)
	if (!Number.isFinite(lambda) || lambda < 0)
		punish('Poisson lambda must be non-negative and finite', 'type', state.line, String(lambda))
	if (maximum - minimum + 1 > 1_000_000)
		punish('Poisson interval is too wide to sample directly', 'runtime', state.line, String(maximum - minimum + 1))

	if (lambda === 0) {
		if (minimum === 0)
			return 0
		punish('A zero-lambda Poisson distribution has no mass in this interval', 'runtime', state.line, `[${minimum}, ${maximum}]`)
	}

	const count = maximum - minimum + 1
	const logWeights = new Float64Array(count)
	const logLambda = Math.log(lambda)
	const mode = Math.min(maximum, Math.max(minimum, Math.floor(lambda)))
	const modeIndex = mode - minimum

	// Anchor at the mode, then use adjacent probability ratios.
	// This avoids subtracting two enormous log-factorials in the tails.
	logWeights[modeIndex] = 0

	for (let value = mode + 1; value <= maximum; value++) {
		logWeights[value - minimum] =
			logWeights[value - minimum - 1] + logLambda - Math.log(value)
	}

	for (let value = mode - 1; value >= minimum; value--) {
		logWeights[value - minimum] =
			logWeights[value - minimum + 1] + Math.log(value + 1) - logLambda
	}

	const weights = new Float64Array(count)
	let totalWeight = 0

	for (let i = 0; i < count; i++) {
		weights[i] = Math.exp(logWeights[i])
		totalWeight += weights[i]
	}

	const target = resolveRNG(seed).next() * totalWeight
	let cumulativeWeight = 0

	for (let i = 0; i < count; i++) {
		cumulativeWeight += weights[i]
		if (target < cumulativeWeight)
			return minimum + i
	}

	return maximum
}