// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0


// invigilate dispatched commands and forward to handler
// This is where remaining syntax errors are caught and reported
import * as handler from "./orchestrator.js";
import { syntax } from "./detector.js"
import punish from "./punisher.js";
import { state } from "./registrar.js";

// full-shape regexes — soft detect in detector.js, full pass here.
const full = {
	number: /^-?\d[\d_]*(\.\d+)?([eE][+-]?\d+)?$/,
	numberHex: /^0[xX][0-9a-fA-F_]+$/,
	numberBin: /^0[bB][01_]+$/,
	numberOct: /^0[oO][0-7_]+$/,
	string: /^("([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`)$/s,
	kleenLiteral: /^(true|false|maybe)$/,
	kleenBracket: /^maybe\s*\(\s*0?\.\d+\s*\)$/,
	fluxon: /^-?\d[\d.]*\s*~\s*\d[\d.]*(\s*@.*)?$/,
	quaternion: /^([+-]?\s*[\d.]*\s*[ijk]?(\s*[+-]\s*[\d.]*\s*[ijk]?)*)$/,
	identifier: /^[A-Za-z_$][A-Za-z0-9_$]*$/,
};

const STOCHES = /^(uniform|closedUniform|gaussian|exponential|poisson)\b/;

// locate suspect inside current statement source if available;else  use the token itself so punisher never gets a bare 0 as source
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

function punishAt(message, type, suspect, overrideStart = null, overrideLength = null) {
	const p = pinpoint(suspect);
	punish(
		message,
		type,
		state.line,
		p.source,
		p.line,
		overrideStart ?? p.start,
		overrideLength ?? p.length,
	);
}

function invigilate(suspect, type, subtype = null) {
	switch (type) {
		case "expression": {
			if (subtype === "lattice") {
				console.log("Lattice variable detected:", suspect);
			} else {
				console.error("Handle edge case pleaseeeee, invigilator, expression type not found")
			}
		}; break
		case "function": {
		}; break
		case "identifier": {
			console.log("Identifier Invigilation for: ", suspect)
			console.log("Identifier syntax test result: ", syntax.varname.test(suspect));
			if (!syntax.varname.test(suspect)) {
				// Note, if multiple errors are triggered, this order is going to be the order of precedenece
				if (!isNaN(parseInt(suspect[0]))) {
					punishAt("Invalid identifier =[ \nVariable names must not start \nwith a number", "syntax", suspect, 0, 2);
				}
				else if (suspect.includes(" ")) {
					punishAt("Invalid identifier =[ \nVariable names must not contain spaces", "syntax", suspect, suspect.indexOf(" ") - 1, 3);
				}
				else {
					punishAt("Invalid identifier =[ \nVariable names can include letters, numbers, and _, but can't start with a number", "syntax", suspect, 0, suspect.length);
				}
			} else {
				//success//do nothing for now because no errors thrown thus processes continue
			}
		} break

		case "number": {
			if (typeof suspect !== "string") break;
			const clean = suspect.replace(/_/g, "");
			if (full.numberHex.test(clean)) break;
			if (full.numberBin.test(clean)) break;
			if (full.numberOct.test(clean)) break;
			if (full.number.test(clean)) break;
			punishAt("Not a valid number =[ \nNumbers must be decimal, hex (0x), binary (0b) or octal (0o)", "type", suspect);
		}; break

		case "string": {
			if (typeof suspect !== "string") break;
			if (suspect.length < 2) {
				punishAt("Unclosed string literal =[ \nA string must open and close with the same quote", "syntax", suspect);
				break;
			}
			if (!full.string.test(suspect)) {
				punishAt("Malformed string literal =[ \nEscape sequences must be \\\" \\' \\` \\\\", "syntax", suspect);
			}
		}; break

		case "kleen": {
			if (typeof suspect !== "string") break;
			if (full.kleenLiteral.test(suspect)) break;
			const m = suspect.match(/^maybe\s*\(\s*([\d.]+)\s*\)$/);
			if (!m) {
				punishAt("Invalid Kleen literal =[ \nExpected true, false, maybe, or maybe(p)", "type", suspect);
				break;
			}
			const p = parseFloat(m[1]);
			if (p < 0 || p > 1) {
				punishAt("Kleen weight must be in [0, 1]", "type", suspect);
			}
		}; break

		case "fluxon": {
			if (typeof suspect !== "string") break;
			if (suspect.startsWith("<") && suspect.endsWith(">") && suspect.slice(1, -1).trim() === "") break;
			if (!full.fluxon.test(suspect)) {
				punishAt("Invalid Fluxon =[ \nExpected 'value ~ tolerance' with optional '@ distribution / @ seed'", "type", suspect);
			}
		}; break

		case "quaternion": {
			if (typeof suspect !== "string") break;
			if (!full.quaternion.test(suspect)) {
				punishAt("Invalid Quaternion =[ \nExpected 'a + bi + cj + dk'", "type", suspect);
			}
		}; break

		case "lattice": {
			if (typeof suspect === "string" && !(suspect.startsWith("|") && suspect.endsWith("|"))) {
				punishAt("Lattice must be enclosed in | ... |", "syntax", suspect);
			}
		}; break

		case "array": {
			if (typeof suspect === "string" && !(suspect.startsWith("[") && suspect.endsWith("]"))) {
				punishAt("Array must be enclosed in [ ... ]", "syntax", suspect);
			}
		}; break

		case "object": {
			if (typeof suspect === "string" && !(suspect.startsWith("{") && suspect.endsWith("}"))) {
				punishAt("Object must be enclosed in { ... }", "syntax", suspect);
			}
		}; break

		case "void": {
			if (typeof suspect === "string" && suspect.trim() !== "void") {
				punishAt("Invalid void literal =[ \nExpected 'void'", "type", suspect);
			}
		}; break

		case "spread": {
			if (typeof suspect !== "string") return true;
			if (!(suspect.startsWith("<") && suspect.endsWith(">"))) {
				punishAt("Spread must be enclosed in < ... >", "syntax", suspect);
				return false;
			}
			const interior = suspect.slice(1, -1).trim();

			// <>
			if (interior === "") return true;

			// weighted discrete: "0.3: a, 0.7: b"
			if (/^\s*[\d.]+\s*:/.test(interior)) {
				const parts = interior.split(",");
				for (const part of parts) {
					if (!/^\s*[\d.]+\s*:/.test(part)) {
						punishAt("Weighted spread must be 'weight: value, ...'", "syntax", suspect);
						return false;
					}
				}
				return true;
			}

			// stoche call, as in name or name(...)
			if (STOCHES.test(interior)) {
				const rest = interior.replace(STOCHES, "").trim();
				if (rest === "") return true;
				if (!rest.startsWith("(") || !rest.endsWith(")")) {
					punishAt("Stoche call must be name(...) or name alone", "syntax", suspect);
					return false;
				}
				return true;
			}

			if (/(?:<=|>=|!=|~=|[=<>]|\b(?:AND|OR|XOR)\b)/.test(interior)) {
				return false;
			}

			return true;
		}; break

		case "timekeeper":
		case "seed":
		case "empty":
		case "unknown":
			break;
	}
}
export { invigilate };