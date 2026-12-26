// benchmark.js
import { Statistics } from '../analytic/core.js'
import { createRNG } from './core.js'

const SEED = 'benchmark'
const N = 100_000

const engines = ['mulberry32', 'mt19937', 'pcg32', 'xoroshiro128**', 'oblivion']

for (const engine of engines) {
	const count = engine === 'oblivion' ? 10_000 : N
	const rng = createRNG(SEED, engine)
	const values = new Array(count)

	const start = performance.now()
	for (let i = 0; i < count; i++) values[i] = rng.next()
	const elapsed = performance.now() - start

	const stats = new Statistics(values)
	const diffs = new Statistics(values.slice(1).map((v, i) => v - values[i]))
	const chi = stats.chiSquaredUniform(10)

	console.log(`\n== ${engine} (${count} samples, ${elapsed.toFixed(0)}ms) ==`)
	console.log(`mean       ${stats.mean().toFixed(4)}`)
	console.log(`variance   ${stats.variance(false).toFixed(4)}`)
	console.log(`stddev     ${stats.standardDeviation(false).toFixed(4)}`)
	console.log(`min / max  ${stats.min.toFixed(4)} / ${stats.max.toFixed(4)}`)
	console.log(`median     ${stats.median().toFixed(4)}`)
	console.log(`skew       ${stats.skewness(false).toFixed(4)}`)
	console.log(`kurt       ${stats.kurtosis(false).toFixed(4)}`)
	console.log(`mad        ${stats.meanDeviation().toFixed(4)}`)
	console.log(`autocorr   ${stats.autocorrelation(1).toFixed(4)}`)
	console.log(`chi2(10)   ${chi.chiSquared.toFixed(2)}`)
	console.log(`diff std   ${diffs.standardDeviation(false).toFixed(4)}`)
	console.log(`throughput ${(count / elapsed * 1000 / 1e6).toFixed(2)}M/s`)
}
