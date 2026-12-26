// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

import classify from "../core/detector.js";
import { invigilate } from "../core/invigilator.js";
import * as paradigm from "../core/paradigm.js";
import * as processor from "../core/processor.js";
import * as stoches from "../stochastic/stoches.js";
import punish from "../core/punisher.js";
import { state, currentPhase } from "../core/registrar.js";
import shred, { erwin } from "./tokenizer.js";

const verbs = {
	quaternion: new processor.Ring(),
	lattice: new processor.Module(),
	kleen: new processor.Sigma(),
	fluxon: new processor.Ensemble(),
};

const distributions = {
	uniform: stoches.uniform,
	closedUniform: stoches.closedUniform,
	gaussian: stoches.gaussian,
	exponential: stoches.exponential,
	poisson: stoches.poisson,
};

function pinpoint(suspect) {
	if (!state.source) {
		const s = String(suspect);
		return { source: [s], line: 0, start: 0, length: s.length };
	}
	const line = Math.max(0, state.line - (state.sourceStartLine ?? state.line));
	const text = state.source[line] ?? "";
	const s = String(suspect);
	const idx = text.indexOf(s);
	return {
		source: state.source,
		line,
		start: idx < 0 ? 0 : idx,
		length: s.length,
	};
}

function punishAt(message, type, suspect) {
	const p = pinpoint(suspect);
	punish(message, type, state.line, p.source, p.line, p.start, p.length);
}

function punishCtx(message, type) {
	if (!state.source) return punish(message, type, state.line, [""]);
	const line = Math.max(0, state.line - (state.sourceStartLine ?? state.line));
	punish(message, type, state.line, state.source, line, 0, 0);
}

function lookup(name) {
	let phase = currentPhase();
	while (phase) {
		const binding = phase.bindings.get(name);
		if (binding !== undefined) return binding;
		phase = phase.parent;
	}
	return undefined;
}

function parseSeed(text) {
	text = text.trim();
	const first = text.charCodeAt(0);
	const last = text.charCodeAt(text.length - 1);
	if ((first === 34 && last === 34) || (first === 39 && last === 39) || (first === 96 && last === 96))
		return text.slice(1, -1);
	if (text === "true") return true;
	if (text === "false") return false;
	if (text === "void") return null;
	if (/^\d+n$/.test(text)) return BigInt(text.slice(0, -1));
	const n = Number(text);
	if (!isNaN(n)) return n;
	return text;
}


function resolveExpr(text) {
	return handle(shred(text));
}

function splitTop(text, sep) {
	const out = [];
	let depth = 0, quote = null, start = 0;
	for (let i = 0; i < text.length; i++) {
		const c = text[i], code = text.charCodeAt(i);
		if (quote) {
			if (code === 92 && i + 1 < text.length) { i++; continue; }
			if (c === quote) quote = null;
			continue;
		}
		if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
		if (c === '[' || c === '{' || c === '(') depth++;
		else if (c === ']' || c === '}' || c === ')') depth--;
		else if (depth === 0 && c === sep) {
			out.push(text.slice(start, i));
			start = i + 1;
		}
	}
	out.push(text.slice(start));
	return out;
}

function firstTopColon(text) {
	let depth = 0, quote = null;
	for (let i = 0; i < text.length; i++) {
		const c = text[i], code = text.charCodeAt(i);
		if (quote) {
			if (code === 92 && i + 1 < text.length) { i++; continue; }
			if (c === quote) quote = null;
			continue;
		}
		if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
		if (c === '[' || c === '{' || c === '(') depth++;
		else if (c === ']' || c === '}' || c === ')') depth--;
		else if (depth === 0 && c === ':') return i;
	}
	return -1;
}

function parseRangeArg(arg, token) {
	const t = arg.trim();
	if (!t.startsWith('[') || !t.endsWith(']'))
		return punishAt("Stoche range must be [lower, upper]", "type", token);
	const inner = t.slice(1, -1).trim();
	if (inner === "") return [0, 1];
	const parts = splitTop(inner, ',').map(s => resolveExpr(s.trim()));
	if (parts.length !== 2)
		return punishAt("Range must have exactly two bounds", "type", token);
	return [Number(parts[0]), Number(parts[1])];
}

// string token -> paradigm object. already-resolved passes through
function coerce(token, type) {
	if (typeof token !== "string") return token;

	switch (type) {
		case "number": {
			const clean = token.replace(/_/g, "");
			if (clean.startsWith("0x") || clean.startsWith("0X")) return parseInt(clean.slice(2), 16);
			if (clean.startsWith("0b") || clean.startsWith("0B")) return parseInt(clean.slice(2), 2);
			if (clean.startsWith("0o") || clean.startsWith("0O")) return parseInt(clean.slice(2), 8);
			return parseFloat(clean);
		}
		case "string": return new paradigm.String(token.slice(1, -1));
		case "kleen": {
			if (token === "true") return new paradigm.Kleen(1);
			if (token === "false") return new paradigm.Kleen(0);
			if (token === "maybe") return new paradigm.Kleen(0.5);
			const m = token.match(/maybe\s*\(\s*([\d.]+)\s*\)/);
			if (m) return new paradigm.Kleen(parseFloat(m[1]));
			return punishAt("Malformed Kleen literal", "type", token);
		}
		case "fluxon": {
			const trimmed = token.trim();
			if (trimmed.startsWith("<") && trimmed.endsWith(">") && trimmed.slice(1, -1).trim() === "")
				return new paradigm.Fluxon(0.5, 0.5);

			const m = token.match(/^\s*(-?[\d.]+)\s*~\s*([\d.]+)\s*(.*)$/);
			if (!m) return punishAt("Malformed Fluxon literal", "type", token);
			const value = parseFloat(m[1]);
			const tolerance = parseFloat(m[2]);
			const rest = m[3].trim();

			let stoche = null;
			let seed = null;

			if (rest) {
				const clauses = rest.split("@").map(c => c.trim()).filter(c => c);
				for (const clause of clauses) {
					if (clause in distributions) stoche = distributions[clause];
					else seed = parseSeed(clause);
				}
			}

			return new paradigm.Fluxon(value, tolerance, stoche, seed);
		}
		case "spread": {
			const interior = token.slice(1, -1).trim();

			// weighted discrete: < w: v, w2: v2 >
			if (/^\s*[\d.]+\s*:/.test(interior)) {
				const entries = [];
				const parts = splitTop(interior, ',');
				for (const part of parts) {
					const idx = firstTopColon(part);
					if (idx < 0) return punishAt("Weighted spread must be 'weight: value'", "syntax", token);
					const w = Number(resolveExpr(part.slice(0, idx).trim()));
					const v = resolveExpr(part.slice(idx + 1).trim());
					entries.push({ weight: w, value: v });
				}
				return new paradigm.Spread("weighted", { entries }).collapse();
			}

			// stoche call: <uniform>, <uniform([0, 5])>, <gaussian([0, 10], 5, 1)>
			const stocheMatch = interior.match(/^(uniform|closedUniform|gaussian|exponential|poisson)\b(.*)$/s);
			if (stocheMatch) {
				const name = stocheMatch[1];
				const rest = stocheMatch[2].trim();
				let range = [0, 1];
				let params = [];
				if (rest !== "") {
					if (!rest.startsWith("(") || !rest.endsWith(")"))
						return punishAt("Stoche call must be name(...) or name alone", "syntax", token);
					const inner = rest.slice(1, -1).trim();
					if (inner !== "") {
						const args = splitTop(inner, ',').map(s => s.trim());
						range = parseRangeArg(args[0], token);
						for (let i = 1; i < args.length; i++) params.push(resolveExpr(args[i]));
					}
				}
				return new paradigm.Spread("stoche", { name, range, params }).collapse();
			}

			// expression: resolve interior → Kleen or Fluxon → collapse
			const value = resolveExpr(interior);
			return new paradigm.Spread("expression", { value, text: token }).collapse();
		}
		case "quaternion": {
			let a = 0, i = 0, j = 0, k = 0;
			const parts = token.split(/(?=[+-])/);
			for (const part of parts) {
				const m = part.trim().match(/^([+-]?\s*[\d.]*)\s*([ijk]?)$/);
				if (!m) continue;
				const raw = m[1].replace(/\s/g, "");
				const coeff = raw === "" || raw === "+" ? 1 : raw === "-" ? -1 : parseFloat(raw);
				if (m[2] === "i") i += coeff;
				else if (m[2] === "j") j += coeff;
				else if (m[2] === "k") k += coeff;
				else a += coeff;
			}
			return new paradigm.Quaternion(a, i, j, k);
		}
		case "identifier": {
			const binding = lookup(token);
			if (binding === undefined) {
				return punishAt(`Variable '${token}' is not defined in the current scope.`, "reference", token);
			}
			return binding.value;
		}
		case "void": return undefined;
		default: return token;
	}
}

function conformable(A, B, op) {
	const ta = classify(A), tb = classify(B);

	if (op === "AND" || op === "OR" || op === "XOR") {
		if (ta !== "kleen" || tb !== "kleen")
			punishCtx(`${op} needs Kleens, got ${ta} and ${tb}`, "type");
		return;
	}

	const isComparison = op === "=" || op === "!=" || op === "~=" || op === "<" || op === "<=" || op === ">" || op === ">=";

	if (ta === "kleen" || tb === "kleen") {
		if (isComparison && ta === "kleen" && tb === "kleen") return;
		punishCtx(`Kleen can't do '${op}'`, "type");
	}

	if (isComparison) {
		if (ta === tb) return;
		if ((ta === "fluxon" && tb === "number") || (ta === "number" && tb === "fluxon")) return;
		punishCtx(`Cannot compare ${ta} with ${tb}`, "type");
	}

	if (ta === "void" || tb === "void")
		punishCtx(`void can't be used with '${op}'`, "type");

	if (ta === tb) return;
	if (ta === "number" || tb === "number") return;
	if (op === "+" && (ta === "string" || tb === "string")) return;
	punishCtx(`Cannot ${op} ${ta} with ${tb}`, "type");
}

function operator(A, B, op) {
	const ta = classify(A), tb = classify(B);

	if (ta === "quaternion" || tb === "quaternion") {
		if (ta === "number") A = new paradigm.Quaternion(A);
		if (tb === "number") B = new paradigm.Quaternion(B);
		switch (op) {
			case "+": return verbs.quaternion.add(A, B);
			case "-": return verbs.quaternion.subtract(A, B);
			case "*": return verbs.quaternion.multiply(A, B);
			case "/": return verbs.quaternion.divide(A, B);
			case "^": return verbs.quaternion.power(A, B.a);
		}
	}

	if (ta === "lattice" || tb === "lattice") {
		switch (op) {
			case "+": return verbs.lattice.add(A, B);
			case "-": return verbs.lattice.subtract(A, B);
			case "*": return verbs.lattice.multiply(A, B);
		}
	}

	if (ta === "kleen" && tb === "kleen") {
		switch (op) {
			case "AND": return verbs.kleen.and(A, B);
			case "OR": return verbs.kleen.or(A, B);
			case "XOR": return verbs.kleen.xor(A, B);

			case "=": return new paradigm.Kleen(A.weight === B.weight ? 1 : 0);
			case "!=": return new paradigm.Kleen(A.weight !== B.weight ? 1 : 0);
			case "~=": return new paradigm.Kleen(1 - Math.abs(A.weight - B.weight));
			case "<": return new paradigm.Kleen(A.weight < B.weight ? 1 : 0);
			case "<=": return new paradigm.Kleen(A.weight <= B.weight ? 1 : 0);
			case ">": return new paradigm.Kleen(A.weight > B.weight ? 1 : 0);
			case ">=": return new paradigm.Kleen(A.weight >= B.weight ? 1 : 0);
		}
	}

	if (ta === "fluxon" || tb === "fluxon") {
		if (ta === "number") A = new paradigm.Fluxon(A, 0);
		if (tb === "number") B = new paradigm.Fluxon(B, 0);
		switch (op) {
			case "+": return verbs.fluxon.add(A, B);
			case "-": return verbs.fluxon.subtract(A, B);
			case "*": return verbs.fluxon.multiply(A, B);
			case "/": return verbs.fluxon.divide(A, B);
			case "^": return verbs.fluxon.power(A, B.value);

			case "=":
			case "!=":
			case "~=":
			case "<":
			case "<=":
			case ">":
			case ">=":
				return verbs.fluxon.compare(A, B, op);
		}
	}

	if (ta === "number" && tb === "number") {
		switch (op) {
			case "+": return A + B;
			case "-": return A - B;
			case "*": return A * B;
			case "/": return A / B;
			case "%": return A % B;
			case "^": return A ** B;
			case "=": return new paradigm.Kleen(A === B ? 1 : 0);
			case "!=": return new paradigm.Kleen(A !== B ? 1 : 0);
			case "~=": return new paradigm.Kleen(A === B ? 1 : 0);
			case "<": return new paradigm.Kleen(A < B ? 1 : 0);
			case "<=": return new paradigm.Kleen(A <= B ? 1 : 0);
			case ">": return new paradigm.Kleen(A > B ? 1 : 0);
			case ">=": return new paradigm.Kleen(A >= B ? 1 : 0);
		}
	}

	if (op === "+" && (ta === "string" || tb === "string")) {
		const a = ta === "string" ? A.string : String(A);
		const b = tb === "string" ? B.string : String(B);
		return new paradigm.String(a + b);
	}

	punishCtx(`'${op}' not implemented for ${ta} and ${tb}`, "type");
}

function fetch(token) {
	const type = classify(token);
	invigilate(token, type);
	return coerce(token, type);
}

function handle(tree) {
	if (!Array.isArray(tree)) return fetch(tree);
	if (tree.length === 1) return fetch(tree[0]);
	if (tree.length !== 3) return punishCtx("Malformed expression", "syntax");

	const e = erwin(tree);
	const order = [...e.ops.keys()].sort((a, b) => b - a);

	const get = (addr) => {
		if (e.resolved.has(addr)) return e.resolved.get(addr);
		if (!e.leaves.has(addr)) return punishCtx(`erwin[${addr}] empty`, "runtime");
		return fetch(e.leaves.get(addr));
	};

	for (const addr of order) {
		const left = get(addr * 2);
		const right = get(addr * 2 + 1);
		const op = e.ops.get(addr);

		conformable(left, right, op);
		e.resolved.set(addr, operator(left, right, op));
	}

	return e.resolved.get(1);
}

export default handle;