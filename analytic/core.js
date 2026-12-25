import punish from '../core/punisher.js'
import { state } from '../core/registrar.js'

export class Statistics {
	constructor(data) {
		if (!Array.isArray(data))
			punish('Statistics expects an array of numbers', 'type', state.line, String(data))
		if (data.length === 0)
			punish('Statistics cannot operate on an empty array', 'runtime', state.line, '[]')
		for (let x of data)
			if (typeof x !== 'number' || !Number.isFinite(x))
				punish('Statistics only accepts finite numbers', 'type', state.line, String(x))

		this.data = data.slice()
		this.sorted = [...data].sort((a, b) => a - b)
		this._freq = null
	}

	get count() { return this.data.length }
	get min() { return this.sorted[0] }
	get max() { return this.sorted[this.sorted.length - 1] }
	get range() { return this.max - this.min }

	sum() {
		let total = 0
		for (let x of this.data) total += x
		return total
	}

	mean() {
		return this.sum() / this.count
	}

	median() {
		const n = this.sorted.length
		const mid = n >> 1
		return n % 2 === 0
			? (this.sorted[mid - 1] + this.sorted[mid]) / 2
			: this.sorted[mid]
	}

	mode() { // returns all tied values with the highest frequency
		const freq = new Map()
		let best = 0

		for (let x of this.data) {
			const c = (freq.get(x) ?? 0) + 1
			freq.set(x, c)
			if (c > best) best = c
		}

		const modes = []
		for (const [x, c] of freq)
			if (c === best) modes.push(x)
		return modes
	}

	quantile(p) { // linear interpolation, equivalent to R-7
		if (p < 0 || p > 1)
			punish('Quantile must be between 0 and 1', 'type', state.line, String(p))

		const n = this.sorted.length
		if (n === 1) return this.sorted[0]

		const index = p * (n - 1)
		const lower = Math.floor(index)
		const upper = Math.ceil(index)
		const weight = index - lower

		if (lower === upper) return this.sorted[lower]
		return this.sorted[lower] * (1 - weight) + this.sorted[upper] * weight
	}

	percentile(p) {
		if (p < 0 || p > 100)
			punish('Percentile must be between 0 and 100', 'type', state.line, String(p))
		return this.quantile(p / 100)
	}

	quartiles() {
		return {
			q1: this.quantile(0.25),
			q2: this.quantile(0.5),
			q3: this.quantile(0.75)
		}
	}

	iqr() {
		return this.quantile(0.75) - this.quantile(0.25)
	}

	variance(sample = true) {
		const n = this.count
		if (sample && n < 2)
			punish('Sample variance requires at least 2 elements', 'runtime', state.line, String(n))

		const m = this.mean()
		let total = 0
		for (let x of this.data) {
			const d = x - m
			total += d * d
		}
		return total / (sample ? n - 1 : n)
	}

	standardDeviation(sample = true) {
		return Math.sqrt(this.variance(sample))
	}

	standardError() {
		return this.standardDeviation() / Math.sqrt(this.count)
	}

	meanDeviation() {
		const m = this.mean()
		let total = 0
		for (let x of this.data) total += Math.abs(x - m)
		return total / this.count
	}

	medianDeviation() {
		const med = this.median()
		let total = 0
		for (let x of this.data) total += Math.abs(x - med)
		return total / this.count
	}

	skewness(sample = true) {
		const n = this.count
		if (sample && n < 3)
			punish('Skewness requires at least 3 elements', 'runtime', state.line, String(n))

		const m = this.mean()
		let s2 = 0, s3 = 0
		for (let x of this.data) {
			const d = x - m
			s2 += d * d
			s3 += d * d * d
		}

		const m2 = s2 / n
		if (m2 === 0) return 0
		const popSkew = (s3 / n) / m2 ** 1.5
		if (!sample) return popSkew
		return popSkew * Math.sqrt(n * (n - 1)) / (n - 2)
	}

	kurtosis(sample = true) { // excess kurtosis
		const n = this.count
		if (sample && n < 4)
			punish('Kurtosis requires at least 4 elements', 'runtime', state.line, String(n))

		const m = this.mean()
		let s2 = 0, s4 = 0
		for (let x of this.data) {
			const d = x - m
			s2 += d * d
			s4 += d * d * d * d
		}

		const m2 = s2 / n
		if (m2 === 0) return 0
		const popKurt = (s4 / n) / m2 ** 2 - 3
		if (!sample) return popKurt
		return ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * popKurt + 6)
	}

	frequency() {
		if (this._freq) return this._freq
		const freq = new Map()
		for (let x of this.data)
			freq.set(x, (freq.get(x) ?? 0) + 1)
		this._freq = freq
		return freq
	}

	histogram(bins = 10) {
		if (!Number.isInteger(bins) || bins < 1)
			punish('Histogram bins must be a positive integer', 'type', state.line, String(bins))

		const width = this.range / bins || 1
		const counts = new Array(bins).fill(0)

		for (let x of this.data) {
			const index = Math.min(bins - 1, Math.floor((x - this.min) / width))
			counts[index]++
		}
		return counts
	}

	chiSquaredUniform(bins = 10) {
		const observed = this.histogram(bins)
		const expected = this.count / bins
		let total = 0

		for (let o of observed) {
			const d = o - expected
			total += (d * d) / expected
		}
		return {
			chiSquared: total,
			degreesOfFreedom: bins - 1,
			observed,
			expected
		}
	}

	autocorrelation(lag = 1) {
		if (!Number.isInteger(lag) || lag < 1 || lag >= this.count)
			punish('Lag must be a positive integer less than the count', 'type', state.line, String(lag))

		const m = this.mean()
		const denom = this.variance(false)
		if (denom === 0) return 0

		let num = 0
		for (let i = 0; i < this.count - lag; i++)
			num += (this.data[i] - m) * (this.data[i + lag] - m)

		return (num / (this.count - lag)) / denom
	}

	describe() {
		const q = this.quartiles()
		return {
			count: this.count,
			mean: this.mean(),
			median: q.q2,
			mode: this.mode(),
			min: this.min,
			max: this.max,
			range: this.range,
			variance: this.count >= 2 ? this.variance() : null,
			standardDeviation: this.count >= 2 ? this.standardDeviation() : null,
			standardError: this.count >= 2 ? this.standardError() : null,
			meanDeviation: this.meanDeviation(),
			medianDeviation: this.medianDeviation(),
			skewness: this.count >= 3 ? this.skewness() : null,
			kurtosis: this.count >= 4 ? this.kurtosis() : null,
			q1: q.q1,
			q3: q.q3,
			iqr: this.iqr()
		}
	}
}