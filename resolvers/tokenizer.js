// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

import punish from "../core/punisher.js";
import { invigilate } from "../core/invigilator.js";
import { state } from "../core/registrar.js";

const MULTI_OPS = new Set(["~=", ">=", "<=", "!="]);
const WORD_OPS = new Set(["AND", "OR", "XOR"]);

const OPS = {
	"^":  { precedence: 4, right: true },
	"*":  { precedence: 3 },
	"/":  { precedence: 3 },
	"%":  { precedence: 3 },
	"+":  { precedence: 2 },
	"-":  { precedence: 2 },
	"=":  { precedence: 1 },
	"!=": { precedence: 1 },
	"~=": { precedence: 1 },
	"<":  { precedence: 1 },
	"<=": { precedence: 1 },
	">":  { precedence: 1 },
	">=": { precedence: 1 },
	AND:  { precedence: 0 },
	XOR:  { precedence: -1 },
	OR:   { precedence: -2 },
};

function shred(input) {
	const trimmed = input.trim();
	if (!trimmed) return [];

	const lines = trimmed.split("\n");
	const lineStarts = [0];

	for (let i = 0; i < trimmed.length; i++) {
		if (trimmed.charCodeAt(i) === 10) lineStarts.push(i + 1);
	}

	const locate = (index) => {
		let line = 0;
		while (line + 1 < lineStarts.length && lineStarts[line + 1] <= index) line++;
		return [line, index - lineStarts[line]];
	};

	const report = (message, index = trimmed.length - 1, length = 1) => {
		const [line, column] = locate(Math.max(0, index));
		punish(message, "syntax", state.line, lines, line, column, Math.max(1, length));
	};

	const scanBalanced = (startIndex, openChar, closeChar, allowLatticeToggle = false) => {
		let depth = 1;
		let quote = null;
		let latticeOpen = allowLatticeToggle && openChar === "|";

		for (let j = startIndex + 1; j < trimmed.length; j++) {
			const code = trimmed.charCodeAt(j);

			if (quote) {
				if (code === 92 && j + 1 < trimmed.length && "'\"`\\".includes(trimmed[j + 1])) j++;
				else if (code === quote) quote = null;
				continue;
			}

			if (code === 39 || code === 34 || code === 96) {
				quote = code;
				continue;
			}

			if (allowLatticeToggle && trimmed[j] === "|") {
				latticeOpen = !latticeOpen;
				if (!latticeOpen) return j;
				continue;
			}

			if (!latticeOpen) {
				if (trimmed[j] === openChar) depth++;
				else if (trimmed[j] === closeChar && --depth === 0) return j;
			}
		}

		return -1;
	};

	const tokens = [];
	let buffer = "";
	let bufferStart = 0;
	let inString = false;
	let stringChar = null;
	let stringStart = 0;
	let hasOperator = false;

	const flush = () => {
		if (!buffer) return;

		const upper = buffer.toUpperCase();
		const isOperator = WORD_OPS.has(upper);

		tokens.push({
			value: isOperator ? upper : buffer,
			index: bufferStart,
			literal: false,
		});

		if (isOperator) hasOperator = true;

		buffer = "";
	};

	for (let i = 0; i < trimmed.length; i++) {
		const char = trimmed[i];
		const charCode = trimmed.charCodeAt(i);

		if (inString) {
			buffer += char;

			if (charCode === 92 && i + 1 < trimmed.length && "'\"`\\".includes(trimmed[i + 1])) {
				buffer += trimmed[++i];
			} else if (charCode === stringChar) {
				inString = false;
				stringChar = null;
			}

			continue;
		}

		if (charCode === 32 || charCode === 9 || charCode === 10 || charCode === 13) {
			flush();
			continue;
		}

		if (charCode === 39 || charCode === 34 || charCode === 96) {
			flush();
			inString = true;
			stringChar = charCode;
			stringStart = i;
			bufferStart = i;
			buffer = char;
			continue;
		}

		if (char === "[" || char === "{" || char === "|") {
			const closeChar = char === "[" ? "]" : char === "{" ? "}" : "|";
			const endIndex = scanBalanced(i, char, closeChar, char === "|");

			if (endIndex === -1) return report(`Unclosed '${char}'`, i, trimmed.length - i);

			flush();

			tokens.push({
				value: trimmed.slice(i, endIndex + 1),
				index: i,
				literal: true,
			});

			i = endIndex;
			continue;
		}

		if (char === "(" || char === ")") {
			flush();
			tokens.push({ value: char, index: i, literal: false });
			continue;
		}

		const pair = trimmed.slice(i, i + 2);

		if (MULTI_OPS.has(pair)) {
			flush();
			tokens.push({ value: pair, index: i, literal: false });
			hasOperator = true;
			i++;
			continue;
		}

		if (charCode === 60) {
			const nextCode = i + 1 < trimmed.length ? trimmed.charCodeAt(i + 1) : 0;
			// only <= (or stray < at end) is unambiguously a comparison.
			// whitespace after < might still start a spread: < >, < x >, < 0.3: a, 0.7: b >
			const obviousComparison = nextCode === 0 || nextCode === 61;

			if (!obviousComparison) {
				const endIndex = scanBalanced(i, "<", ">", false);

				if (endIndex !== -1) {
					const candidate = trimmed.slice(i, endIndex + 1);
					let accepted = false;

					try {
						accepted = invigilate(candidate, "spread") !== false;
					} catch {
						accepted = false;
					}

					if (accepted) {
						flush();
						tokens.push({ value: candidate, index: i, literal: true });
						i = endIndex;
						continue;
					}
				}
			}

			flush();
			tokens.push({ value: "<", index: i, literal: false });
			hasOperator = true;
			continue;
		}

		if ("+-*/%^=<>!".includes(char)) {
			flush();
			tokens.push({ value: char, index: i, literal: false });
			hasOperator = true;
			continue;
		}

		if (!buffer) bufferStart = i;
		buffer += char;
	}

	flush();

	if (inString) {
		return report(
			`Unclosed string literal\nExpected a matching literal (${String.fromCharCode(stringChar)})`,
			stringStart,
			trimmed.length - stringStart,
		);
	}

	if (!hasOperator) return [trimmed];

	const output = [];
	const stack = [];
	let expectOperand = true;

	const reduce = (token) => {
		const op = token.value;

		if (output.length < 2) {
			return report(`Missing operands for '${op}'`, token.index, op.length);
		}

		const right = output.pop();
		output.push([output.pop(), right, op]);

		return true;
	};

	for (const token of tokens) {
		const { value, index, literal } = token;

		if (value === "(") {
			if (!expectOperand) return report("Unexpected '('", index, 1);

			stack.push(token);
			expectOperand = true;
		} else if (value === ")") {
			if (expectOperand) return report("Unexpected ')'", index, 1);

			let matched = false;

			while (stack.length) {
				const top = stack.pop();

				if (top.value === "(") {
					matched = true;
					break;
				}

				if (reduce(top) === undefined) return;
			}

			if (!matched) {
				return report("Unmatched ')'\nExpected appropriate '(' within same scope", index, 1);
			}

			expectOperand = false;
		} else if (!literal && value in OPS) {
			const spec = OPS[value];

			if (expectOperand) {
				return report(`Misplaced operator '${value}'`, index, value.length);
			}

			while (stack.length && stack[stack.length - 1].value !== "(") {
				const top = OPS[stack[stack.length - 1].value];

				if (
					top.precedence > spec.precedence ||
					(top.precedence === spec.precedence && !spec.right)
				) {
					if (reduce(stack.pop()) === undefined) return;
				} else {
					break;
				}
			}

			stack.push(token);
			expectOperand = true;
		} else {
			if (!expectOperand) {
				return report(`Unexpected operand '${value}'`, index, value.length);
			}

			output.push(value);
			expectOperand = false;
		}
	}

	if (expectOperand) {
		return report("Incomplete expression", trimmed.length - 1, 1);
	}

	while (stack.length) {
		const top = stack.pop();

		if (top.value === "(") {
			return report("Unmatched '('\nExpected appropriate ')' within same scope", top.index, 1);
		}

		if (reduce(top) === undefined) return;
	}

	if (output.length !== 1) {
		return report("Malformed expression", trimmed.length - 1, 1);
	}

	return output[0];
}

// erwin - imaginary flat list; addresses are binary paths with leading 1
// root = 1, left child of A = 2A, right child of A = 2A+1
// sort by address descending → children (2A, 2A+1) always before parent (A)
// which is the "start from leftmost, keep going inside" order

function erwin(tree) {
	const ops = new Map();
	const leaves = new Map();

	const walk = (node, addr) => {
		if (!Array.isArray(node)) { leaves.set(addr, node); return; }
		if (node.length === 1) { leaves.set(addr, node[0]); return; }
		if (node.length !== 3) return punish("Malformed expression tree", "syntax", state.line);

		ops.set(addr, node[2]);
		walk(node[0], addr * 2);
		walk(node[1], addr * 2 + 1);
	};

	walk(tree, 1);

	return { ops, leaves, resolved: new Map() };
}

export { erwin };
export default shred;


// function flatten(tree) {
// let result = [];
// 	if(!Array.isArray(tree)){
// 		return tree;
// 	}
// 	if(tree.length === 1){
// 		return tree[0];
// 	}
// 	else if(tree.length === 3){

// }

// function travel(tree){
// 	if(!Array.isArray(tree)){
// 		return tree;
// 	}
// 	if(tree.length === 1){
// 		return tree[0];
// 	}
// 	else if(tree.length === 3){

// 		const left = travel(tree[0]);
// 		const right = travel(tree[1]);
// 		const op = tree[2];

// 		return [left, right, op];
// 		//operate directly
// 		}
// 		else{
// 			punish("Malformed expression tree", "syntax", state.line);
// 		}
// 	}


