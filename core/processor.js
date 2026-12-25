// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

import punish from './punisher.js'
import { state } from './registrar.js'
import { Quaternion, Lattice, Kleen, Fluxon } from './paradigm.js'

// verbs; frameworks for handling operations on different paradigms
class Ring {
		power(A, n){ // assumes n is a natural number; TODO: handle real powers
			if (n === 0) return new Quaternion(1, 0, 0, 0);
			if (n < 0) return this.power(A.inverse(), -n);
			let result = A;
			for (let i = 1; i < n; i++){
				result = this.multiply(result, A);
			}
			return result;
		}
	add(A, B){
		return new Quaternion(A.a + B.a, A.i + B.i, A.j + B.j, A.k + B.k)
	}
	subtract(A, B){
		return new Quaternion(A.a - B.a, A.i - B.i, A.j - B.j, A.k - B.k)
	}
	multiply(A, B){
		return new Quaternion(
			A.a * B.a - A.i * B.i - A.j * B.j - A.k * B.k,
			A.a * B.i + A.i * B.a + A.j * B.k - A.k * B.j,
			A.a * B.j - A.i * B.k + A.j * B.a + A.k * B.i,
			A.a * B.k + A.i * B.j - A.j * B.i + A.k * B.a
		);
	}
	dot(A, B){
		return A.a * B.a + A.i * B.i + A.j * B.j + A.k * B.k;
	}
	divide(A, B){
		return this.multiply(A, B.inverse());
	}
}

class Module {
	build(rows, columns, builder){ // also consider lazy lattice, where it stores the builder function instead of creating large lists
		let result = []
		for (let i = 0; i < rows; i++){
			result[i] = []
			for (let j = 0; j < columns; j++){
				result[i][j] = builder(i, j)
			}
		}
		return new Lattice(result)
	}

	add(A, B){
		if (A.type !== Number || B.type !== Number)
			return punish("Only numeric lattices can be added togeather", "type", state.line, A.display())

		if (A.rows !== B.rows || A.columns !== B.columns){
			return punish("Lattices must have the same dimensions for addition", "runtime", state.line, A.display())
		}

		let result = []
		for (let i = 0; i < A.rows; i++){
			let row = []
			for (let j = 0; j < A.columns; j++){
				row.push(A.get(i, j) + B.get(i, j))
			}
			result.push(row)
		}
		return new Lattice(result, Number)
	}

	subtract(A, B){
		if (A.type !== Number || B.type !== Number)
			return punish("Only numeric lattices can be subtracted", "type", state.line, A.display())

		if (A.rows !== B.rows || A.columns !== B.columns){
			return punish("Lattices must have the same dimensions for subtraction", "runtime", state.line, A.display())
		}

		let result = []
		for (let i = 0; i < A.rows; i++){
			let row = []
			for (let j = 0; j < A.columns; j++){
				row.push(A.get(i, j) - B.get(i, j))
			}
			result.push(row)
		}
		return new Lattice(result, Number)
	}

	multiply(A, B){
		if (A.type !== Number || B.type !== Number)
			return punish("Only numeric lattices can be multiplied", "type", state.line, A.display())

		if (A.columns !== B.rows){
			return punish("Lattices must have compatible dimensions for multiplication\nNumber of columns of the first lattice must\nequal number of rows of the second.", "type", state.line, A.display())
		}

		let result = []
		for (let i = 0; i < A.rows; i++){
			let row = []
			for (let j = 0; j < B.columns; j++){
				let sum = 0
				for (let k = 0; k < A.columns; k++){
					sum += A.get(i, k) * B.get(k, j)
				}
				row.push(sum)
			}
			result.push(row)
		}
		return new Lattice(result, Number)
	}

	convolve(A, K, stride = 1){
		if (A.type !== Number || K.type !== Number)
			return punish("Only numeric lattices can be convoluted", "type", state.line, A.display())

		if (!Number.isInteger(stride) || stride < 1)
			return punish("The stride must be a natural number", "type", state.line, A.display())

		let rows = Math.floor((A.rows - K.rows) / stride) + 1
		let cols = Math.floor((A.columns - K.columns) / stride) + 1

		if (rows <= 0 || cols <= 0)
			return punish("The kernel cannot exceed input dimensions", "runtime", state.line, A.display())

		let a = A.data, k = K.data
		let ac = A.columns, kc = K.columns
		let result = Array.from({ length: rows }, () => [])

		for (let i = 0; i < rows; i++){
			for (let j = 0; j < cols; j++){
				let sum = 0
				let offset = i * stride * ac + j * stride

				for (let ki = 0; ki < K.rows; ki++){
					let ai = offset + ki * ac
					let kiOffset = (K.rows - 1 - ki) * kc

					for (let kj = 0; kj < kc; kj++)
						sum += a[ai + kj] * k[kiOffset + kc - 1 - kj]
				}

				result[i][j] = sum
			}
		}

		return new Lattice(result, Number)
	}

	cut(M, startx, starty, endx, endy){ // expose slice() function on developerside
		if (startx > endx || starty > endy)
			return punish("Cannot slice a lattice with a start index greater than the end index", "runtime", state.line, M.display())

		const result = []
		for (let r = starty; r < endy; r++){
			const row = []
			for (let c = startx; c < endx; c++){
				row.push(M.get(r, c))
			}
			result.push(row)
		}
		return new Lattice(result, M.type)
	}

	transpose(M){
		const result = Array.from({ length: M.columns }, (_, j) =>
			Array.from({ length: M.rows }, (_, i) => M.get(i, j))
		)
		return new Lattice(result, M.type)
	}

	reverseRows(M){
		const result = []
		for (let i = M.rows - 1; i >= 0; i--){
			const row = []
			for (let j = 0; j < M.columns; j++){
				row.push(M.get(i, j))
			}
			result.push(row)
		}
		return new Lattice(result, M.type)
	}

	reverseColumns(M){
		const result = []
		for (let i = 0; i < M.rows; i++){
			const row = []
			for (let j = M.columns - 1; j >= 0; j--){
				row.push(M.get(i, j))
			}
			result.push(row)
		}
		return new Lattice(result, M.type)
	}

	find(M, predicate){
		for (let i = 0; i < M.rows; i++){
			for (let j = 0; j < M.columns; j++){
				const val = M.get(i, j)
				if (predicate(val, i, j)){
					return { value: val, row: i, column: j }
				}
			}
		}
		return null
	}

	count(M, predicate){
		let total = 0
		for (let i = 0; i < M.rows; i++){
			for (let j = 0; j < M.columns; j++){
				if (predicate(M.get(i, j), i, j)){
					total++
				}
			}
		}
		return total
	}
}

class Sigma {
	and(A,B){
		return new Kleen(A.weight + B.weight - A.weight*B.weight)
	}
	or(A,B){
		return new Kleen(A.weight*B.weight)
	}
	not(A){
		return new Kleen(1- A.weight)
	}
	xor(A,B){
		return new Kleen(A.weight + B.weight - 2*A.weight*B.weight)
	}
}



class Ensemble {
    add(A, B) {
        return new Fluxon(
            A.value + B.value,
            A.tolerance + B.tolerance,
            A.stoche ?? B.stoche,
            A.seed ?? B.seed
        );
    }

    subtract(A, B) {
        return new Fluxon(
            A.value - B.value,
            A.tolerance + B.tolerance,
            A.stoche ?? B.stoche,
            A.seed ?? B.seed
        );
    }

    multiply(A, B) {
        const a = A.value - A.tolerance;
        const b = A.value + A.tolerance;
        const c = B.value - B.tolerance;
        const d = B.value + B.tolerance;

        const products = [a * c, a * d, b * c, b * d];

        const lower = Math.min(...products);
        const upper = Math.max(...products);

        return new Fluxon(
            (lower + upper) / 2,
            (upper - lower) / 2,
            A.stoche ?? B.stoche,
            A.seed ?? B.seed
        );
    }

    divide(A, B) {
        const a = A.value - A.tolerance;
        const b = A.value + A.tolerance;
        const c = B.value - B.tolerance;
        const d = B.value + B.tolerance;

        if (c <= 0 && d >= 0) {
            punish(
                "Cannot divide by a Fluxon whose interval contains zero",
                "runtime",
                state.line,
                `${A.display()} / ${B.display()}`
            );
            return;
        }

        const quotients = [a / c, a / d, b / c, b / d];

        const lower = Math.min(...quotients);
        const upper = Math.max(...quotients);

        return new Fluxon(
            (lower + upper) / 2,
            (upper - lower) / 2,
            A.stoche ?? B.stoche,
            A.seed ?? B.seed
        );
    }

    power(A, n) {
        if (!Number.isInteger(n)) {
            punish(
                "Exponent must be an integer",
                "type",
                state.line,
                `${A.display()} ** ${n}`
            );
            return;
        }

        if (n === 0) {
            return new Fluxon(1, 0);
        }

        if (n < 0) {
            return this.divide(
                new Fluxon(1, 0),
                this.power(A, -n)
            );
        }

        let result = new Fluxon(1, 0);
        let base = A;

        while (n > 0) {
            if (n % 2 === 1) {
                result = this.multiply(result, base);
            }

            n = Math.floor(n / 2);

            if (n > 0) {
                base = this.multiply(base, base);
            }
        }

        return result;
    } //consider garbage collection

    // per-op comparison: each comparison has a different "satisfying region"
    //   = and ~=  : where ranges overlap → |intersection| / |union|
    //   !=        : complement of overlap
    //   < <= > >= : P(a op b) over the product space of both uniform ranges
    compare(A, B, op) {
        const al = A.value - A.tolerance;
        const ah = A.value + A.tolerance;
        const bl = B.value - B.tolerance;
        const bh = B.value + B.tolerance;

        const lo = Math.max(al, bl);
        const hi = Math.min(ah, bh);
        const intersection = Math.max(0, hi - lo);
        const union = Math.max(ah, bh) - Math.min(al, bl);
        const overlap = union === 0 ? 1 : intersection / union;

        if (op === "=" || op === "~=") return new Kleen(overlap);
        if (op === "!=") return new Kleen(union === 0 ? 0 : 1 - overlap);

        // P(a < b) for a ~ U[l1, h1], b ~ U[l2, h2]
        // = ∫_{l2}^{h2} clamp((y - l1)/(h1 - l1), 0, 1) dy / (h2 - l2)
        const probLess = (l1, h1, l2, h2) => {
            const w1 = h1 - l1;
            const w2 = h2 - l2;
            if (w1 === 0 && w2 === 0) return l1 < l2 ? 1 : 0;
            if (w1 === 0) {
                if (l1 >= h2) return 0;
                return Math.max(0, h2 - Math.max(l2, l1)) / w2;
            }
            if (w2 === 0) {
                if (h1 <= l2) return 1;
                if (l1 >= l2) return 0;
                return (l2 - l1) / w1;
            }
            let integral = 0;
            const pLo = Math.max(l2, l1);
            const pHi = Math.min(h2, h1);
            if (pHi > pLo) integral += ((pHi - l1) ** 2 - (pLo - l1) ** 2) / (2 * w1);
            const fStart = Math.max(l2, h1);
            if (h2 > fStart) integral += (h2 - fStart);
            return integral / w2;
        };

        // both operands are points — strict vs non-strict matters
        if (al === ah && bl === bh) {
            switch (op) {
                case "<":  return new Kleen(al <  bl ? 1 : 0);
                case "<=": return new Kleen(al <= bl ? 1 : 0);
                case ">":  return new Kleen(al >  bl ? 1 : 0);
                case ">=": return new Kleen(al >= bl ? 1 : 0);
            }
        }

        // continuous ranges — < and <= coincide (P(a==b)=0), same for > and >=
        const lt = probLess(al, ah, bl, bh);
        const gt = probLess(bl, bh, al, ah);
        switch (op) {
            case "<":  return new Kleen(lt);
            case "<=": return new Kleen(1 - gt);
            case ">":  return new Kleen(gt);
            case ">=": return new Kleen(1 - lt);
        }

        return new Kleen(0);
    }
}


export { Ring, Module, Ensemble, Sigma }