// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0


import punish from './punisher.js'
import { state } from './registrar.js'
import * as stoches from '../stochastic/stoches.js'
import { RNG, resolveStochasticProperties } from '../stochastic/core.js'

// nouns
class String {
	constructor(string){
		this.string = string
	}
	display(){
		return this.string
	}
}

class Quaternion { // a quaternion OBJECT; NOT a quaternion handler.
	constructor(a, i=0, j=0, k=0){ // in parser order should not matter
		this.a = a;
		this.i = i
		this.j = j
		this.k = k
	}
	display() {
		let result = '';
		if (this.a !== 0) {
			result += this.a;
		}
		if (this.i !== 0) {
			const abs = Math.abs(this.i);
			const term = abs === 1 ? 'i' : abs + 'i'; // memory allocation is minimal; don't optimize
			if (result.length > 0) {
				result += (this.i < 0 ? ' - ' : ' + ') + term;
			} else {
				result += (this.i < 0 ? '-' : '') + term;
			}
		}
		if (this.j !== 0) {
			const abs = Math.abs(this.j);
			const term = abs === 1 ? 'j' : abs + 'j'; 
			if (result.length > 0) {
				result += (this.j < 0 ? ' - ' : ' + ') + term;
			} else {
				result += (this.j < 0 ? '-' : '') + term;
			}
		}
		if (this.k !== 0) {
			const abs = Math.abs(this.k);
			const term = abs === 1 ? 'k' : abs + 'k'; 
			if (result.length > 0) {
				result += (this.k < 0 ? ' - ' : ' + ') + term;
			} else {
				result += (this.k < 0 ? '-' : '') + term;
			}
		}

		return result || '0'; // NOTE: it returns in the order ijk, irrespective of how it was defined. 
	
	}
	magnitude(){
		return Math.hypot(this.a, this.i, this.j, this.k)
	}
	real(){
		return this.a
	}
	imaginary(){
		return new Quaternion(0, this.i, this.j, this.k)
	}
	conjugate(){
		return new Quaternion(this.a, -this.i, -this.j, -this.k)
	}
	inverse(){
		const magSq = this.magnitude() ** 2;
		if (magSq === 0) {
			punish("Cannot divide by a zero number");
		}
		return new Quaternion(
			this.a / magSq,
			-this.i / magSq,
			-this.j / magSq,
			-this.k / magSq
		);
	}
	// add(Q){
	// 	return new Quaternion(this.a + Q.a, this.i + Q.i, this.j + Q.j, this.k + Q.k)
	// } // reconsider if binary operations should be methods of quaternions or external functions. 
}

class Fluxon { // TODO: go over whether quaternions should be stochastic 
	constructor(value, tolerance, stoche = null, seed = null) {
		this.value = value;
		if (!Number.isFinite(tolerance) || tolerance < 0) {
			punish("Tolerance must be a non-negative real number", "type", state.line, `${value} ~ ${tolerance}`);
			return;
		}
		this.tolerance = tolerance;
		this.stochastic = resolveStochasticProperties(stoche, seed, stoches.uniform)
		this.stoche = this.stochastic.stoche
		this.seed = this.stochastic.seed
		this.rng = this.stochastic.rng
	}
	collapse() {
		return this.value + this.stoche([-this.tolerance, this.tolerance], this.rng)
	}
	decohere() {
		this.value += this.stoche([-this.tolerance, this.tolerance], this.rng)
		this.tolerance = 0
	}
	display() {
		return `${this.value} ~ ${this.tolerance}`
	}
}




// TODO: allow lattice elements to be quaternions
class Lattice { // access by ROW, then columns
	// TODO: instead of a 2d array, store in a single 1d array with mapped elements. [For numeric perhaps? maybe create a new class called numeric lattice? ]
	constructor(source, type = Number){
		this.rows = source.length
		this.columns = source[0].length
		this.square = this.rows === this.columns
		this.type = type
		this.data = source.flat()
	}

	get(m, n){
		if (m >= this.rows || n >= this.columns) punish(`Requested index out of lattice bounds\n Cannot access [${m}, ${n}] from a lattice of size ${this.rows}x${this.columns}`, "runtime", state.line, this.display())
		return this.data[m * this.columns + n]
	}

	set(m, n, value){
		if (m >= this.rows || n >= this.columns) punish(`Requested index out of lattice bounds\n Cannot access [${m}, ${n}] from a lattice of size ${this.rows}x${this.columns}`, "runtime", state.line, this.display())
		this.data[m * this.columns + n] = value
		if (this.type === Number && typeof value != "number") this.type = "mixed" // thus matrices can only contain real numbers, TODO: extend to quaternions later. 
	}

	display() {
		let result = '| '
		for (let i = 0; i < this.rows; i++) {
			for (let j = 0; j < this.columns; j++)
				result += this.get(i, j) + ', '
			result += ';\n  '
		}
		return result + '|'
	}

	trace(){
		if (this.type !== Number) punish("The lattice must be purely numerical to compute the trace", "type", state.line, this.display())
		if (!this.square) punish("The lattice must be square to compute the trace", "type", state.line, this.display())

		let sum = 0
		for (let i = 0; i < this.rows; i++)
			sum += this.get(i, i)
		return sum
	}

	det() {
		return this.determinant()
	}

	determinant() {
		if (this.type !== Number) punish("The lattice must be purely numerical to compute the determinant", "type", state.line, this.display())
		if (!this.square) punish("The lattice must be square to compute the determinant", "type", state.line, this.display())

		let A = this.data.slice() //non destructive copy
		let n = this.rows, det = 1

		for (let i = 0; i < n; i++) {
			let p = i

			for (let j = i + 1; j < n; j++)
				if (Math.abs(A[j * n + i]) > Math.abs(A[p * n + i]))
					p = j

			if (Math.abs(A[p * n + i]) < 1e-12) return 0

			if (p !== i) {
				for (let j = 0; j < n; j++)
					[A[i * n + j], A[p * n + j]] = [A[p * n + j], A[i * n + j]]
				det *= -1
			}

			let pivot = A[i * n + i]
			det *= pivot

			for (let j = i + 1; j < n; j++) {
				let factor = A[j * n + i] / pivot
				for (let k = i + 1; k < n; k++)
					A[j * n + k] -= factor * A[i * n + k]
			}
		}

		return det
	}

	rref(){// perhaps suited for processor.js but here due to rank()
		if (this.type !== Number) punish("The lattice must be purely numerical to be reduced", "type", state.line, this.display())

		let A = this.data.slice()
		let m = this.rows, n = this.columns
		let pivot = 0

		for (let j = 0; j < n && pivot < m; j++){
			let p = pivot

			for (let i = pivot + 1; i < m; i++)
				if (Math.abs(A[i * n + j]) > Math.abs(A[p * n + j]))
					p = i

			if (Math.abs(A[p * n + j]) < 1e-12) continue

			for (let k = 0; k < n; k++)
				[A[pivot * n + k], A[p * n + k]] =
					[A[p * n + k], A[pivot * n + k]]

			let divisor = A[pivot * n + j]

			for (let k = 0; k < n; k++)
				A[pivot * n + k] /= divisor

			for (let i = 0; i < m; i++){
				if (i === pivot) continue

				let factor = A[i * n + j]
				for (let k = 0; k < n; k++)
					A[i * n + k] -= factor * A[pivot * n + k]
			}

			pivot++
		}

		return new Lattice(
			Array.from({ length: m }, (_, i) =>
				A.slice(i * n, (i + 1) * n)
			),
			Number
		)
	}

	rank(){
		if (this.type !== Number) punish("The lattice must be purely numerical to have a rank", "type", state.line, this.display())

		let R = this.rref()
		let rank = 0

		for (let i = 0; i < R.rows; i++)
			if (R.data.slice(i * R.columns, (i + 1) * R.columns)
				.some(x => Math.abs(x) > 1e-12))
				rank++

		return rank
	}

	inverse() {

		if (this.type !== Number) punish("The lattice must be purely numerical to have an inverse", "type", state.line, this.display())
		if (!this.square) punish("The lattice must be square to have an inverse", "type", state.line, this.display())

		let n = this.rows
		let A = Array.from({ length: n }, (_, i) => [
			...this.data.slice(i * n, (i + 1) * n),
			...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)
		])

		for (let i = 0; i < n; i++) {
			let p = i

			for (let j = i + 1; j < n; j++)
				if (Math.abs(A[j][i]) > Math.abs(A[p][i]))
					p = j

			if (Math.abs(A[p][i]) < 1e-12)
				punish("Lattice is singular and cannot be inverted", "type", state.line, this.display())

				[A[i], A[p]] = [A[p], A[i]]

			let divisor = A[i][i]
			for (let j = 0; j < 2 * n; j++)
				A[i][j] /= divisor

			for (let j = 0; j < n; j++) {
				if (j === i) continue

				let factor = A[j][i]
				for (let k = 0; k < 2 * n; k++)
					A[j][k] -= factor * A[i][k]
			}
		}

		return new Lattice(A.map(row => row.slice(n)), Number)
	}


	adjoint(){ //perhaps in processor?
		if (this.type !== Number)
			punish("The lattice must be purely numerical to compute the adjoint", "type", state.line, this.display())
		if (!this.square)
			punish("The lattice must be square to compute the adjoint", "type", state.line, this.display())

		const n = this.rows
		if (n === 1) {
			return new Lattice([[1]], Number)
		}

		const minorDet = (skipRow, skipCol) => {
			const sub = []
			for (let r = 0; r < n; r++) {
				if (r === skipRow) continue
				for (let c = 0; c < n; c++) {
					if (c === skipCol) continue
					sub.push(this.get(r, c))
				}
			}
			const subLattice = new Lattice(
				Array.from({ length: n - 1 }, (_, r) =>
					sub.slice(r * (n - 1), (r + 1) * (n - 1))
				),
				Number
			)
			return subLattice.determinant()
		}

		//   transpose of the cofactor matrix: adj[j][i] = cofactor(i, j)
		const adj = Array.from({ length: n }, () => Array(n).fill(0))
		for (let i = 0; i < n; i++) {
			for (let j = 0; j < n; j++) {
				const sign = (i + j) % 2 === 0 ? 1 : -1
				const cofactor = sign * minorDet(i, j)
				adj[j][i] = cofactor === 0 ? 0 : cofactor // avoid -0
			}
		}

		return new Lattice(adj, Number)
	}
	// hermitian(){} //once quaternions are supported
}


class Kleen {
	constructor(weight, stoche = null, seed = null) {
		this.weight = weight
		if (weight < 0 || weight > 1) punish("Kleen's weight must be between 0 and 1", "type", state.line, `Kleen(${weight})`)
		this.stochastic = resolveStochasticProperties(stoche, seed, stoches.uniform)
		this.stoche = this.stochastic.stoche
		this.seed = this.stochastic.seed
		this.rng = this.stochastic.rng
	}
	collapse() {
		if (this.weight === 1) {
			return true
		} else if (this.weight === 0) {
			return false
		} else { // IMPORTANT: <= and not < therefore closed over [0,p), consider case when p=0, p=1
			return (this.stoche([0, 1], this.rng) < this.weight ? true : false)
		}
	}
	decohere() {  // destroy uncertainty
		this.weight = (this.stoche([0, 1], this.rng) < this.weight ? 1 : 0)
	}
	display() {
		let face
		switch (this.weight) {
			case 1:
				face = 'true'
				break
			case 0:
				face = 'false'
				break
			case 0.5:
				face = 'maybe'
				break
			default:
				if (this.weight < 1 && this.weight > 0) {
					face = `maybe(${this.weight})`
				} else {
					throw new Error("THIS SHOULD HAVE NEVER HAPPENED:Invalid weight for Kleen value")
				}
		}
		return face
	}
}
class Timekeeper { // base unit: Hz
	constructor(frequency=1, start=0, tick = 1){
		this.time = start// current, w.r.t time since begin()
		this.scalar = 1/frequency // scaling dt
		this.state = "paused"
		this.tick = tick//dt
		this.interval = null 
	}
	begin(){
		this.interval = setInterval(() => {
			if (this.state === "running") {
				this.time += this.tick
			}
		}, this.scalar * this.tick * 1000)
	}
	terminate(){
		clearInterval(this.interval)
		this.interval = null 
		// do not discard time
	}
	pause(){
		this.state = "paused"
	}
	resume(){
		this.state = "running"
	}
}

class Spread {
	constructor(kind, payload = {}, seed = null) {
		this.kind = kind
		this.payload = payload
		this.stochastic = resolveStochasticProperties(null, seed)
		this.seed = this.stochastic.seed
		this.rng = this.stochastic.rng
	}
	_rng() {
		return this.rng
	}
	collapse() {
		switch (this.kind) {
			case "stoche": {
				const { name, range, params } = this.payload
				const fn = stoches[name]
				if (typeof fn !== "function")
					return punish(`Unknown stoche '${name}'`, "runtime", state.line, `<${name}>`)
				return fn(range ?? [0, 1], this._rng(), ...(params ?? []))
			}
			case "weighted": {
				const entries = this.payload.entries
				const total = entries.reduce((s, e) => s + e.weight, 0)
				if (!(total > 0))
					return punish("Weighted spread needs positive total weight", "runtime", state.line)
				let r = this._rng().next() * total
				for (const e of entries) {
					if (r < e.weight) return e.value
					r -= e.weight
				}
				return entries[entries.length - 1].value
			}
			case "expression": {
				const v = this.payload.value
				if (v && typeof v.collapse === "function") return v.collapse()
				return punish("Spread interior must resolve to Kleen or Fluxon", "type", state.line, this.payload.text ?? "")
			}
			default:
				return punish(`Unknown spread kind '${this.kind}'`, "runtime", state.line)
		}
	}
	display() {
		return `<spread:${this.kind}>`
	}
}

export { String, Quaternion, Fluxon, Lattice, Kleen, Timekeeper , Spread};